/**
 * Wait for an element to appear in the DOM
 */
export function waitForElement(
  selector: string,
  timeout = 10000
): Promise<Element> {
  return new Promise((resolve, reject) => {
    const element = document.querySelector(selector);
    if (element) {
      resolve(element);
      return;
    }

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of Array.from(mutation.addedNodes)) {
          if (node instanceof Element) {
            const found = node.matches(selector) 
              ? node 
              : node.querySelector(selector);
            
            if (found) {
              observer.disconnect();
              resolve(found);
              return;
            }
          }
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Element ${selector} not found within ${timeout}ms`));
    }, timeout);
  });
}

/**
 * Wait for multiple elements to appear
 */
export async function waitForElements(
  selectors: string[],
  timeout = 10000
): Promise<Element[]> {
  const promises = selectors.map((selector) =>
    waitForElement(selector, timeout)
  );
  return Promise.all(promises);
}

/**
 * Click an element and wait for it to be clickable
 */
export async function safeClick(
  element: Element,
  delay = 100
): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      if (element instanceof HTMLElement) {
        element.click();
      } else {
        const event = new MouseEvent('click', {
          view: window,
          bubbles: true,
          cancelable: true,
        });
        element.dispatchEvent(event);
      }
      resolve();
    }, delay);
  });
}

/**
 * Extract text content from an element, handling various cases
 */
export function getTextContent(element: Element | null): string {
  if (!element) return '';
  
  // Remove script and style elements
  const clone = element.cloneNode(true) as Element;
  const scripts = clone.querySelectorAll('script, style');
  scripts.forEach((script) => script.remove());
  
  return clone.textContent?.trim() || '';
}

/**
 * Check if element is visible in viewport
 */
export function isElementVisible(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    style.visibility !== 'hidden' &&
    style.display !== 'none' &&
    rect.top < window.innerHeight &&
    rect.bottom > 0 &&
    rect.left < window.innerWidth &&
    rect.right > 0
  );
}

/**
 * Scroll element into view smoothly
 */
export function scrollIntoView(
  element: Element,
  behavior: ScrollBehavior = 'smooth'
): void {
  element.scrollIntoView({
    behavior,
    block: 'center',
    inline: 'nearest',
  });
}

/**
 * Create a button element with specified properties
 */
export function createButton(
  text: string,
  onClick: () => void,
  className = ''
): HTMLButtonElement {
  const button = document.createElement('button');
  button.textContent = text;
  button.className = `doordash-extension-btn ${className}`;
  button.addEventListener('click', onClick);
  return button;
}

/**
 * Insert CSS styles into the page
 */
export function injectCSS(css: string): void {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}