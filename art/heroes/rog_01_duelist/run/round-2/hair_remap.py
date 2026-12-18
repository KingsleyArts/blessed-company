import sys, colorsys, bisect
from PIL import Image, ImageDraw
R = sys.argv[1]
POLY = {
 'idle_left':  [(43,0),(84,0),(84,29),(70,30),(60,30),(48,28),(43,25)],
 'idle_right': [(23,0),(60,0),(60,24),(46,24),(45,26),(40,26),(34,24),(23,24)],
 'ko_left':    [(0,0),(29,0),(29,20),(26,25),(23,27),(12,27),(0,25)],
 'ko_right':   [(41,0),(74,0),(74,21),(68,27),(60,28),(54,26),(46,22),(41,18)],
}
def lum(c): return .299*c[0]+.587*c[1]+.114*c[2]
def is_hair(c):
    h,s,v = colorsys.rgb_to_hsv(c[0]/255,c[1]/255,c[2]/255); h*=360
    if s < 0.20 and v > 0.30: return True
    if v <= 0.30: return 200 <= h or h < 10          # dark hair outline
    if 200 <= h < 350 and s < 0.55: return True      # lilac / blue-grey shades
    if (h >= 350 or h < 25) and s < 0.34: return True  # pink shades (skin is more saturated)
    return False
def load(n):
    im = Image.open(f'{R}/{n}_before.png').convert('RGBA')
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).polygon(POLY[n], fill=255, outline=255)
    px = [(x,y) for y in range(im.height) for x in range(im.width)
          if m.getpixel((x,y)) and im.getpixel((x,y))[3]==255 and is_hair(im.getpixel((x,y)))]
    return im, px
ref, rpx = load('idle_left')
pal = sorted((ref.getpixel(p)[:3] for p in rpx), key=lum)
for n in POLY:
    im, px = load(n); before = im.copy()
    if n != 'idle_left':
        L = sorted(lum(before.getpixel(p)) for p in px)
        for p in px:
            l = lum(before.getpixel(p))
            q = (bisect.bisect_left(L,l)+bisect.bisect_right(L,l))/2/len(L)
            im.putpixel(p, pal[min(int(q*len(pal)), len(pal)-1)] + (255,))
    im.save(f'{R}/{n}.png')
    changed = [(x,y) for y in range(im.height) for x in range(im.width) if im.getpixel((x,y))!=before.getpixel((x,y))]
    mean = [round(sum(im.getpixel(p)[i] for p in px)/len(px)) for i in range(3)]
    partial = sum(1 for a in im.getchannel('A').getdata() if 0<a<255)
    print(n, im.size, 'hair px', len(px), 'changed', len(changed), 'outside mask', len(set(changed)-set(px)), 'partial', partial, 'mean hair', mean)
    mk = before.copy()
    for p in px: mk.putpixel(p,(255,0,0,255))
    mk.resize((mk.width*8,mk.height*8),0).save(f'{R}/mask_{n}.png')
# review sheet: all four side by side
ims=[Image.open(f'{R}/{n}.png') for n in POLY]
sheet=Image.new('RGB',(2*1120,2*740),(70,66,60))
for i,q in enumerate(ims):
    b=q.resize((q.width*10,q.height*10),0); sheet.paste(b,((i%2)*1120+(1120-b.width)//2,(i//2)*740+(730-b.height)),b)
sheet.save(f'{R}/review.png')
b=Image.open(f'{R}/idle_right.png'); 
a=b.getchannel('A'); rows=range(b.height-6,b.height)
xs=[x for y in rows for x in range(b.width) if a.getpixel((x,y))]
print('idle_right size',b.size,'feet x range (bottom 6 rows)',min(xs),max(xs))
xs=sorted(set(x for x in range(b.width) if a.getpixel((x,b.height-1))))
print('bottom row columns',xs)
