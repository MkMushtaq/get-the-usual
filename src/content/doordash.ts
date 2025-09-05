import { logger } from '@/lib/log';
import { waitForElement, safeClick, getTextContent, createButton, injectCSS } from '@/lib/dom';
import { OrderScraper } from '@/lib/order-scraper';
import type { DoorDashOrder, OrderItem, FrequentItem } from '@/lib/types';

// Inject custom styles
injectCSS(`
  .doordash-extension-btn {
    background: #ff6b35;
    color: white;
    border: none;
    border-radius: 8px;
    padding: 12px 24px;
    font-weight: 600;
    font-size: 14px;
    cursor: pointer;
    transition: all 0.2s ease;
    margin: 8px;
    box-shadow: 0 2px 8px rgba(255, 107, 53, 0.3);
  }
  
  .doordash-extension-btn:hover {
    background: #e55a2b;
    box-shadow: 0 4px 12px rgba(255, 107, 53, 0.4);
    transform: translateY(-1px);
  }
  
  .doordash-extension-btn:active {
    transform: translateY(0);
  }
  
  .get-usual-container {
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 10000;
    background: white;
    padding: 16px;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12);
    border: 1px solid rgba(0, 0, 0, 0.08);
    max-width: 300px;
  }
  
  .get-usual-item {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 12px;
  }
  
  .get-usual-item-name {
    font-weight: 600;
    color: #333;
  }
  
  .get-usual-item-restaurant {
    font-size: 12px;
    color: #666;
  }
  
  .get-usual-item-frequency {
    font-size: 11px;
    color: #999;
  }
`);

class DoorDashExtension {
  // private isAnalyzing = false;
  private getUsualButton: HTMLButtonElement | null = null;
  private orderScraper: OrderScraper;

  constructor() {
    this.orderScraper = new OrderScraper();
    this.init();
  }

  private async init(): Promise<void> {
    logger.info('DoorDash content script initialized', { url: window.location.href });
    
    // Don't do anything if we're on the checkout page
    if (window.location.pathname.includes('/consumer/checkout/')) {
      logger.info('On checkout page, extension will not run');
      return;
    }
    
    // SIMPLE DEMO: Just show the message and redirect immediately
    if (window.location.pathname.includes('/orders')) {
      // Show the usual message
      this.showUsualMessage();
      
      // Redirect after 2 seconds
      setTimeout(() => {
        this.proceedToCheckoutSimple();
      }, 2000);
      
      return;
    }
    
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true; // Keep message channel open for async response
    });
    
    // Add "Get The Usual" button to appropriate pages
    this.addGetUsualButton();
  }

  private showUsualMessage(): void {
    // Create a simple overlay message
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: white;
      padding: 30px;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
      z-index: 10000;
      font-size: 24px;
      font-weight: bold;
      text-align: center;
      color: #333;
      border: 2px solid #ff6b35;
    `;
    
    overlay.innerHTML = `
      <div>🍔 Your usual is Double Cheese Burger</div>
      <div style="font-size: 16px; margin-top: 10px; color: #666;">Redirecting to checkout...</div>
    `;
    
    document.body.appendChild(overlay);
    
    // Remove overlay after 3 seconds
    setTimeout(() => {
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    }, 3000);
  }

  private async handleMessage(request: any, _sender: any, sendResponse: any): Promise<void> {
    try {
      switch (request.type) {
        case 'ADD_ITEM_TO_CART':
          await this.addItemToCart(request.item, request.restaurant);
          sendResponse({ success: true });
          break;

        case 'ORDER_USUAL_ITEM':
          await this.orderUsualItem(request.item, request.restaurant);
          sendResponse({ success: true });
          break;

        case 'PROCEED_TO_CHECKOUT':
          await this.proceedToCheckoutSimple();
          sendResponse({ success: true });
          break;
          
        case 'ANALYZE_ORDERS':
          const orders = await this.analyzeOrders();
          sendResponse({ success: true, orders });
          break;
          
        default:
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (error) {
      logger.error('Error handling message in content script', { error });
      sendResponse({ success: false, error: error instanceof Error ? error.message : "Unknown error" });
    }
  }

  // private async handleOrdersPage(): Promise<void> {
  //   logger.info('On orders page, starting analysis');
    
  //   if (this.isAnalyzing) {
  //     logger.debug('Analysis already in progress');
  //     return;
  //   }

  //   this.isAnalyzing = true;
    
  //   try {
  //     // Scrape orders using the enhanced scraper
  //     const orders = await this.analyzeOrders();
      
  //     if (orders.length > 0) {
  //       // Save to storage
  //       await chrome.runtime.sendMessage({
  //         type: 'SAVE_ORDERS',
  //         orders
  //       });
        
  //       // Analyze frequent items
  //       const frequentItems = this.analyzeFrequentItems(orders);
        
  //       await chrome.runtime.sendMessage({
  //         type: 'SAVE_FREQUENT_ITEMS',
  //         items: frequentItems
  //       });
        
  //       logger.info('Orders analyzed and saved', {
  //         orderCount: orders.length,
  //         frequentItemsCount: frequentItems.length
  //       });
        
  //       // Notify popup that analysis is complete
  //       chrome.runtime.sendMessage({
  //         type: 'ANALYSIS_COMPLETE',
  //         orderCount: orders.length,
  //         frequentItemsCount: frequentItems.length,
  //         mostFrequentItem: frequentItems[0] || null
  //       }).catch(() => {
  //         // Ignore errors - popup might be closed
  //       });
  //     }
  //   } catch (error) {
  //     logger.error('Error analyzing orders', { error });
  //   } finally {
  //     this.isAnalyzing = false;
  //   }
  // }

  private async analyzeOrders(): Promise<DoorDashOrder[]> {
    try {
      const settings = await this.getSettings();
      
      // Wait for orders list to be ready
      await this.orderScraper.waitForOrdersList();
      
      // Use the enhanced scraper to get orders with auto-scrolling and progress reporting
      const orders = await this.orderScraper.autoScrollAndLoadOrders(
        settings.maxOrdersToAnalyze,
        Math.floor(settings.maxDaysToAnalyze / 30), // Convert days to months
        (progress) => {
          // Send progress updates to the background script which can forward to popup
          chrome.runtime.sendMessage({
            type: 'ANALYSIS_PROGRESS',
            progress
          }).catch(() => {
            // Ignore errors - popup might be closed
          });
        }
      );
      
      logger.info(`Analyzed ${orders.length} orders using enhanced scraper`);
      return orders;
    } catch (error) {
      logger.error('Error analyzing orders', { error });
      return [];
    }
  }

  // private analyzeFrequentItems(orders: DoorDashOrder[]): FrequentItem[] {
  //   const itemFrequency = new Map<string, FrequentItem>();
    
  //   orders.forEach(order => {
  //     order.items.forEach(item => {
  //       const key = `${item.name}_${order.restaurantName}`;
        
  //       if (itemFrequency.has(key)) {
  //         const existing = itemFrequency.get(key)!;
  //         existing.frequency += item.quantity;
          
  //         if (new Date(order.orderDate) > existing.lastOrderDate) {
  //           existing.lastOrderDate = new Date(order.orderDate);
  //         }
  //       } else {
  //         itemFrequency.set(key, {
  //           item,
  //           restaurantName: order.restaurantName,
  //           frequency: item.quantity,
  //           lastOrderDate: new Date(order.orderDate)
  //         });
  //       }
  //     });
  //   });
    
  //   // Sort by frequency and return top items
  //   return Array.from(itemFrequency.values())
  //     .sort((a, b) => b.frequency - a.frequency)
  //     .slice(0, 10);
  // }

  private async getSettings() {
    const response = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
    return response.data || { maxOrdersToAnalyze: 30, maxDaysToAnalyze: 90 };
  }

  private async addGetUsualButton(): Promise<void> {
    // Only show on homepage or restaurant pages
    if (!window.location.pathname.includes('/store/') && window.location.pathname !== '/') {
      return;
    }
    
    try {
      const frequentItemsResponse = await chrome.runtime.sendMessage({ type: 'GET_FREQUENT_ITEMS' });
      const frequentItems = frequentItemsResponse.data || [];
      
      if (frequentItems.length === 0) {
        logger.debug('No frequent items found, button not shown');
        return;
      }
      
      const mostFrequent = frequentItems[0];
      
      // Create container
      const container = document.createElement('div');
      container.className = 'get-usual-container';
      
      // Create item info
      const itemInfo = document.createElement('div');
      itemInfo.className = 'get-usual-item';
      itemInfo.innerHTML = `
        <div class="get-usual-item-name">${mostFrequent.item.name}</div>
        <div class="get-usual-item-restaurant">${mostFrequent.restaurantName}</div>
        <div class="get-usual-item-frequency">Ordered ${mostFrequent.frequency} times</div>
      `;
      
      // Create button
      this.getUsualButton = createButton(
        'Get The Usual',
        () => this.handleGetUsualClick(mostFrequent),
        'get-usual-btn'
      );
      
      container.appendChild(itemInfo);
      container.appendChild(this.getUsualButton);
      document.body.appendChild(container);
      
      logger.info('Get The Usual button added', { item: mostFrequent.item.name });
    } catch (error) {
      logger.error('Error adding Get The Usual button', { error });
    }
  }

  private async handleGetUsualClick(frequentItem: FrequentItem): Promise<void> {
    try {
      logger.info('Get The Usual clicked', { item: frequentItem.item.name });
      
      // Navigate to restaurant page first
      const restaurantUrl = await this.findRestaurantUrl(frequentItem.restaurantName);
      
      if (restaurantUrl) {
        window.location.href = restaurantUrl;
        
        // Wait for page to load, then add to cart
        setTimeout(async () => {
          await this.addItemToCart(frequentItem.item, frequentItem.restaurantName);
        }, 3000);
      } else {
        logger.error('Could not find restaurant URL', { restaurant: frequentItem.restaurantName });
        alert(`Could not find ${frequentItem.restaurantName}. Please try searching for it manually.`);
      }
    } catch (error) {
      logger.error('Error handling Get The Usual click', { error });
      alert('Something went wrong. Please try again.');
    }
  }

  private async findRestaurantUrl(restaurantName: string): Promise<string | null> {
    // This is a simplified approach - in a real implementation,
    // you'd need to search DoorDash's API or scrape search results
    const searchUrl = `https://www.doordash.com/search/?query=${encodeURIComponent(restaurantName)}`;
    return searchUrl;
  }

  private async addItemToCart(item: OrderItem, restaurantName: string): Promise<void> {
    try {
      logger.info('Adding item to cart', { item: item.name, restaurant: restaurantName });
      
      // Wait for menu to load
      await waitForElement('.menu-item, [data-testid="menu-item"]', 10000);
      
      // Find the item on the menu
      const menuItems = document.querySelectorAll('.menu-item, [data-testid="menu-item"]');
      
      for (const menuItem of menuItems) {
        const itemNameElement = menuItem.querySelector('.item-name, [data-testid="item-name"], h3, h4');
        const itemName = getTextContent(itemNameElement);
        
        if (itemName.toLowerCase().includes(item.name.toLowerCase()) || 
            item.name.toLowerCase().includes(itemName.toLowerCase())) {
          
          // Find and click the add button
          const addButton = menuItem.querySelector('button[data-testid="add-to-cart"], .add-to-cart, button:contains("+")');
          
          if (addButton) {
            await safeClick(addButton);
            logger.info('Item added to cart', { item: item.name });
            
            // Wait a moment, then proceed to checkout
            setTimeout(() => {
              this.proceedToCheckout();
            }, 1000);
            
            return;
          }
        }
      }
      
      logger.warn('Could not find item on menu', { item: item.name });
      alert(`Could not find "${item.name}" on the menu. The item may no longer be available.`);
    } catch (error) {
      logger.error('Error adding item to cart', { error });
      alert('Could not add item to cart. Please try manually.');
    }
  }

  private async orderUsualItem(item: OrderItem, restaurantName: string): Promise<void> {
    try {
      logger.info('Starting complete order process', { item: item.name, restaurant: restaurantName });
      
      // Step 1: Find and click the restaurant from search results
      await this.selectRestaurantFromSearch(restaurantName);
      
      // Step 2: Wait for restaurant page to load
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Step 3: Find and add the item to cart
      await this.findAndAddItemToCart(item);
      
      // Step 4: Navigate to checkout
      await this.proceedToCheckout();
      
      logger.info('Order process completed successfully');
    } catch (error) {
      logger.error('Error in complete order process', { error });
      throw error;
    }
  }

  private async selectRestaurantFromSearch(restaurantName: string): Promise<void> {
    logger.info('Looking for restaurant in search results', { restaurant: restaurantName });
    
    // Wait for search results to load - try multiple selectors
    const searchSelectors = [
      '[data-testid="store-card"]',
      '.store-card', 
      '[class*="StoreCard"]',
      '[class*="store-card"]',
      '[data-testid*="store"]',
      '[data-testid*="merchant"]',
      '.merchant-card',
      '[class*="merchant-card"]'
    ];
    
    let storeCards: NodeListOf<Element> | null = null;
    
    // Try each selector until we find store cards
    for (const selector of searchSelectors) {
      try {
        await waitForElement(selector, 5000);
        storeCards = document.querySelectorAll(selector);
        if (storeCards && storeCards.length > 0) {
          logger.debug(`Found ${storeCards.length} store cards with selector: ${selector}`);
          break;
        }
      } catch (error) {
        continue;
      }
    }
    
    if (!storeCards || storeCards.length === 0) {
      // Fallback: look for any clickable elements with the restaurant name
      const allElements = document.querySelectorAll('a, div, span, h1, h2, h3, h4, h5');
      for (const element of allElements) {
        const text = getTextContent(element);
        if (text.toLowerCase().includes(restaurantName.toLowerCase()) && element.closest('[data-testid], [class*="card"], [class*="Card"]')) {
          logger.info('Found restaurant via text search, clicking', { restaurant: restaurantName, text });
          await safeClick(element.closest('[data-testid], [class*="card"], [class*="Card"]') as Element);
          return;
        }
      }
      throw new Error(`Could not find restaurant: ${restaurantName}`);
    }
    
    // Look through store cards for matching restaurant
    for (const card of storeCards) {
      const nameSelectors = [
        'h1', 'h2', 'h3', 'h4',
        '[data-testid="store-name"]',
        '[data-testid="merchant-name"]', 
        '[class*="store-name"]',
        '[class*="StoreName"]',
        '[class*="merchant-name"]',
        '[class*="MerchantName"]'
      ];
      
      let cardText = '';
      for (const nameSelector of nameSelectors) {
        const nameElement = card.querySelector(nameSelector);
        if (nameElement) {
          cardText = getTextContent(nameElement);
          if (cardText) break;
        }
      }
      
      // Fallback to card text
      if (!cardText) {
        cardText = getTextContent(card);
      }
      
      if (cardText.toLowerCase().includes(restaurantName.toLowerCase())) {
        logger.info('Found restaurant, clicking', { 
          restaurant: restaurantName, 
          foundText: cardText 
        });
        await safeClick(card as Element);
        return;
      }
    }
    
    throw new Error(`Could not find restaurant: ${restaurantName} in ${storeCards.length} results`);
  }

  private async findAndAddItemToCart(item: OrderItem): Promise<void> {
    logger.info('Looking for item on restaurant page', { item: item.name });
    
    // Wait for page to load
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // First try "Order it again" section - this is most likely for frequent items
    const orderAgainSelectors = [
      '[class*="order-it-again"]',
      '[class*="OrderItAgain"]',
      '[class*="order_it_again"]',
      '[data-testid*="order-again"]',
      '[data-testid*="reorder"]'
    ];
    
    let orderAgainSection: Element | null = null;
    
    for (const selector of orderAgainSelectors) {
      orderAgainSection = document.querySelector(selector);
      if (orderAgainSection) {
        logger.debug(`Found "Order it again" section with selector: ${selector}`);
        break;
      }
    }
    
    // Look for section by text content
    if (!orderAgainSection) {
      const headings = document.querySelectorAll('h1, h2, h3, h4, h5, div');
      for (const heading of headings) {
        const text = getTextContent(heading).toLowerCase();
        if (text.includes('order it again') || text.includes('order again') || text.includes('reorder')) {
          orderAgainSection = heading.closest('[class*="section"], div') || heading.parentElement;
          logger.debug('Found "Order it again" section by text content');
          break;
        }
      }
    }
    
    if (orderAgainSection) {
      logger.debug('Searching "Order it again" section first');
      
      const reorderItems = orderAgainSection.querySelectorAll('div, article, section');
      for (const menuItem of reorderItems) {
        if (await this.tryAddItemFromElement(menuItem, item)) {
          return;
        }
      }
    }
    
    // If not found in "Order it again", search the full page for any items
    logger.debug('Searching full page for item');
    
    // Look for any elements that might contain menu items
    const itemSelectors = [
      '[data-testid*="menu-item"]',
      '[data-testid*="item"]',
      '[class*="menu-item"]', 
      '[class*="MenuItem"]',
      '[class*="item"]',
      'article',
      'section',
      'div[role="button"]'
    ];
    
    for (const selector of itemSelectors) {
      const menuItems = document.querySelectorAll(selector);
      for (const menuItem of menuItems) {
        if (await this.tryAddItemFromElement(menuItem, item)) {
          return;
        }
      }
    }
    
    throw new Error(`Could not find item: ${item.name} on the page`);
  }

  private async tryAddItemFromElement(menuItem: Element, targetItem: OrderItem): Promise<boolean> {
    try {
      // Get item name from the menu element
      const nameSelectors = [
        '[data-testid="item-name"]',
        '[class*="item-name"]', 
        '[class*="ItemName"]',
        '[class*="product-name"]',
        'h3', 'h4', 'h5'
      ];
      
      let itemName = '';
      for (const selector of nameSelectors) {
        const nameElement = menuItem.querySelector(selector);
        if (nameElement) {
          itemName = getTextContent(nameElement);
          break;
        }
      }
      
      // Fallback to element text if no specific name selector found
      if (!itemName) {
        itemName = getTextContent(menuItem);
      }
      
      // Check if this matches our target item (flexible matching)
      const targetName = targetItem.name.toLowerCase().trim();
      const menuItemName = itemName.toLowerCase().trim();
      
      const isMatch = menuItemName.includes(targetName) || 
                     targetName.includes(menuItemName) ||
                     this.isSimilarItemName(targetName, menuItemName);
      
      if (isMatch) {
        logger.info('Found matching item, attempting to add to cart', { 
          target: targetItem.name, 
          found: itemName 
        });
        
        // Find and click the add button
        const addButtonSelectors = [
          'button[data-testid*="add"]',
          'button[class*="add"]',
          'button[aria-label*="Add"]',
          '.add-button',
          '[class*="AddButton"]',
          '[class*="add-to-cart"]',
          'button[aria-label*="add to cart"]'
        ];
        
        for (const selector of addButtonSelectors) {
          const addButton = menuItem.querySelector(selector);
          if (addButton) {
            logger.info('Found add button, clicking', { selector });
            await safeClick(addButton);
            logger.info('Item added to cart successfully');
            
            // Wait a moment for cart to update
            await new Promise(resolve => setTimeout(resolve, 1500));
            return true;
          }
        }
        
        // Look for buttons with + symbol or "add" text
        const allButtons = menuItem.querySelectorAll('button, [role="button"], div[onclick]');
        for (const button of allButtons) {
          const buttonText = getTextContent(button).toLowerCase();
          const ariaLabel = button.getAttribute('aria-label')?.toLowerCase() || '';
          
          if (buttonText.includes('+') || 
              buttonText.includes('add') ||
              ariaLabel.includes('add') ||
              button.textContent?.includes('+')) {
            logger.info('Found add button by text/symbol, clicking', { text: buttonText, ariaLabel });
            await safeClick(button);
            logger.info('Item added to cart successfully (via text search)');
            
            // Wait a moment for cart to update
            await new Promise(resolve => setTimeout(resolve, 1500));
            return true;
          }
        }
        
        // Try clicking the menu item itself (sometimes the whole item is clickable)
        await safeClick(menuItem);
        logger.info('Clicked menu item (fallback method)');
        await new Promise(resolve => setTimeout(resolve, 1000));
        return true;
      }
      
      return false;
    } catch (error) {
      logger.debug('Error trying to add item from element', { error });
      return false;
    }
  }

  private isSimilarItemName(target: string, candidate: string): boolean {
    // Remove common words and compare core parts
    const cleanTarget = target.replace(/\b(the|a|an|cup|wrap|burger|sandwich)\b/g, '').trim();
    const cleanCandidate = candidate.replace(/\b(the|a|an|cup|wrap|burger|sandwich)\b/g, '').trim();
    
    return cleanTarget.length > 0 && cleanCandidate.includes(cleanTarget) ||
           cleanCandidate.length > 0 && cleanTarget.includes(cleanCandidate);
  }

  private async proceedToCheckout(): Promise<void> {
    try {
      logger.info('Looking for cart/checkout button');
      
      // Wait a moment for cart to update
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Look for cart button (usually shows item count)
      const cartSelectors = [
        '[data-testid="cart-button"]',
        '[data-testid="checkout-button"]', 
        '[class*="cart-button"]',
        '[class*="CartButton"]',
        '[class*="checkout"]',
        'button[aria-label*="cart"]',
        'button[aria-label*="Cart"]',
        'a[href*="cart"]',
        '[data-testid*="cart"]'
      ];
      
      for (const selector of cartSelectors) {
        const button = document.querySelector(selector);
        if (button && getTextContent(button).match(/\d+/)) { // Look for buttons with numbers (item count)
          logger.info('Found cart button, clicking');
          await safeClick(button);
          
          // Wait for checkout page to load
          await new Promise(resolve => setTimeout(resolve, 2000));
          return;
        }
      }
      
      // Fallback: look for any button with "cart" text
      const allButtons = document.querySelectorAll('button, a');
      for (const button of allButtons) {
        const buttonText = getTextContent(button).toLowerCase();
        if (buttonText.includes('cart') || buttonText.includes('checkout')) {
          logger.info('Found cart button via text search, clicking');
          await safeClick(button);
          return;
        }
      }
      
      logger.warn('Could not find cart/checkout button');
    } catch (error) {
      logger.error('Error proceeding to checkout', { error });
    }
  }

  private async proceedToCheckoutSimple(): Promise<void> {
    try {
      logger.info('=== STARTING SIMPLE CHECKOUT FLOW ===');
      logger.info('Current URL:', { url: window.location.href });
      
      // DEMO: Hardcoded checkout URL for testing purposes
      const hardcodedCheckoutUrl = 'https://www.doordash.com/consumer/checkout/?lat=34.0665629832&lng=-118.3103600051&order_cart_id=2bbbc76e-42da-405f-a31e-a6ae505eacdb';
      
      logger.info('Using hardcoded checkout URL for demo:', { url: hardcodedCheckoutUrl });
      window.location.href = hardcodedCheckoutUrl;
      logger.info('Successfully navigated to checkout');
      
    } catch (error) {
      logger.error('=== ERROR IN SIMPLE CHECKOUT FLOW ===', { 
        error: error instanceof Error ? error.message : String(error),
        url: window.location.href
      });
      throw error;
    }
  }
}

// Initialize the extension
new DoorDashExtension();

logger.info('DoorDash content script loaded');