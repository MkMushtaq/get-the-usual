# DoorDash Get The Usual - Chrome Extension

A Chrome extension that analyzes your DoorDash order history to identify your most frequently ordered items and provides a quick "Get The Usual" button to reorder them with one click.

## Features

- **Order Analysis**: Automatically analyzes your last 30 orders or 3 months of history (whichever comes first)
- **Frequent Item Detection**: Identifies your most commonly ordered items across all restaurants
- **One-Click Reordering**: "Get The Usual" button that adds your favorite item to cart and proceeds to checkout
- **Smart Storage**: Uses Chrome's local storage with typed data management
- **Modern UI**: Clean, responsive popup interface built with React and Tailwind CSS

## Architecture

### File Structure
```
/src
  /background/index.ts     # Service worker for Chrome extension
  /content/doordash.ts     # Content script injected into DoorDash pages
  /popup/App.tsx           # React popup interface
  /popup/index.html        # Popup HTML template
  /lib/dom.ts             # DOM manipulation utilities
  /lib/time.ts            # Time/date utilities
  /lib/storage.ts         # Chrome storage wrapper with TypeScript
  /lib/types.ts           # TypeScript type definitions
  /lib/log.ts             # Logging utilities
manifest.json             # Chrome extension manifest
```

### Key Components

1. **Background Script** (`src/background/index.ts`)
   - Manages extension lifecycle
   - Handles communication between components
   - Periodic data cleanup
   - Navigation to DoorDash pages

2. **Content Script** (`src/content/doordash.ts`)
   - Injected into DoorDash pages
   - Scrapes order history from `/orders` route
   - Analyzes frequent items
   - Adds "Get The Usual" button to pages
   - Handles cart operations

3. **Popup Interface** (`src/popup/App.tsx`)
   - Displays frequent items
   - Shows last sync status
   - Quick access to DoorDash
   - Settings overview

4. **Storage Layer** (`src/lib/storage.ts`)
   - Typed wrapper around chrome.storage.local
   - Handles order data persistence
   - Settings management

## Installation

1. Clone this repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Build the extension:
   ```bash
   npm run build
   ```

4. Load the extension in Chrome:
   - Open Chrome and go to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked" and select the `dist` folder

## Development

### Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build production version
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier
- `npm run zip` - Build and create distribution ZIP

### Development Workflow

1. Run `npm run dev` to start the development server
2. Load the extension from the `dist` folder in Chrome
3. Make changes to the source code
4. The extension will automatically reload with your changes

## Usage

1. **Initial Setup**: Visit your DoorDash orders page (`https://www.doordash.com/orders/`) to let the extension analyze your order history
2. **View Frequent Items**: Click the extension popup to see your most ordered items
3. **Quick Reorder**: Use the "Get The Usual" button that appears on DoorDash pages
4. **Manual Refresh**: Click the refresh button in the popup to update your order analysis

## Permissions

- `storage`: Store order analysis data locally
- `scripting`: Inject content scripts into DoorDash pages
- `tabs`: Navigate between DoorDash pages
- `host_permissions`: Access DoorDash domain for content injection

## Technical Details

### Order Analysis Algorithm

1. Scrapes orders from DoorDash orders page
2. Parses order details (items, restaurant, date, price)
3. Analyzes item frequency across all orders
4. Considers quantity multipliers for accurate frequency counting
5. Sorts by frequency and recency
6. Stores top items for quick access

### Data Storage

- Orders are stored with full details for analysis
- Frequent items are cached for quick popup display
- Settings control analysis parameters (days, order count)
- Automatic cleanup removes orders older than 6 months

### Security & Privacy

- All data stored locally in Chrome's storage
- No external servers or data transmission
- Respects DoorDash's rate limiting
- Graceful error handling for page structure changes

## Limitations

- Requires manual visit to orders page for initial analysis
- Depends on DoorDash's page structure (may need updates if they change)
- Limited to visible order history on the orders page
- Cannot access DoorDash's internal APIs

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

MIT License - see LICENSE file for details