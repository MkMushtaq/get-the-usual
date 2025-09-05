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

  .scraping-progress {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: white;
    padding: 24px;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
    z-index: 10001;
    text-align: center;
    min-width: 300px;
  }
  
  .progress-bar {
    width: 100%;
    height: 4px;
    background: #f0f0f0;
    border-radius: 2px;
    overflow: hidden;
    margin: 16px 0;
  }
  
  .progress-fill {
    height: 100%;
    background: #ff6b35;
    transition: width 0.3s ease;
  }
`);

class DoorDashExtension {
  private isAnalyzing = false;
  private getUsualButton: HTMLButtonElement | null = null;
  private orderScraper: OrderScraper;

  constructor() {
    this.orderScraper = new OrderScraper();
    this.init();
  }

  private async init(): Promise<void> {
    logger.info('Enhanced DoorDash content script initialized', { url: window.location.href });
    
    // Check if we're on the orders page
    if (window.location.pathname.includes('/orders')) {
      await this.handleOrdersPage();
    }
    
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      this.handleMessage(request, sender, sendResponse);
      return true; // Keep message channel open for async response
    });
    
    // Add "Get The Usual" button to appropriate pages
    this.addGetUsualButton();
  }

  private async handleMessage(request: any, _sender: any, sendResponse: any): Promise<void> {
    try {
      switch (request.type) {
        case 'ADD_ITEM_TO_CART':
          await this.addItemToCart(request.item, request.restaurant);
          sendResponse({ success: true });
          break;
          
        case 'ANALYZE_ORDERS':
          const orders = await this.scrapeOrdersWithProgress();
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

  private async handleOrdersPage(): Promise<void> {
    logger.info('On orders page, starting enhanced analysis');
    
    if (this.isAnalyzing) {
      logger.debug('Analysis already in progress');
      return;
    }

    this.isAnalyzing = true;
    
    try {
      // Use the robust order scraper with progress indication
      const orders = await this.scrapeOrdersWithProgress();
      
      if (orders.length > 0) {
        // Save to storage
        await chrome.runtime.sendMessage({
          type: 'SAVE_ORDERS',
          orders
        });
        
        // Analyze frequent items
        const frequentItems = this.analyzeFrequentItems(orders);
        
        await chrome.runtime.sendMessage({
          type: 'SAVE_FREQUENT_ITEMS',
          items: frequentItems
        });
        
        logger.info('Enhanced order analysis completed', {
          orderCount: orders.length,
          frequentItemsCount: frequentItems.length
        });
      }
    } catch (error) {
      logger.error('Error in enhanced order analysis', { error });
    } finally {
      this.isAnalyzing = false;
    }
  }

  private async scrapeOrdersWithProgress(): Promise<DoorDashOrder[]> {
    const settings = await this.getSettings();
    
    // Create progress overlay
    const progressOverlay = this.createProgressOverlay();
    document.body.appendChild(progressOverlay);
    
    try {
      // Wait for orders list to load with enhanced detection
      this.updateProgress(progressOverlay, 'Waiting for orders to load...', 10);
      await this.orderScraper.waitForOrdersList();
      
      // Start auto-scroll and order collection
      this.updateProgress(progressOverlay, 'Collecting your order history...', 25);
      const orders = await this.orderScraper.autoScrollAndLoadOrders(
        settings.maxOrdersToAnalyze,
        3 // 3 months limit
      );
      
      this.updateProgress(progressOverlay, 'Processing order data...', 90);
      
      logger.info(`Enhanced scraping completed: ${orders.length} orders found`);
      
      this.updateProgress(progressOverlay, 'Complete!', 100);
      
      // Remove progress overlay after a short delay
      setTimeout(() => {
        document.body.removeChild(progressOverlay);
      }, 1000);
      
      return orders;
      
    } catch (error) {
      logger.error('Error in enhanced order scraping', { error });
      document.body.removeChild(progressOverlay);
      throw error;
    }
  }

  private createProgressOverlay(): HTMLElement {
    const overlay = document.createElement('div');
    overlay.className = 'scraping-progress';
    overlay.innerHTML = `
      <h3>Analyzing Your Orders</h3>
      <p class="progress-text">Initializing...</p>
      <div class="progress-bar">
        <div class="progress-fill" style="width: 0%"></div>
      </div>
    `;
    return overlay;
  }

  private updateProgress(overlay: HTMLElement, text: string, percentage: number): void {
    const textElement = overlay.querySelector('.progress-text');
    const fillElement = overlay.querySelector('.progress-fill') as HTMLElement;
    
    if (textElement) textElement.textContent = text;
    if (fillElement) fillElement.style.width = `${percentage}%`;
  }

  private analyzeFrequentItems(orders: DoorDashOrder[]): FrequentItem[] {
    const itemFrequency = new Map<string, FrequentItem>();
    
    orders.forEach(order => {
      order.items.forEach(item => {
        // Create a more sophisticated key that includes modifiers/options for better matching
        const modifierKey = (item.modifiers || []).concat(item.options || []).sort().join('|');
        const key = `${item.name}_${order.restaurantName}_${modifierKey}`;
        
        if (itemFrequency.has(key)) {
          const existing = itemFrequency.get(key)!;
          existing.frequency += item.quantity;
          
          if (new Date(order.orderDate) > existing.lastOrderDate) {
            existing.lastOrderDate = new Date(order.orderDate);
          }
        } else {
          itemFrequency.set(key, {
            item,
            restaurantName: order.restaurantName,
            restaurantId: order.restaurantId,
            frequency: item.quantity,
            lastOrderDate: new Date(order.orderDate)
          });
        }
      });
    });
    
    // Sort by frequency and return top items
    return Array.from(itemFrequency.values())
      .sort((a, b) => {
        // Sort by frequency first, then by recency
        if (b.frequency !== a.frequency) {
          return b.frequency - a.frequency;
        }
        return b.lastOrderDate.getTime() - a.lastOrderDate.getTime();
      })
      .slice(0, 10);
  }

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
      
      // Create item info with more details
      const itemInfo = document.createElement('div');
      itemInfo.className = 'get-usual-item';
      
      const modifierText = mostFrequent.item.modifiers?.length > 0 
        ? ` (${mostFrequent.item.modifiers.slice(0, 2).join(', ')}${mostFrequent.item.modifiers.length > 2 ? '...' : ''})` 
        : '';
      
      itemInfo.innerHTML = `
        <div class="get-usual-item-name">${mostFrequent.item.name}${modifierText}</div>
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
      
      logger.info('Enhanced Get The Usual button added', { 
        item: mostFrequent.item.name,
        restaurant: mostFrequent.restaurantName,
        frequency: mostFrequent.frequency
      });
    } catch (error) {
      logger.error('Error adding Get The Usual button', { error });
    }
  }

  private async handleGetUsualClick(frequentItem: FrequentItem): Promise<void> {
    try {
      logger.info('Get The Usual clicked', { 
        item: frequentItem.item.name,
        restaurant: frequentItem.restaurantName
      });
      
      // Navigate to restaurant page first
      const restaurantUrl = await this.findRestaurantUrl(frequentItem.restaurantName, frequentItem.restaurantId);
      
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

  private async findRestaurantUrl(restaurantName: string, restaurantId?: string): Promise<string | null> {
    // If we have a restaurant ID, try to construct the direct URL
    if (restaurantId) {
      const directUrl = `https://www.doordash.com/store/${restaurantId}`;
      logger.debug('Using direct restaurant URL', { url: directUrl });
      return directUrl;
    }
    
    // Fallback to search URL
    const searchUrl = `https://www.doordash.com/search/?query=${encodeURIComponent(restaurantName)}`;
    logger.debug('Using search URL', { url: searchUrl });
    return searchUrl;
  }

  private async addItemToCart(item: OrderItem, restaurantName: string): Promise<void> {
    try {
      logger.info('Adding item to cart with enhanced matching', { 
        item: item.name, 
        restaurant: restaurantName,
        modifiers: item.modifiers,
        options: item.options
      });
      
      // Wait for menu to load
      await waitForElement('.menu-item, [data-testid="menu-item"]', 10000);
      
      // Find the item on the menu with fuzzy matching
      const menuItems = document.querySelectorAll('.menu-item, [data-testid="menu-item"]');
      let bestMatch: Element | null = null;
      let bestMatchScore = 0;
      
      for (const menuItem of menuItems) {
        const itemNameElement = menuItem.querySelector('.item-name, [data-testid="item-name"], h3, h4');
        const itemName = getTextContent(itemNameElement);
        
        // Calculate similarity score
        const score = this.calculateSimilarity(item.name, itemName);
        if (score > bestMatchScore && score > 0.7) { // 70% similarity threshold
          bestMatch = menuItem;
          bestMatchScore = score;
        }
      }
      
      if (bestMatch) {
        // Find and click the add button
        const addButton = bestMatch.querySelector('button[data-testid="add-to-cart"], .add-to-cart, button:contains("+")');
        
        if (addButton) {
          await safeClick(addButton);
          logger.info('Item added to cart with enhanced matching', { 
            item: item.name,
            matchScore: bestMatchScore
          });
          
          // Wait a moment, then proceed to checkout
          setTimeout(() => {
            this.proceedToCheckout();
          }, 1000);
          
          return;
        }
      }
      
      logger.warn('Could not find item on menu with enhanced matching', { item: item.name });
      alert(`Could not find "${item.name}" on the menu. The item may no longer be available.`);
    } catch (error) {
      logger.error('Error adding item to cart', { error });
      alert('Could not add item to cart. Please try manually.');
    }
  }

  private calculateSimilarity(str1: string, str2: string): number {
    const s1 = str1.toLowerCase().trim();
    const s2 = str2.toLowerCase().trim();
    
    // Exact match
    if (s1 === s2) return 1;
    
    // Contains match
    if (s1.includes(s2) || s2.includes(s1)) return 0.9;
    
    // Word overlap
    const words1 = s1.split(/\s+/);
    const words2 = s2.split(/\s+/);
    const overlap = words1.filter(word => words2.includes(word)).length;
    const totalWords = Math.max(words1.length, words2.length);
    
    return totalWords > 0 ? overlap / totalWords : 0;
  }

  private async proceedToCheckout(): Promise<void> {
    try {
      // Find and click the cart/checkout button
      const checkoutSelectors = [
        '[data-testid="checkout-button"]',
        '.checkout-button',
        '.cart-button',
        'button:contains("Checkout")',
        'button:contains("Cart")'
      ];
      
      for (const selector of checkoutSelectors) {
        const button = document.querySelector(selector);
        if (button) {
          await safeClick(button);
          logger.info('Proceeding to checkout');
          return;
        }
      }
      
      logger.warn('Could not find checkout button');
    } catch (error) {
      logger.error('Error proceeding to checkout', { error });
    }
  }
}

// Initialize the extension
new DoorDashExtension();

logger.info('Enhanced DoorDash content script loaded');