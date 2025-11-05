#!/usr/bin/env python3
"""
Generate placeholder icons for Prism app
"""
from PIL import Image, ImageDraw, ImageFont
import os

def create_icon(size, filename):
    """Create a simple icon with the app name"""
    # Create image with a nice blue gradient background
    img = Image.new('RGB', (size, size), color='#007AFF')
    draw = ImageDraw.Draw(img)

    # Draw a simple geometric pattern
    # Draw a prism-like shape
    padding = size // 8

    # Draw white letter P
    try:
        # Try to use a system font
        font_size = size // 2
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", font_size)
    except:
        # Fallback to default font
        font = ImageFont.load_default()

    # Draw the letter P in white
    text = "P"
    bbox = draw.textbbox((0, 0), text, font=font)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]

    position = ((size - text_width) // 2, (size - text_height) // 2 - size // 16)
    draw.text(position, text, fill='white', font=font)

    # Save the image
    img.save(filename, 'PNG')
    print(f"Created {filename}")

def main():
    icons_dir = 'src-tauri/icons'
    os.makedirs(icons_dir, exist_ok=True)

    # Create different sizes
    create_icon(32, os.path.join(icons_dir, '32x32.png'))
    create_icon(128, os.path.join(icons_dir, '128x128.png'))
    create_icon(256, os.path.join(icons_dir, '128x128@2x.png'))
    create_icon(512, os.path.join(icons_dir, 'icon.png'))

    print("\nPlaceholder icons created successfully!")
    print("Note: For production, you should create proper icons using a design tool.")
    print("You can use 'tauri icon' command to generate all formats from a 512x512 source image.")

if __name__ == '__main__':
    main()
