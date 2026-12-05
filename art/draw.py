"""Editable source for the game's original palette, sprites and landscape layers."""
from PIL import Image, ImageDraw
from pathlib import Path
from random import Random
from math import sin
P = Path(__file__).parent
def sprite(k):
    im=Image.new('RGBA',(32,32)); d=ImageDraw.Draw(im)
    def shape(coords,color): d.polygon(coords,fill=color)
    def block(coords,color): d.rectangle(coords,fill=color)
    dark = '#422e27'
    if k==0:
        shape([(12,16),(21,16),(20,21),(21,26),(20,29),(17,30),(12,30),(10,28),(11,24)],dark)
        shape([(13,17),(19,17),(18,22),(20,26),(18,28),(12,28),(12,25)],'#e1b782')
        block((13,21,15,27),'#ffe9b3');block((17,24,18,26),'#bf8a61')
        shape([(2,16),(4,12),(6,10),(8,7),(12,4),(17,3),(20,4),(23,7),(25,9),(28,13),(30,16),(30,18),(27,20),(21,21),(11,21),(5,20),(1,18)],dark)
        shape([(3,16),(6,11),(10,7),(13,5),(18,4),(22,7),(25,11),(28,14),(29,17),(24,18),(10,19),(3,18)],'#bc4834')
        shape([(4,15),(8,10),(12,6),(17,5),(20,6),(24,10),(25,13),(20,15),(12,16)],'#ec5c42')
        shape([(8,10),(12,6),(16,5),(16,6),(12,8),(11,10)],'#ff9062')
        for x,y,w,h in [(5,15,3,2),(9,10,3,2),(14,7,3,2),(18,12,4,2),(24,15,3,2)]:
            block((x,y,x+w-1,y+h-1),'#ffe6b5');d.point((x+w-1,y),'#e8c5a1')
        block((8,19,22,19),'#dfb598')
    elif k==1:
        shape([(13,15),(19,15),(19,22),(22,26),(21,29),(17,30),(12,29),(11,27),(13,22)],dark)
        shape([(14,16),(18,16),(17,22),(20,27),(18,28),(13,27),(14,23)],'#deb987')
        block((14,21,15,26),'#ffecc2')
        shape([(1,13),(3,11),(5,10),(7,8),(11,7),(14,8),(18,8),(22,6),(25,7),(27,9),(30,10),(31,13),(28,16),(24,17),(21,19),(10,19),(7,17),(4,17),(1,15)],dark)
        shape([(3,13),(6,11),(9,9),(12,9),(15,10),(19,10),(22,8),(25,8),(28,11),(29,13),(24,15),(19,16),(10,16),(5,15)],'#ab76c7')
        shape([(4,14),(9,10),(12,10),(14,11),(19,11),(22,9),(24,9),(23,11),(19,13),(15,14),(9,13)],'#d7a3dd')
        block((9,9,11,10),'#f0c5e8');block((22,8,24,8),'#f0c5e8')
        block((8,16,23,16),'#dbb1b9');block((11,17,20,17),'#a1768b')
    else:
        # Lobed funnel and gill ridges converging into a tapered stem.
        shape([(1,10),(3,7),(5,7),(7,9),(10,9),(12,6),(15,5),(17,6),(19,8),(22,8),(24,6),(28,6),(30,8),(30,11),(28,14),(25,16),(21,18),(18,21),(17,25),(19,27),(18,29),(14,30),(11,28),(12,24),(13,21),(11,18),(7,16),(4,15),(2,13)],dark)
        shape([(3,10),(4,9),(7,11),(11,11),(13,8),(15,7),(18,10),(22,10),(25,8),(28,8),(28,11),(26,13),(21,16),(17,19),(15,24),(16,27),(14,28),(13,27),(15,20),(13,17),(9,15),(5,14)],'#e99a2d')
        shape([(3,10),(4,8),(7,10),(11,10),(13,7),(15,6),(18,9),(22,9),(25,7),(28,7),(29,9),(26,10),(23,12),(19,12),(17,11),(13,13),(9,13),(6,12)],'#ffd268')
        shape([(10,11),(13,9),(16,8),(18,10),(20,10),(19,11),(16,10),(13,12)],'#dc8a28')
        d.line([(5,13),(10,14),(15,18)],fill='#c17b26')
        d.line([(26,12),(21,14),(16,19)],fill='#b26c29')
        d.line([(22,13),(18,14),(16,17)],fill='#ffe085')
        d.line([(14,13),(16,16)],fill='#ffe085')
        d.line([(15,22),(14,26),(15,27)],fill='#ffd373')
    return im

def pine(d,x,bottom,h,color):
    w=int(h*.32)
    d.rectangle((x-1,bottom-h,x+1,bottom),fill=color)
    for f,span in [(.02,.39),(.18,.63),(.33,.81),(.53,1)]:
        tip=int(bottom-h+h*f); base=min(bottom-2,int(tip+h*.43))
        d.polygon([(x,tip),(x+int(w*span),base),(x+3,base-1),(x-1,base+1),(x-int(w*span),base)],fill=color)
def landscape(moon=False):
    rng=Random(43 if moon else 81)
    w,h=(225,270) if moon else (640,112)
    im=Image.new('RGB',(w,h),'#193b3e' if moon else '#e8e9c4');d=ImageDraw.Draw(im)
    if moon:
        for y in range(h):
            t=y/h; d.line((0,y,w,y),fill=(int(19+10*t),int(44+24*t),int(45+20*t)))
        for _ in range(48):
            x,y=rng.randrange(w),rng.randrange(h-50)
            d.point((x,y),fill='#526e60')
        palettes=['#274748','#264647','#244242']
    else:
        d.ellipse((453,10,491,48),fill='#f7c27b')
        for x,y in [(230,37),(323,13),(394,28),(541,21),(165,18),(568,35),(505,10)]:
            for j in range(3):
                d.rectangle((x+j*8,y-j%2*2,x+j*8+12,y+2),fill='#f8f4d8')
        for x,y in [(433,21),(441,17),(506,27)]:
            d.line([(x-3,y),(x-1,y+1),(x,y+2),(x+2,y),(x+3,y)],fill='#969f7f')
        palettes=['#b7c7a6','#95ad8e','#667f69']
    for j,c in enumerate(palettes):
        y0=(h-[48,29,12][j]) if moon else [63,78,100][j]
        pts=[]
        for x in range(-10,w+11,4):
            y=int(y0+8*sin(x/30+j)+7*sin(x/73+j*3))
            pts.append((x,y))
        d.polygon(pts+[(w+10,h),(-10,h)],fill=c)
        for x in range(-10,w+15,5 if j==0 else 10):
            y=int(y0+8*sin(x/30+j)+7*sin(x/73+j*3))+3
            ht=rng.randint(5,16)+j*5
            pine(d,x+rng.randint(-3,3),y,ht,c)
    if not moon:
        # A curved sunlit path recedes through the meadow.
        d.polygon([(427,80),(447,80),(424,85),(392,88),(390,91),(430,96),(449,102),(439,111),(370,111),(410,104),(411,101),(382,96),(367,93),(378,88),(413,84)],fill='#d7c397')
        for x,ht in [(283,42),(270,30),(565,61),(580,47),(626,75),(614,50),(533,36),(306,26)]:
            pine(d,x,104+(x%9),ht,'#405e50')
        for x in range(235,w,2):
            y=rng.randrange(98,112)
            if rng.random()<.4: d.line((x,y,x+2,y-1),fill=rng.choice(['#9da47a','#adb98e','#4f6d57']))
        # A foreground group of the actual game mushrooms.
        for k,x,bottom,s in [(0,560,115,41),(2,593,113,26),(1,540,113,23)]:
            v=sprite(k).resize((s,s),Image.Resampling.NEAREST);im.paste(v,(x,bottom-s),v)
        # Clear sky on the left leaves a quiet area for live heading text.
        for x in range(250):
            a=max(0,min(1,(x-145)/105))
            for y in range(h):
                p=im.getpixel((x,y));im.putpixel((x,y),tuple(round(t*(1-a)+q*a) for t,q in zip((232,233,196),p)))
    return im
for i in range(3): sprite(i).save(P/f'sprite{i}.png')
landscape().save(P/'meadow.png');landscape(True).save(P/'board.png')
icon=Image.new('RGB',(64,64),'#e8e9c4');d=ImageDraw.Draw(icon)
for x,y in [(7,13),(49,12),(57,35),(12,48),(7,40)]:
    d.line((x-1,y,x+1,y),fill='#a7b58d');d.line((x,y-1,x,y+1),fill='#a7b58d')
cap=sprite(0).resize((56,56),Image.Resampling.NEAREST);icon.paste(cap,(4,3),cap)
icon.resize((576,576),Image.Resampling.NEAREST).save(P/'vk-icon.png')
sprite(0).save(P/'favicon.png')
basket=Image.new('RGBA',(32,32));d=ImageDraw.Draw(basket)
d.arc((8,4,24,25),177,358,fill='#715537',width=3);d.arc((9,5,23,24),177,358,fill='#ce9e5a',width=1)
for k,x,y in [(1,1,7),(0,10,5),(2,18,7)]:
    v=sprite(k).resize((13,13),Image.Resampling.NEAREST);basket.paste(v,(x,y),v)
d.polygon([(2,15),(30,15),(28,24),(25,28),(7,28),(4,24)],fill='#684b32')
d.polygon([(4,17),(28,17),(26,24),(24,26),(8,26),(6,23)],fill='#c6934f')
for y in (19,23):
    d.line((6,y,26,y),fill='#8a633a')
for x in (8,13,19,24):
    d.line((x,18,x,25),fill='#e1b66f')
d.rectangle((2,15,29,16),fill='#efd097');basket.save(P/'basket.png')
