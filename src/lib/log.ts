import type { LogLevel, LogEntry } from './types';

class Logger {
  private isDevelopment = false; // Set to true for development
  
  private log(level: LogLevel, message: string, context?: Record<string, any>): void {
    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date(),
      context
    };

    if (this.isDevelopment) {
      const logMethod = level === 'error' ? console.error : 
                      level === 'warn' ? console.warn : 
                      console.log;
      
      logMethod(`[DoorDash Extension] ${level.toUpperCase()}: ${message}`, context || '');
    }

    // Store logs in chrome.storage for debugging
    this.storeLog(entry);
  }

  private async storeLog(entry: LogEntry): Promise<void> {
    try {
      const logs = await chrome.storage.local.get(['extension_logs']);
      const currentLogs = logs.extension_logs || [];
      
      // Keep only last 100 logs
      const updatedLogs = [...currentLogs, entry].slice(-100);
      
      await chrome.storage.local.set({ extension_logs: updatedLogs });
    } catch (error) {
      console.error('Failed to store log:', error);
    }
  }

  debug(message: string, context?: Record<string, any>): void {
    this.log('debug', message, context);
  }

  info(message: string, context?: Record<string, any>): void {
    this.log('info', message, context);
  }

  warn(message: string, context?: Record<string, any>): void {
    this.log('warn', message, context);
  }

  error(message: string, context?: Record<string, any>): void {
    this.log('error', message, context);
  }

  async getLogs(): Promise<LogEntry[]> {
    try {
      const result = await chrome.storage.local.get(['extension_logs']);
      return result.extension_logs || [];
    } catch (error) {
      console.error('Failed to get logs:', error);
      return [];
    }
  }

  async clearLogs(): Promise<void> {
    try {
      await chrome.storage.local.remove(['extension_logs']);
    } catch (error) {
      console.error('Failed to clear logs:', error);
    }
  }
}

export const logger = new Logger();