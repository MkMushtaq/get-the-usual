import { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { ShoppingBag, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import type { FrequentItem } from '@/lib/types';

type Status = 'idle' | 'analyzing' | 'ready' | 'ordering' | 'error';

function App() {
  const [status, setStatus] = useState<Status>('idle');
  const [progress, setProgress] = useState('');
  const [mostFrequentItem, setMostFrequentItem] = useState<FrequentItem | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    checkForFrequentItems();

    // Listen for progress updates from background script
    const messageListener = (message: any) => {
      if (message.type === 'ANALYSIS_PROGRESS_UPDATE' && message.progress) {
        const { isScrolling, message: progressMessage } = message.progress;

        if (isScrolling) {
          setStatus('analyzing');
          setProgress(progressMessage);
        } else {
          // Analysis completed
          setStatus('ready');
          setProgress('Analysis complete! Found your most frequent item.');
          // Refresh frequent items after a short delay
          setTimeout(() => {
            checkForFrequentItems();
          }, 1000);
        }
      }

      // Listen for analysis completion
      if (message.type === 'ANALYSIS_COMPLETE') {
        setStatus('ready');
        setProgress('Analysis complete! Ready to order your usual.');
        checkForFrequentItems();
      }
    };

    chrome.runtime.onMessage.addListener(messageListener);

    return () => {
      chrome.runtime.onMessage.removeListener(messageListener);
    };
  }, []);

  const checkForFrequentItems = async () => {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_FREQUENT_ITEMS' });
      const frequentItems = response.data || [];

      if (frequentItems.length > 0) {
        setMostFrequentItem(frequentItems[0]);
        setStatus('ready');
      } else {
        setStatus('idle');
        setProgress('Visit your DoorDash orders page to analyze your history');
      }
    } catch (err) {
      setStatus('error');
      setError('Failed to load data');
    }
  };

  const handleGetUsual = async () => {
    if (!mostFrequentItem) {
      // Need to analyze orders first
      setStatus('analyzing');
      setProgress('Opening DoorDash orders page...');
      setError(''); // Clear any previous errors

      try {
        // Get the current active tab
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (activeTab?.id) {
          if (activeTab.url?.includes('doordash.com/orders')) {
            // Already on orders page, trigger analysis directly
            setProgress('Starting analysis on current page...');

            // Send message to content script to start analysis
            chrome.tabs.sendMessage(activeTab.id, {
              type: 'ANALYZE_ORDERS'
            }).catch(() => {
              // If content script not loaded, navigate to refresh
              chrome.tabs.update(activeTab.id, {
                url: 'https://www.doordash.com/orders/'
              });
            });

          } else if (activeTab.url?.includes('doordash.com')) {
            // On DoorDash but not orders page, navigate there
            setProgress('Navigating to orders page...');
            await chrome.tabs.update(activeTab.id, {
              url: 'https://www.doordash.com/orders/'
            });
          } else {
            // Not on DoorDash, navigate there
            setProgress('Navigating to DoorDash orders...');
            await chrome.tabs.update(activeTab.id, {
              url: 'https://www.doordash.com/orders/'
            });
          }
        }

        // Update progress message
        setTimeout(() => {
          if (status === 'analyzing') {
            setProgress('Analysis starting... Keep this popup open to see progress');
          }
        }, 2000);

        // The progress will now be updated via the message listener
        // No need for polling - the real-time updates will handle it

        // Set a longer timeout since we have real-time progress
        setTimeout(() => {
          if (status === 'analyzing') {
            setStatus('error');
            setError('Analysis timed out. The page might not have loaded properly. Please try again.');
          }
        }, 60000); // Increased timeout to 60 seconds

      } catch (err) {
        setStatus('error');
        setError('Failed to open DoorDash page');
      }
    } else {
      // Order the usual item - simplified flow
      setStatus('ordering');
      setProgress(`Proceeding to checkout for ${mostFrequentItem.item.name}...`);

      try {
        // Get the current active tab
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (activeTab?.id) {
          // Send message to content script to click cart and proceed to checkout
          chrome.tabs.sendMessage(activeTab.id!, {
            type: 'PROCEED_TO_CHECKOUT'
          }).then(() => {
            setStatus('ready');
            setProgress('Proceeding to checkout! Check your cart.');
          }).catch(() => {
            setStatus('error');
            setError('Failed to proceed to checkout. Make sure you have items in your cart.');
          });
        }

      } catch (err) {
        setStatus('error');
        setError('Failed to initiate checkout');
      }
    }
  };

  const getButtonText = () => {
    switch (status) {
      case 'analyzing':
        return 'Analyzing...';
      case 'ordering':
        return 'Ordering...';
      case 'ready':
        return mostFrequentItem ? `Order "${mostFrequentItem.item.name}"` : 'Get the usual';
      case 'error':
        return 'Try again';
      default:
        return 'Get the usual!';
    }
  };

  const getIcon = () => {
    switch (status) {
      case 'analyzing':
      case 'ordering':
        return <Loader2 className="w-5 h-5 animate-spin" />;
      case 'ready':
        return <CheckCircle className="w-5 h-5" />;
      case 'error':
        return <AlertCircle className="w-5 h-5" />;
      default:
        return <ShoppingBag className="w-5 h-5" />;
    }
  };

  return (
    <div className="w-80 p-6 bg-white">
      <div className="text-center mb-6">
        <h1 className="text-xl font-bold text-gray-800 mb-2">Get The Usual</h1>
        {mostFrequentItem && status === 'ready' && (
          <div className="text-sm text-gray-600">
            <p className="font-medium">{mostFrequentItem.item.name}</p>
            <p>from {mostFrequentItem.restaurantName}</p>
            <p className="text-xs text-gray-500">Ordered {mostFrequentItem.frequency} times</p>
          </div>
        )}
      </div>

      <button
        onClick={handleGetUsual}
        disabled={status === 'analyzing' || status === 'ordering'}
        className={`
          w-full py-3 px-6 rounded-lg font-semibold flex items-center justify-center gap-2 transition-all
          ${status === 'error'
            ? 'bg-red-500 hover:bg-red-600 text-white'
            : status === 'ready'
              ? 'bg-orange-500 hover:bg-orange-600 text-white shadow-lg hover:shadow-xl transform hover:-translate-y-0.5'
              : 'bg-orange-400 text-white'
          }
          ${(status === 'analyzing' || status === 'ordering') ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}
        `}
      >
        {getIcon()}
        {getButtonText()}
      </button>

      {status === 'analyzing' && (
        <div className="mt-4 p-4 bg-orange-50 border-2 border-orange-200 rounded-lg">
          <div className="text-center">
            <div className="mb-2">
              <div className="inline-flex items-center justify-center w-8 h-8 bg-orange-100 rounded-full mb-2">
                <div className="w-3 h-3 bg-orange-500 rounded-full animate-pulse"></div>
              </div>
            </div>
            <p className="text-sm text-gray-700 font-medium mb-2">{progress}</p>
            <div className="bg-gray-200 rounded-full h-3 mb-2">
              <div className="bg-orange-500 h-3 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, (parseInt(progress.match(/\d+/)?.[0] || '0') || 0) * 3)}%` }}>
              </div>
            </div>
            <div className="bg-yellow-100 border border-yellow-300 rounded-md p-2 mt-3">
              <p className="text-xs text-yellow-800 font-semibold">
                ⚠️ Keep this popup open to see progress
              </p>
            </div>
          </div>
        </div>
      )}

      {progress && status !== 'analyzing' && (
        <div className="mt-4 text-center">
          <p className="text-sm text-gray-600">{progress}</p>
        </div>
      )}

      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {status === 'idle' && (
        <div className="mt-4 text-center">
          <p className="text-xs text-gray-500">
            First time? Visit your DoorDash orders page to analyze your history
          </p>
        </div>
      )}
    </div>
  );
}

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<App />);
}