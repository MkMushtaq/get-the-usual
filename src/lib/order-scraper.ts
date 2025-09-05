import { logger } from './log';
import { waitForElement, getTextContent } from './dom';
import type { DoorDashOrder, OrderItem, OrderSelectorMap, ScrollState } from './types';

export class OrderScraper {
  private scrollState: ScrollState = {
    previousHeight: 0,
    stableCount: 0,
    maxStableChecks: 5
  };

  private selectorMap: OrderSelectorMap = {
    orderCard: [
      '[data-testid*="order"]',
      '[class*="OrderCard"]',
      '[class*="order-card"]',
      '.order-history-item',
      '[class*="OrderHistoryItem"]'
    ],
    restaurantName: [
      '[data-testid="store-name"]',
      '[data-testid="merchant-name"]',
      '[class*="store-name"]',
      '[class*="restaurant-name"]',
      'h3[class*="name"]',
      'h2[class*="name"]',
      '[class*="merchant"]'
    ],
    restaurantId: [
      '[data-store-id]',
      '[data-merchant-id]',
      '[href*="/store/"]',
      '[data-testid*="store"]'
    ],
    orderDate: [
      '[data-testid="order-date"]',
      '[class*="order-date"]',
      '[class*="date"]',
      'time',
      '[datetime]'
    ],
    orderTotal: [
      '[data-testid="order-total"]',
      '[class*="order-total"]',
      '[class*="total"]',
      '[class*="price"]'
    ],
    orderStatus: [
      '[data-testid="order-status"]',
      '[class*="order-status"]',
      '[class*="status"]'
    ],
    itemsList: [
      '[data-testid*="items"]',
      '[class*="items-list"]',
      '[class*="order-items"]',
      'ul[class*="items"]',
      '[class*="item-container"]'
    ],
    itemName: [
      '[data-testid="item-name"]',
      '[class*="item-name"]',
      '[class*="product-name"]',
      'h4',
      'h5'
    ],
    itemQuantity: [
      '[data-testid*="quantity"]',
      '[class*="quantity"]',
      '[class*="qty"]'
    ],
    itemPrice: [
      '[data-testid*="price"]',
      '[class*="price"]',
      '[class*="cost"]'
    ],
    itemModifiers: [
      '[data-testid*="modifier"]',
      '[class*="modifier"]',
      '[class*="customization"]',
      '[class*="addon"]',
      'ul li',
      '.bullet-list li'
    ],
    itemOptions: [
      '[data-testid*="option"]',
      '[class*="option"]',
      '[class*="choice"]',
      '[class*="selection"]'
    ]
  };

  async waitForOrdersList(): Promise<void> {
    logger.info('Waiting for orders list to load');
    
    const primarySelectors = [
      '[data-testid="order-history-list"]',
      '[class*="OrderHistoryList"]',
      '[class*="order-list"]'
    ];
    
    // Try primary selectors first
    for (const selector of primarySelectors) {
      try {
        await waitForElement(selector, 10000);
        logger.debug(`Found orders container with selector: ${selector}`);
        break;
      } catch {
        continue;
      }
    }
    
    // Wait for content to stabilize
    await this.waitForStableContent();
  }

  private async waitForStableContent(): Promise<void> {
    logger.debug('Waiting for content to stabilize');
    
    return new Promise((resolve) => {
      const checkStability = () => {
        const currentHeight = document.body.scrollHeight;
        
        if (currentHeight === this.scrollState.previousHeight) {
          this.scrollState.stableCount++;
          if (this.scrollState.stableCount >= 3) {
            logger.debug('Content appears stable');
            resolve();
            return;
          }
        } else {
          this.scrollState.stableCount = 0;
          this.scrollState.previousHeight = currentHeight;
        }
        
        setTimeout(checkStability, 1000);
      };
      
      checkStability();
    });
  }

  private async waitForStableContentFast(): Promise<void> {
    logger.debug('Waiting for content to stabilize (fast mode)');
    
    return new Promise((resolve) => {
      let localStableCount = 0;
      let localPreviousHeight = document.body.scrollHeight;
      
      const checkStability = () => {
        const currentHeight = document.body.scrollHeight;
        
        if (currentHeight === localPreviousHeight) {
          localStableCount++;
          if (localStableCount >= 2) { // Reduced from 3 to 2
            logger.debug('Content appears stable (fast mode)');
            resolve();
            return;
          }
        } else {
          localStableCount = 0;
          localPreviousHeight = currentHeight;
        }
        
        // Reduced from 1000ms to 200ms for faster checking
        setTimeout(checkStability, 200);
      };
      
      checkStability();
    });
  }

  async autoScrollAndLoadOrders(
    maxOrders: number = 30, 
    maxMonths: number = 3, 
    onProgress?: (progress: { ordersFound: number; isScrolling: boolean; message: string }) => void
  ): Promise<DoorDashOrder[]> {
    logger.info(`Starting auto-scroll to load up to ${maxOrders} orders from last ${maxMonths} months`);
    
    const orders: DoorDashOrder[] = [];
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - maxMonths);
    
    let previousOrderCount = 0;
    let stableScrollCount = 0;
    const maxStableScrolls = 3; // Reduced from 5 for faster completion
    
    // Initial progress report
    onProgress?.({ ordersFound: 0, isScrolling: true, message: 'Starting order analysis...' });
    
    while (orders.length < maxOrders && stableScrollCount < maxStableScrolls) {
      // Get current visible orders
      const currentOrders = this.scrapeVisibleOrders();
      
      // Report progress
      onProgress?.({ 
        ordersFound: orders.length, 
        isScrolling: true, 
        message: `Found ${orders.length}/${maxOrders} orders, scrolling...` 
      });
      
      // Check if we found any new orders
      const newOrders = currentOrders.slice(previousOrderCount);
      let shouldStop = false;
      
      for (const order of newOrders) {
        if (orders.length >= maxOrders) {
          shouldStop = true;
          break;
        }
        
        // Check if order is older than 3 months
        if (order.orderDate < threeMonthsAgo) {
          logger.info(`Found order older than ${maxMonths} months, stopping scroll`);
          shouldStop = true;
          break;
        }
        
        orders.push(order);
      }
      
      if (shouldStop) break;
      
      // Check if we got new orders
      if (currentOrders.length === previousOrderCount) {
        stableScrollCount++;
        logger.debug(`No new orders found, stable count: ${stableScrollCount}/${maxStableScrolls}`);
        
        onProgress?.({ 
          ordersFound: orders.length, 
          isScrolling: true, 
          message: `No new orders found (${stableScrollCount}/${maxStableScrolls})` 
        });
      } else {
        stableScrollCount = 0;
        previousOrderCount = currentOrders.length;
      }
      
      // Scroll down to load more - much faster now
      await this.scrollToLoadMore();
      
      // Reduced wait time from 2000ms to 300ms for much faster scrolling
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    
    // Final progress report
    onProgress?.({ 
      ordersFound: orders.length, 
      isScrolling: false, 
      message: `Analysis complete! Found ${orders.length} orders` 
    });
    
    logger.info(`Finished auto-scroll, found ${orders.length} orders`);
    return orders;
  }

  private async scrollToLoadMore(): Promise<void> {
    const scrollHeight = document.body.scrollHeight;
    
    // Scroll to bottom
    window.scrollTo(0, scrollHeight);
    
    // Reduced wait time from 500ms to 100ms for faster scrolling
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Check if we actually scrolled (infinite scroll triggered)
    const newScrollHeight = document.body.scrollHeight;
    if (newScrollHeight > scrollHeight) {
      logger.debug('Infinite scroll triggered, new content loading');
      // Wait for content to stabilize - use faster version
      await this.waitForStableContentFast();
    }
  }

  private scrapeVisibleOrders(): DoorDashOrder[] {
    const orders: DoorDashOrder[] = [];
    const orderElements = document.querySelectorAll(this.selectorMap.orderCard.join(','));
    
    logger.debug(`Found ${orderElements.length} order elements to parse`);
    
    orderElements.forEach((element, index) => {
      try {
        const order = this.parseOrderElement(element, index);
        if (order) {
          orders.push(order);
        }
      } catch (error) {
        logger.debug(`Failed to parse order element ${index}:`, { error });
      }
    });
    
    return orders;
  }

  private parseOrderElement(element: Element, index: number): DoorDashOrder | null {
    try {
      // Extract order ID (fallback to generated ID)
      const id = element.getAttribute('data-order-id') || 
                 element.getAttribute('id') || 
                 `order_${index}_${Date.now()}`;
      
      // Extract restaurant name using multiple selectors
      const restaurantName = this.findTextUsingSelectors(element, this.selectorMap.restaurantName) || 'Unknown Restaurant';
      
      // Extract restaurant ID if available
      const restaurantId = this.findAttributeUsingSelectors(element, this.selectorMap.restaurantId, ['data-store-id', 'data-merchant-id']);
      
      // Extract order date
      const orderDate = this.parseOrderDate(element);
      
      // Extract items with enhanced parsing
      const items = this.parseOrderItems(element);
      
      // Extract total amount
      const totalAmount = this.parseOrderTotal(element);
      
      // Extract status
      const status = this.findTextUsingSelectors(element, this.selectorMap.orderStatus) || 'completed';
      
      const order: DoorDashOrder = {
        id,
        restaurantName,
        restaurantId: restaurantId || undefined,
        items,
        orderDate,
        totalAmount,
        status
      };
      
      logger.debug(`Parsed order: ${restaurantName} - ${items.length} items - $${totalAmount}`);
      return order;
      
    } catch (error) {
      logger.error(`Error parsing order element:`, { error, index });
      return null;
    }
  }

  private parseOrderItems(orderElement: Element): OrderItem[] {
    const items: OrderItem[] = [];
    
    // Find items container
    const itemsContainer = this.findElementUsingSelectors(orderElement, this.selectorMap.itemsList);
    const itemElements = itemsContainer ? 
      itemsContainer.querySelectorAll('li, [class*="item"]') :
      orderElement.querySelectorAll('[class*="item"]:not([class*="container"])');
    
    logger.debug(`Found ${itemElements.length} item elements in order`);
    
    itemElements.forEach((element, index) => {
      try {
        const item = this.parseOrderItem(element, index);
        if (item) {
          items.push(item);
        }
      } catch (error) {
        logger.debug(`Failed to parse item ${index}:`, { error });
      }
    });
    
    return this.deduplicateItems(items);
  }

  private parseOrderItem(element: Element, index: number): OrderItem | null {
    try {
      // Extract item name
      const name = this.findTextUsingSelectors(element, this.selectorMap.itemName) || 
                   getTextContent(element).split('\n')[0] || 
                   `Item ${index + 1}`;
      
      // Extract quantity (look for patterns like "2x", "3 x", etc.)
      const fullText = getTextContent(element);
      const quantityMatch = fullText.match(/(\d+)\s*x\s*/i);
      const quantity = quantityMatch ? parseInt(quantityMatch[1]) : 1;
      
      // Extract price
      const priceText = this.findTextUsingSelectors(element, this.selectorMap.itemPrice) || fullText;
      const price = this.parsePrice(priceText);
      const unitPrice = quantity > 1 ? price / quantity : price;
      
      // Clean up item name (remove quantity prefix and price suffix)
      const cleanName = name
        .replace(/^\d+x?\s+/i, '')
        .replace(/\$\d+\.\d{2}.*$/, '')
        .trim();
      
      const item: OrderItem = {
        id: `item_${index}_${Date.now()}`,
        name: cleanName,
        quantity,
        price,
        unitPrice
      };
      
      return item;
      
    } catch (error) {
      logger.debug(`Error parsing order item:`, { error, index });
      return null;
    }
  }

  private deduplicateItems(items: OrderItem[]): OrderItem[] {
    const itemMap = new Map<string, OrderItem>();
    
    items.forEach(item => {
      const key = item.name;
      
      if (itemMap.has(key)) {
        // Sum quantities for identical items
        const existing = itemMap.get(key)!;
        existing.quantity += item.quantity;
        existing.price += item.price;
      } else {
        itemMap.set(key, { ...item });
      }
    });
    
    return Array.from(itemMap.values());
  }

  private parseOrderDate(element: Element): Date {
    const dateText = this.findTextUsingSelectors(element, this.selectorMap.orderDate);
    
    if (!dateText) return new Date();
    
    // Handle relative dates
    const cleanText = dateText.toLowerCase().trim();
    
    if (cleanText.includes('today')) {
      return new Date();
    }
    
    if (cleanText.includes('yesterday')) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      return yesterday;
    }
    
    // Handle "X days ago" format
    const daysAgoMatch = cleanText.match(/(\d+)\s+days?\s+ago/);
    if (daysAgoMatch) {
      const daysAgo = parseInt(daysAgoMatch[1]);
      const date = new Date();
      date.setDate(date.getDate() - daysAgo);
      return date;
    }
    
    // Handle "X weeks ago" format
    const weeksAgoMatch = cleanText.match(/(\d+)\s+weeks?\s+ago/);
    if (weeksAgoMatch) {
      const weeksAgo = parseInt(weeksAgoMatch[1]);
      const date = new Date();
      date.setDate(date.getDate() - (weeksAgo * 7));
      return date;
    }
    
    // Handle "X months ago" format
    const monthsAgoMatch = cleanText.match(/(\d+)\s+months?\s+ago/);
    if (monthsAgoMatch) {
      const monthsAgo = parseInt(monthsAgoMatch[1]);
      const date = new Date();
      date.setMonth(date.getMonth() - monthsAgo);
      return date;
    }
    
    // Try to parse as regular date
    const parsed = new Date(dateText);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }

  private parseOrderTotal(element: Element): number {
    const totalText = this.findTextUsingSelectors(element, this.selectorMap.orderTotal);
    return this.parsePrice(totalText || '0');
  }

  private parsePrice(priceText: string): number {
    if (!priceText) return 0;
    
    const match = priceText.match(/\$?(\d+(?:\.\d{2})?)/);
    return match ? parseFloat(match[1]) : 0;
  }

  private findTextUsingSelectors(element: Element, selectors: string[]): string | null {
    for (const selector of selectors) {
      try {
        const found = element.querySelector(selector);
        if (found) {
          const text = getTextContent(found).trim();
          if (text) return text;
        }
      } catch (error) {
        continue;
      }
    }
    return null;
  }

  private findElementUsingSelectors(element: Element, selectors: string[]): Element | null {
    for (const selector of selectors) {
      try {
        const found = element.querySelector(selector);
        if (found) return found;
      } catch (error) {
        continue;
      }
    }
    return null;
  }

  private findAttributeUsingSelectors(element: Element, selectors: string[], attributes: string[]): string | null {
    for (const selector of selectors) {
      try {
        const found = element.querySelector(selector);
        if (found) {
          for (const attr of attributes) {
            const value = found.getAttribute(attr);
            if (value) return value;
          }
          
          // Also check href for store IDs
          const href = found.getAttribute('href');
          if (href) {
            const storeIdMatch = href.match(/\/store\/([^\/\?]+)/);
            if (storeIdMatch) return storeIdMatch[1];
          }
        }
      } catch (error) {
        continue;
      }
    }
    return null;
  }
}