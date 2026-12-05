from PIL import Image,ImageDraw
from pathlib import Path
from random import Random
root=Path(__file__).resolve().parent
im=Image.open(root/'board.png').convert('L').convert('RGB')
im=im.point(lambda x:x)
for y in range(im.height):
    for x in range(im.width):
        n=im.getpixel((x,y))[0]
        im.putpixel((x,y),(n//2+9,n//2+4,n+23))
d=ImageDraw.Draw(im);r=Random(14)
for _ in range(115):
    x,y=r.randrange(im.width),r.randrange(205)
    d.point((x,y),fill='#c0b2dd')
for x,y in [(32,73),(132,35),(152,88),(75,48),(113,127),(39,157)]:
    d.line((x-2,y,x+2,y),fill='#d6bfdc');d.line((x,y-2,x,y+2),fill='#d6bfdc')
d.ellipse((158,20,183,45),fill='#ffdf9d')
d.ellipse((166,15,188,38),fill=im.getpixel((170,18)))
im.save(root.parent/'server'/'moon.png')
im.crop((0,0,225,115)).resize((180,92)).save(root/'moon-preview.png')
