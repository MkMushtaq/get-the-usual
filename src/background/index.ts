import { logger } from '@/lib/log';
import { storage } from '@/lib/storage';

// Extension lifecycle
chrome.runtime.onInstalled.addListener(async (details) => {
  logger.info('Extension installed', { reason: details.reason });
  
  if (details.reason === 'install') {
    // Initialize storage with default settings
    await storage.set('settings', {
      maxOrdersToAnalyze: 30,
      maxDaysToAnalyze: 90,
    });
    
    logger.info('Extension initialized with default settings');
  }
});

// Handle messages from content scripts and popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  logger.debug('Message received', { request, sender: sender.tab?.url });
  
  (async () => {
    try {
      switch (request.type) {
        case 'GET_ORDERS':
          const orders = await storage.get('orders');
          sendResponse({ success: true, data: orders });
          break;
          
        case 'SAVE_ORDERS':
          await storage.set('orders', request.orders);
          await storage.set('lastSync', new Date());
          logger.info('Orders saved to storage', { count: request.orders.length });
          sendResponse({ success: true });
          break;
          
        case 'GET_FREQUENT_ITEMS':
          const frequentItems = await storage.get('frequentItems');
          sendResponse({ success: true, data: frequentItems });
          break;
          
        case 'SAVE_FREQUENT_ITEMS':
          await storage.set('frequentItems', request.items);
          logger.info('Frequent items saved', { count: request.items.length });
          sendResponse({ success: true });
          break;
          
        case 'GET_SETTINGS':
          const settings = await storage.get('settings');
          sendResponse({ success: true, data: settings });
          break;
          
        case 'UPDATE_SETTINGS':
          await storage.set('settings', request.settings);
          logger.info('Settings updated', { settings: request.settings });
          sendResponse({ success: true });
          break;
          
        case 'NAVIGATE_TO_ORDERS':
          if (sender.tab?.id) {
            await chrome.tabs.update(sender.tab.id, {
              url: 'https://www.doordash.com/orders/'
            });
            sendResponse({ success: true });
          } else {
            sendResponse({ success: false, error: 'No active tab' });
          }
          break;
          
        case 'ADD_TO_CART':
          // This will be handled by injecting the content script
          // and sending a message to add items to cart
          if (sender.tab?.id) {
            chrome.tabs.sendMessage(sender.tab.id, {
              type: 'ADD_ITEM_TO_CART',
              item: request.item,
              restaurant: request.restaurant
            });
            sendResponse({ success: true });
          } else {
            sendResponse({ success: false, error: 'No active tab' });
          }
          break;
          
        case 'ANALYSIS_PROGRESS':
          // Forward progress updates to all popup instances
          // This allows the popup to receive real-time updates during analysis
          try {
            chrome.runtime.sendMessage({
              type: 'ANALYSIS_PROGRESS_UPDATE',
              progress: request.progress
            }).catch(() => {
              // Ignore errors - popup might not be open
            });
          } catch (error) {
            // Ignore errors - popup might not be open
          }
          sendResponse({ success: true });
          break;
          
        case 'ANALYSIS_COMPLETE':
          // Forward completion notification to popup
          try {
            chrome.runtime.sendMessage({
              type: 'ANALYSIS_COMPLETE',
              orderCount: request.orderCount,
              frequentItemsCount: request.frequentItemsCount,
              mostFrequentItem: request.mostFrequentItem
            }).catch(() => {
              // Ignore errors - popup might not be open
            });
          } catch (error) {
            // Ignore errors - popup might not be open
          }
          sendResponse({ success: true });
          break;
          
        default:
          logger.warn('Unknown message type', { type: request.type });
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (error) {
      logger.error('Error handling message', { error, request });
      sendResponse({ success: false, error: error instanceof Error ? error.message : 'Unknown error' });
    }
  })();
  
  // Return true to indicate we'll send a response asynchronously
  return true;
});

// Handle tab updates to inject content scripts when needed
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url?.includes('doordash.com')) {
    logger.debug('DoorDash page loaded', { url: tab.url });
    
    // Don't inject script on checkout pages
    if (tab.url.includes('/consumer/checkout/')) {
      logger.debug('Checkout page detected, not injecting content script');
      return;
    }
    
    // Inject content script if we're on the orders page
    if (tab.url.includes('/orders')) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['src/content/doordash.ts']
        });
        logger.debug('Content script injected into orders page');
      } catch (error) {
        logger.error('Failed to inject content script', { error });
      }
    }
  }
});

// Periodic cleanup of old data - only if alarms API is available
try {
  if (typeof chrome !== 'undefined' && chrome.alarms && typeof chrome.alarms.onAlarm !== 'undefined') {
    chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === 'cleanup') {
      logger.info('Running periodic cleanup');
      
      try {
        const orders = await storage.get('orders');
        if (orders) {
          // Keep only orders from the last 6 months
          const sixMonthsAgo = new Date();
          sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
          
          const recentOrders = orders.filter(
            (order) => new Date(order.orderDate) > sixMonthsAgo
          );
          
          if (recentOrders.length !== orders.length) {
            await storage.set('orders', recentOrders);
            logger.info('Cleaned up old orders', {
              removed: orders.length - recentOrders.length,
              remaining: recentOrders.length
            });
          }
        }
      } catch (error) {
        logger.error('Error during cleanup', { error });
      }
    }
  });

  // Set up periodic cleanup alarm
  try {
    chrome.alarms.create('cleanup', {
      delayInMinutes: 60, // Run first cleanup after 1 hour
      periodInMinutes: 24 * 60, // Run daily
    });
    logger.info('Cleanup alarm created');
  } catch (error) {
    logger.warn('Failed to create cleanup alarm', { error });
  }
} else {
  logger.warn('chrome.alarms API not available - cleanup disabled');
}
} catch (error) {
  logger.error('Error setting up chrome.alarms:', { error });
}

logger.info('Background script loaded');