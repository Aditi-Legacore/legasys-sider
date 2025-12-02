# Sider AI Chrome Extension

A modern Chrome extension that provides AI-powered text assistance using Groq AI. Select any text on a webpage to explain, expand, or chat with AI.

## 🚀 Quick Start

**Installation:**
1. Open Chrome → `chrome://extensions/`
2. Enable "Developer mode" (top-right toggle)
3. Click "Load unpacked" → Select `d:\sider Ai Ext\sider ai 2\dist` folder
4. Done! Visit any website and look for the purple floating icon

**Quick Test:**
- Select any text → Click "Explain" → Get AI explanation
- Or click the floating icon → Chat with AI

See [QUICK_START.md](QUICK_START.md) for detailed instructions.

## Features

- 🎯 **Floating Icon**: Always-visible icon in the bottom-right corner
- ✨ **Text Selection**: Select text to see Explain, Expand, and Ask AI options
- 🤖 **AI-Powered**: Uses Groq AI for intelligent responses
- 💬 **Side Panel Chat**: Full chat interface with conversation history
- 🎨 **Modern UI**: Beautiful dark theme with glassmorphism effects

## Installation

### Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Build the extension:
   ```bash
   npm run build
   ```

3. Load in Chrome:
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked"
   - Select the `dist` folder

### Usage

1. **Floating Icon**: Click the Sider AI icon in the bottom-right of any webpage to open the side panel
2. **Text Selection**: Select any text on a webpage, then click:
   - **Explain**: Get a detailed explanation
   - **Expand**: Get more context and details
   - **Ask AI**: Ask a custom question about the text
3. **Chat**: Use the side panel to have a conversation with AI

## Development

Run the development server to work on the UI:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the side panel interface.

## Build

To create a production build:

```bash
npm run build
```

This will create a `dist` folder ready for Chrome Web Store upload.

## Troubleshooting

**AI not responding?**
- See [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for detailed debugging steps
- Check DevTools Console: Right-click extension → "Inspect views: index.html"
- Verify API key is working (instructions in troubleshooting guide)

**Extension not loading?**
- Verify all files are in the `dist` folder
- Check for errors in `chrome://extensions/`
- Try rebuilding: `npm run build`

**Need comprehensive testing?**
- See [testing_guide.md](testing_guide.md) in the artifacts folder

## Technologies

- **Next.js 14**: React framework with App Router
- **Tailwind CSS**: Utility-first CSS framework
- **Groq AI**: Fast AI inference API
- **Chrome Extension Manifest V3**: Latest extension standard

## License

MIT
