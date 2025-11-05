# Application Icons

This directory should contain the application icons in the following formats:

- `32x32.png` - 32x32 pixel PNG icon
- `128x128.png` - 128x128 pixel PNG icon
- `128x128@2x.png` - 256x256 pixel PNG icon for retina displays
- `icon.icns` - macOS icon file
- `icon.ico` - Windows icon file

## Generating Icons

To generate icons from a source image, you can use the Tauri CLI:

1. Create a 512x512 PNG image named `icon.png` in this directory
2. Run: `npm install -g @tauri-apps/cli`
3. Run: `tauri icon path/to/your/icon.png`

Or use online tools:
- https://www.icoconverter.com/ - For ICO files
- https://cloudconvert.com/png-to-icns - For ICNS files

For development, Tauri will use default icons if these are missing, but they should be added before building for production.
