# Prism

A lightweight, clean desktop application for chatting with AI models, starting with Claude.

## Features

- Clean, minimal iMessage-like interface
- Chat with Claude Sonnet 4.5
- File upload support (images, PDFs, text files, code files)
- Conversation history with persistent storage
- Markdown formatting and syntax highlighting
- Secure API key storage
- Keyboard shortcuts for power users

## Prerequisites

- Rust (latest stable)
- Node.js and npm
- Anthropic API key

## Installation

1. Install dependencies:
```bash
npm install
```

2. Generate app icons (optional, but recommended):
```bash
# You'll need to create icon files or use a tool like:
# npm install -g @tauri-apps/cli
# Then place a 512x512 icon.png in src-tauri/icons/
```

3. Run in development mode:
```bash
npm run dev
```

4. Build for production:
```bash
npm run build
```

## Usage

1. Launch the application
2. Click Settings and enter your Anthropic API key
3. Start chatting with Claude
4. Use the attachment button or Cmd/Ctrl+O to upload files

## Keyboard Shortcuts

- **Enter** - Send message
- **Shift + Enter** - New line in message
- **Cmd/Ctrl + N** - Start new chat
- **Cmd/Ctrl + K** - Focus model selector
- **Cmd/Ctrl + O** - Open file picker

## File Support

Supported file types for upload:
- Images: PNG, JPG, JPEG, GIF, WEBP
- Documents: PDF
- Text: TXT, MD
- Code: JS, TS, PY, RS, JAVA, C, CPP, GO, RB, PHP, SWIFT, KT
- Data: JSON, XML, CSV, HTML, CSS

## Architecture

- **Frontend**: Vanilla JavaScript, HTML, CSS
- **Backend**: Rust with Tauri
- **Storage**: Local filesystem for conversations
- **Security**: System keychain for API key storage

## Development

The project structure:
```
Prism/
├── src/                  # Frontend code
│   ├── index.html
│   ├── styles.css
│   └── main.js
├── src-tauri/           # Rust backend
│   ├── src/
│   │   └── main.rs
│   ├── Cargo.toml
│   └── tauri.conf.json
└── package.json
```

## License

Private project
