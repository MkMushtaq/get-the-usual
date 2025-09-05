export interface DoorDashOrder {
  id: string;
  restaurantName: string;
  restaurantId?: string;
  items: OrderItem[];
  orderDate: Date;
  totalAmount: number;
  status: string;
}

export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  customizations?: string[];
  unitPrice?: number;
  modifiers?: string[];
  options?: string[];
}

export interface FrequentItem {
  item: OrderItem;
  restaurantName: string;
  restaurantId?: string;
  frequency: number;
  lastOrderDate: Date;
}

export interface ExtensionStorage {
  orders: DoorDashOrder[];
  frequentItems: FrequentItem[];
  lastSync: Date;
  settings: {
    maxOrdersToAnalyze: number;
    maxDaysToAnalyze: number;
  };
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: Date;
  context?: Record<string, any>;
}
export interface OrderSelectorMap {
  orderCard: string[];
  restaurantName: string[];
  restaurantId: string[];
  orderDate: string[];
  orderTotal: string[];
  orderStatus: string[];
  itemsList: string[];
  itemName: string[];
  itemQuantity: string[];
  itemPrice: string[];
  itemModifiers: string[];
  itemOptions: string[];
}

export interface ScrollState {
  previousHeight: number;
  stableCount: number;
  maxStableChecks: number;
}
