"""Pixel lettering, nine-slice borders and interface sprites. Requires Pillow.
Run separately from draw.py. Never reads or writes the mushroom sprites.
"""
from pathlib import Path
from math import cos, sin, pi
from PIL import Image, ImageDraw, ImageFilter, ImageChops

OUT = Path(__file__).parent/'ui'
OUT.mkdir(exist_ok=True)
ink, wood, bark = '#291923', '#934624', '#59282a'
white, cream, yellow, gold, rust = '#ffffe2','#ffed9c','#ffd14a','#f09924','#be5122'
teal, pine, grass, lime = '#11373b','#167054','#71bd32','#c9ec51'

def canvas(w=32,h=32):
    return Image.new('RGBA',(w,h))

def outline(img, color=ink, weight=1, offset=0):
    a=img.getchannel('A').filter(ImageFilter.MaxFilter(2*weight+1))
    result=canvas(*img.size)
    result.paste(color,(0,offset,*[img.width,img.height+offset]),a)
    result.alpha_composite(img)
    return result

def save(img, name, edge=True):
    if edge:
        img=outline(outline(img,bark),ink,1,1)
    img.save(OUT/(name+'.png'), optimize=True)

# Letters for the title, baseline at 24. Draw the contours at final texel size.
def title():
    word='Хрибопадение'
    glyphs={}
    def letter(char,w):
        img=canvas(w,31)
        glyphs[char]=img
        return ImageDraw.Draw(img)
    box=lambda xy:d.rectangle(xy,fill='white')
    cut=lambda xy:d.rectangle(xy,fill=0)
    d=letter('Х',22)
    for y in (0,21):
        box((0,y,8,y+3));box((13,y,21,y+3))
    d.polygon([(0,1),(7,1),(21,23),(14,23)],fill='white')
    d.polygon([(14,1),(21,1),(7,23),(0,23)],fill='white')
    d=letter('р',18)
    box((0,7,6,10));box((1,8,6,30));box((0,28,8,30))
    d.rounded_rectangle((4,6,17,24),5,fill='white')
    d.rounded_rectangle((6,10,11,20),2,fill=0);cut((6,7,7,7))
    d=letter('и',18)
    box((0,7,5,23));box((1,23,5,24));box((11,7,16,24));box((16,21,17,24))
    d.polygon([(3,19),(11,10),(13,15),(5,24)],fill='white')
    d=letter('б',18)
    d.rounded_rectangle((0,1,16,20),6,fill='white')
    box((10,1,17,4));box((14,0,17,4));cut((6,5,17,19));cut((5,7,6,10))
    d.rounded_rectangle((0,8,17,24),6,fill='white')
    d.rounded_rectangle((6,12,11,20),2,fill=0)
    d=letter('о',18)
    d.rounded_rectangle((0,6,17,24),6,fill='white')
    d.rounded_rectangle((6,10,11,20),2,fill=0)
    d=letter('п',18)
    box((0,7,16,10));box((1,9,6,24));box((11,9,16,24));box((16,22,17,24))
    d=letter('а',18)
    d.rounded_rectangle((1,6,16,17),5,fill='white')
    cut((0,10,10,16));box((11,10,16,24));box((14,21,17,24))
    d.rounded_rectangle((0,13,15,24),5,fill='white')
    box((10,14,14,22));d.rounded_rectangle((5,16,10,20),1,fill=0)
    d=letter('д',22)
    box((4,7,18,10));box((13,10,18,21));box((0,21,21,24));box((0,24,4,28));box((17,24,21,28))
    d.polygon([(5,9),(10,9),(10,14),(8,21),(2,21),(5,14)],fill='white')
    d=letter('е',18)
    d.rounded_rectangle((0,6,17,24),6,fill='white')
    d.rounded_rectangle((5,10,12,13),1,fill=0)
    cut((6,17,17,19));cut((7,20,13,20))
    d=letter('н',18)
    box((0,7,5,23));box((1,23,5,24));box((11,7,16,24));box((16,21,17,24))
    box((5,14,11,17))
    gap=2
    img=canvas(sum(glyphs[c].width for c in word)+gap*(len(word)-1)+12,52)
    x=6
    for index,char in enumerate(word):
        g=glyphs[char]
        dy=round(7*((2*index/(len(word)-1))-1)**2)
        for i in range(g.width):
            for j in range(g.height):
                if g.getpixel((i,j))[3]:
                    color='#fff5bc' if j<14 else '#ffe591' if j<18 else '#ffd467' if j<22 else '#ffbd4d'
                    if j==g.height-1 or not g.getpixel((i,j+1))[3]: color='#e68835'
                    if not j or not g.getpixel((i,j-1))[3]: color=white
                    img.putpixel((x+i,j+4+dy),Image.new('RGBA',(1,1),color).getpixel((0,0)))
        x+=g.width+gap
    img=outline(img,'#80351c',1)
    img=outline(img,'#5e251f',1,2)
    img=outline(img,'#361c1c',1,1)
    img=outline(img,'#271926',1)
    img=outline(img,'#182021',0,2)
    save(img.crop(img.getbbox()),'logo',False)
title()

def panel(name,palette,grain=False):
    # 9-slice: keep the outside eight pixels on each edge.
    img=canvas(48,32); d=ImageDraw.Draw(img)
    outline_col,deep,low,base,high,shine=palette
    def block(x,top,end,r,c):
        d.rounded_rectangle((x,top,47-x,end),r,fill=c)
    block(0,0,31,6,outline_col);block(1,1,30,5,deep);block(2,1,28,4,low)
    block(2,1,26,4,high);block(3,2,25,3,base)
    d.line((6,1,41,1),fill=shine);d.line((5,2,42,2),fill=high)
    d.line((4,4,4,10),fill=high);d.line((3,6,3,20),fill=high)
    d.line((5,25,42,25),fill=low);d.line((44,12,44,22),fill=low)
    d.line((6,27,41,27),fill=deep);d.rectangle((5,3,7,3),fill=shine)
    d.point((5,4),fill=shine);d.point((42,3),fill=shine)
    if grain:
        for x,y,l in [(4,12,5),(3,18,6),(38,20,4),(37,10,7),(6,22,6),(41,6,3)]:
            d.line((x,y,x+l,y),fill=low)
            d.line((x+1,y+1,x+l-2,y+1),fill=high)
    save(img,name,False)

panel('wood',[ink,'#532623','#873b23','#ae552d','#df8037','#ffc86a'],True)
panel('green',['#2e1720','#285122','#448526','#73c838','#abee43','#f4ff9d'])
panel('honey',[ink,'#993f1f','#e77b24','#ffbd39','#ffdb55','#fff4ab'])
panel('paper',[ink,'#743626','#b66b36','#ffe5af','#ffcf75','#fff6cc'])
panel('deep',[ink,'#10252d','#154441','#1f594b','#348069','#69b179'])

def star(d,cx,cy,size):
    def points(r):
        return [(round(cx+sin(i*pi/5)*r*(.55 if i%2 else 1)),round(cy-cos(i*pi/5)*r*(.55 if i%2 else 1))) for i in range(10)]
    d.polygon(points(size),fill=rust)
    d.polygon(points(size-1),fill=yellow)
    v=points(size-1)
    for i in [0,2,4,6,8]:
        d.polygon([(cx,cy),v[i],v[i+1]],fill=gold)
    d.line((v[9],v[0],v[1]),fill=white)
    d.line([v[8],v[9]],fill=cream)
    d.point((cx-1,cy-1),fill=white)

im=canvas();star(ImageDraw.Draw(im),15,16,14);save(im,'star')

im=canvas();d=ImageDraw.Draw(im)
for left in [3,18]:
    d.rounded_rectangle((left,7,left+10,17),3,outline=rust,width=3)
    d.rounded_rectangle((left,6,left+10,16),3,outline=yellow,width=2)
    d.line((left+2,6,left+8,6),fill=white)
d.rectangle((13,13,18,24),fill=gold);d.rectangle((14,18,15,23),fill=cream)
d.rounded_rectangle((8,4,23,20),6,fill=rust)
d.rounded_rectangle((8,3,23,18),6,fill=gold)
d.rectangle((8,4,23,11),fill=gold)
d.rectangle((10,4,19,15),fill=yellow);d.rectangle((11,7,12,12),fill=cream)
d.rectangle((7,3,24,5),fill=yellow);d.line((7,3,24,3),fill=white)
d.line((8,6,23,6),fill=rust);d.rectangle((11,23,20,24),fill=yellow)
d.rectangle((9,25,22,28),fill=wood);d.rectangle((10,25,21,25),fill=gold);d.rectangle((13,26,18,27),fill=cream)
d.rectangle((10,8,11,10),fill=white)
save(im,'cup')

im=canvas();d=ImageDraw.Draw(im)
for x,s in [(7,-1),(18,1)]:
    pts=[(x,12),(x+7,14),(x+7+s*3,28),(x+3+s*3,25),(x+s*3,28)]
    d.polygon(pts,fill='#bd2432');d.line((x+2,15,x+2+s*3,25),fill='#ff5750',width=2)
d.ellipse((5,2,26,23),fill=rust);d.ellipse((5,2,26,21),fill=yellow)
d.arc((6,3,25,20),180,325,fill=white)
d.ellipse((8,5,23,19),fill=wood);d.ellipse((8,6,23,19),fill='#bb5127')
star(d,15,12,7)
save(im,'medal')

im=canvas();d=ImageDraw.Draw(im)
d.polygon([(3,7),(11,4),(20,7),(28,4),(28,24),(20,27),(11,24),(3,27)],fill='#d88c41')
d.polygon([(3,7),(11,4),(20,7),(28,4),(28,22),(20,25),(11,22),(3,25)],fill=cream)
d.polygon([(11,4),(20,7),(20,25),(11,22)],fill='#f2bb5a')
d.line([(3,7),(11,4),(20,7),(28,4)],fill=white)
d.polygon([(4,15),(8,8),(13,9),(10,13)],fill=grass)
d.polygon([(21,20),(27,16),(27,21),(21,23)],fill=grass)
d.line([(4,17),(9,16),(15,18),(21,16),(27,13)],fill='#56bad0',width=2)
for pt in [(6,21),(9,19),(13,19),(15,16),(14,13),(17,11),(20,11)]:
    d.rectangle((*pt,pt[0]+1,pt[1]+1),fill=wood)
d.line((20,9,24,13),fill='#ce2e26',width=2);d.line((20,13,24,9),fill='#ce2e26',width=2)
save(im,'map')

im=canvas();d=ImageDraw.Draw(im)
d.rectangle((5,8,26,27),fill=wood);d.rectangle((7,11,24,21),fill=bark)
d.rectangle((7,24,24,26),fill='#d68437');d.line((9,25,18,25),fill='#ea9c42')
for i,c in enumerate(['#e43a2a','#ffcd29',grass]):
    x=8+5*i;d.ellipse((x,17,x+5,22),fill=c);d.point((x+1,18),fill=white)
d.rectangle((4,21,27,23),fill=gold);d.line((4,21,27,21),fill=cream)
d.rectangle((7,4,24,5),fill=rust)
for i in range(5):
    x0,x1=6+4*i,3+5*i
    d.polygon([(x0,5),(x0+3,5),(x1+4,12),(x1,12)],fill=('#f65137' if i%2==0 else '#fff8d9'))
    d.rounded_rectangle((x1,10,x1+4,14),radius=1,fill=('#cb2e26' if i%2==0 else '#ffc773'))
    d.line((x1,10,x1+4,10),fill=('#ff8450' if i%2==0 else white))
d.line((6,4,25,4),fill=yellow)
save(im,'store')

im=canvas();d=ImageDraw.Draw(im)
d.ellipse((6,9,25,27),fill=wood);d.rectangle((14,26,17,28),fill=wood)
d.ellipse((7,9,23,25),fill='#dd7b2a');d.ellipse((8,9,19,24),fill='#f7af37')
d.rectangle((9,16,11,20),fill=cream)
d.line((14,9,17,3,20,3),fill=wood,width=3)
d.rounded_rectangle((4,8,27,15),4,fill=bark)
d.rounded_rectangle((4,7,27,13),3,fill='#a35734')
for x in range(7,25,5):
    d.rectangle((x,8,x+2,9),fill='#e69e53')
    d.rectangle((x+2,11,x+4,12),fill=wood)
save(im,'nut')

# Sprig with a sunlit edge and a dark midrib.
def leaf(d,x,y,vx,vy):
    def pt(a,b=0):return (round(x+vx*a-vy*b),round(y+vy*a+vx*b))
    left = [pt(0),pt(.2,-.2),pt(.56,-.24),pt(.8,-.16),pt(1)]
    right=[pt(.8,.06),pt(.48,.22),pt(.21,.16)]
    d.polygon(left+right,fill=pine)
    d.polygon(left+[pt(.6),pt(.3,.02)],fill=grass)
    d.line(left[1:4],fill=lime)
    d.line([pt(0),pt(.48,-.04),pt(.74,-.05)],fill='#275731')

im=canvas();d=ImageDraw.Draw(im)
leaf(d,6,25,3,-16);leaf(d,6,25,20,-22);leaf(d,7,25,21,-5)
d.rectangle((4,24,9,26),fill=grass)
save(im,'sprig')

im=canvas();d=ImageDraw.Draw(im)
leaf(d,11,16,16,-13)
for dx,dy in [(3,12),(6,16),(3,20)]:
    d.rectangle((dx,dy,dx+11,dy+1),fill=white)
d.arc((12,15,23,25),-80,170,fill=cream,width=2)
d.arc((14,18,19,23),180,315,fill=white,width=2)
save(im,'wind')

# Smaller two-tone button symbols.
for name in ('play','pause','right','drop','cross','swap','sound','mute','lock','help','check'):
    im=canvas(20,20);d=ImageDraw.Draw(im)
    if name=='play':
        d.polygon([(5,3),(7,3),(16,9),(16,11),(7,17),(5,17)],fill=white)
    if name=='pause':
        for x in (4,12):d.rectangle((x,3,x+3,16),fill=white)
    if name in ('right','drop'):
        d.polygon([(2,8),(10,8),(10,3),(17,10),(10,17),(10,12),(2,12)],fill=white)
        if name=='drop':im=im.transpose(Image.Transpose.ROTATE_270)
    if name=='cross':
        for i in range(4,16):
            for j in [i,19-i]:d.rectangle((i-1,j-1,i+1,j+1),fill=white)
    if name=='swap':
        for flip in [False,True]:
            pts=[(4,5),(12,5),(12,2),(17,6),(12,10),(12,7),(4,7)]
            d.polygon([(19-x,19-y) for x,y in pts] if flip else pts,fill=white)
    if name in ('sound','mute'):
        d.polygon([(2,7),(5,7),(9,3),(10,3),(10,16),(9,16),(5,12),(2,12)],fill=white)
        if name=='sound':
            for radius in (5,8):
                d.arc((8-radius,10-radius,8+radius,10+radius),-49,48,fill=white,width=2)
        else:
            for a,b in [(7,12),(12,7)]:d.line((12,a,17,b),fill=white,width=2)
    if name=='lock':
        d.rounded_rectangle((5,3,14,13),4,outline=cream,width=2)
        d.rectangle((3,8,16,16),fill=yellow);d.rectangle((9,11,10,14),fill=wood)
    if name=='help':
        d.line([(4,7),(4,5),(6,3),(12,3),(15,6),(15,8),(10,11),(10,12)],fill=white,width=3)
        d.rectangle((9,14,11,16),fill=white)
    if name=='check':
        d.line([(3,10),(8,15),(17,4)],fill=white,width=3)
    save(outline(im,'#5b2b22',0,1),name,False)

# The levels sit on little stumps. A continuous contour leaves room for
# a live level number, and separate crowns for the three completion ratings.
for name,border,center,glow in [
        ('stump', '#9e5830','#c07941','#ecac57'),
        ('gold', '#ea8d24','#ffca3d','#fff28b'),
        ('moss', '#419326','#6bc632','#d7fa70')]:
    im=canvas(34,34)
    d=ImageDraw.Draw(im)
    d.rounded_rectangle((3,7,30,29),9,fill='#66311f')
    d.rounded_rectangle((3,7,30,27),7,fill=wood)
    for x in [5,8,13,19,25,28]:
        y=24 if x<8 or x>25 else 27
        d.line((x,13,x,y),fill='#d37232')
        d.line((x+1,13,x+1,y+1),fill=bark)
    d.ellipse((3,2,30,26),fill=bark)
    d.ellipse((3,2,30,24),fill=border)
    d.ellipse((4,2,29,23),fill=glow)
    d.ellipse((5,4,28,23),fill=border)
    d.ellipse((6,4,27,22),fill=center)
    d.line((10,6,14,6),fill=glow)
    d.point((9,7),fill=glow)
    d.point((23,19),fill=glow)
    save(im,name)

# A bespoke start button uses one continuous pixel grid at small and large sizes.
im=canvas(102,31);d=ImageDraw.Draw(im)
for inset,top,bottom,r,c in [
        (0,0,30,7,ink),(1,1,29,6,'#214526'),(2,2,28,5,'#397324'),
        (2,1,26,5,'#57a724'),(2,1,24,5,'#a8ec42'),(3,2,23,4,'#73c832'),
        (4,3,10,3,'#86d934'),(4,11,21,2,'#73c832')]:
    d.rounded_rectangle((inset,top,101-inset,bottom),r,fill=c)
d.line((6,1,95,1),fill='#ebff93')
d.line((8,3,18,3),fill='#bcf957')
d.line((83,22,95,22),fill='#a8ed3f')
d.line((6,24,95,24),fill='#3f9822')
d.line((6,27,95,27),fill='#346624')
d.rectangle((5,4,7,5),fill='#f4ffd2')
d.line((4,6,4,8),fill='#c6f775')
d.point((96,4),fill=white)
save(im,'startbutton',False)
