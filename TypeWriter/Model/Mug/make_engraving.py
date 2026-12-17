# Draws the engraving height maps (white = surface, black = cut). Run:  python3 make_engraving.py
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
TEXT = 'NINA X JUSTIN'
FONT = '/System/Library/Fonts/Supplemental/Courier New Bold.ttf'

def strip(text, w=2048, h=256, size=190):
    img = Image.new('L', (w, h), 255)
    d = ImageDraw.Draw(img)
    f = ImageFont.truetype(FONT, size)
    x0, y0, x1, y1 = d.textbbox((0, 0), text, font=f)
    d.text(((w - (x1 - x0)) / 2 - x0, (h - (y1 - y0)) / 2 - y0), text, font=f, fill=0, stroke_width=3, stroke_fill=0)
    return img.filter(ImageFilter.GaussianBlur(2.2))

os.makedirs(os.path.join(HERE, 'textures'), exist_ok=True)
img = strip(TEXT)
img.rotate(90, expand=True).save(os.path.join(HERE, 'textures', 'engraving_vertical.png'))   # reads bottom-to-top on the mug
img.save(os.path.join(HERE, 'textures', 'engraving_horizontal.png'))                        # on the saucer rim
print('ok')
