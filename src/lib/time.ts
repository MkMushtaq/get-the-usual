export const TIME_CONSTANTS = {
  MINUTE: 60 * 1000,
  HOUR: 60 * 60 * 1000,
  DAY: 24 * 60 * 60 * 1000,
  WEEK: 7 * 24 * 60 * 60 * 1000,
  MONTH: 30 * 24 * 60 * 60 * 1000,
} as const;

/**
 * Check if a date is within the last N days
 */
export function isWithinDays(date: Date, days: number): boolean {
  const now = new Date();
  const timeDiff = now.getTime() - date.getTime();
  return timeDiff <= days * TIME_CONSTANTS.DAY;
}

/**
 * Check if a date is within the last N months
 */
export function isWithinMonths(date: Date, months: number): boolean {
  const now = new Date();
  const monthsAgo = new Date(now);
  monthsAgo.setMonth(monthsAgo.getMonth() - months);
  return date >= monthsAgo;
}

/**
 * Format date for display
 */
export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format relative time (e.g., "2 days ago")
 */
export function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffInMs = now.getTime() - date.getTime();
  
  if (diffInMs < TIME_CONSTANTS.HOUR) {
    const minutes = Math.floor(diffInMs / TIME_CONSTANTS.MINUTE);
    return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
  }
  
  if (diffInMs < TIME_CONSTANTS.DAY) {
    const hours = Math.floor(diffInMs / TIME_CONSTANTS.HOUR);
    return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
  }
  
  if (diffInMs < TIME_CONSTANTS.WEEK) {
    const days = Math.floor(diffInMs / TIME_CONSTANTS.DAY);
    return `${days} day${days !== 1 ? 's' : ''} ago`;
  }
  
  if (diffInMs < TIME_CONSTANTS.MONTH) {
    const weeks = Math.floor(diffInMs / TIME_CONSTANTS.WEEK);
    return `${weeks} week${weeks !== 1 ? 's' : ''} ago`;
  }
  
  const months = Math.floor(diffInMs / TIME_CONSTANTS.MONTH);
  return `${months} month${months !== 1 ? 's' : ''} ago`;
}

/**
 * Get the start of today
 */
export function getStartOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

/**
 * Get the start of N days ago
 */
export function getDaysAgo(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(0, 0, 0, 0);
  return date;
}