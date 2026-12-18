import colorsys, bisect
from PIL import Image
def lum(c): return .299*c[0]+.587*c[1]+.114*c[2]
def hsv(c):
    h,s,v = colorsys.rgb_to_hsv(c[0]/255,c[1]/255,c[2]/255); return h*360,s,v
def gold(c):
    h,s,v=hsv(c); return 18<=h<=55 and s>0.45 and v>0.40
def teal(c):
    h,s,v=hsv(c); return 150<=h<=215 and s>0.3
def navy(c):
    h,s,v=hsv(c); return 215<h<265 and s>0.35
def pick(im, boxes, ok):
    return [(x,y) for x0,y0,x1,y1 in boxes for y in range(y0,y1+1) for x in range(x0,x1+1)
            if im.getpixel((x,y))[3]==255 and ok(im.getpixel((x,y)))]
blade_ok=lambda c: not gold(c) and not teal(c)
ref=Image.open('idle_left.png').convert('RGBA'); src=Image.open('idle_right_hair_only_before.png').convert('RGBA'); out=src.copy()
groups={
 'blade': ([(0,30,33,34),(94,44,105,50)], blade_ok, [(74,27,102,33),(0,44,11,50)], blade_ok),
 'glove': ([(38,30,45,37),(85,42,91,47)], lambda c: not (gold(c) or teal(c) or navy(c)),
           [(65,28,70,34),(13,41,20,47)], lambda c: (hsv(c)[0]>=265 or hsv(c)[0]<=16) and not gold(c)),
}
allpx=[]
for name,(rb,rok,tb,tok) in groups.items():
    pal=sorted((ref.getpixel(p)[:3] for p in pick(ref,rb,rok)),key=lum)
    px=pick(src,tb,tok); L=sorted(lum(src.getpixel(p)) for p in px)
    for p in px:
        l=lum(src.getpixel(p)); q=(bisect.bisect_left(L,l)+bisect.bisect_right(L,l))/2/len(L)
        out.putpixel(p, pal[min(int(q*len(pal)),len(pal)-1)]+(255,))
    allpx+=px
    print(name,'palette',len(pal),'recoloured',len(px))
out.save('idle_right.png')
diff=[(x,y) for y in range(out.height) for x in range(out.width) if out.getpixel((x,y))!=src.getpixel((x,y))]
print('size',out.size,'changed',len(diff),'outside mask',len(set(diff)-set(allpx)),
 'alpha same',list(out.getchannel('A').getdata())==list(src.getchannel('A').getdata()),
 'partial',sum(1 for a in out.getchannel('A').getdata() if 0<a<255))
def z(im): 
    bg=Image.new('RGBA',(im.width*12,im.height*12),(70,66,60,255)); bg.alpha_composite(im.resize(bg.size,0)); return bg
z(out).save('zoom12_idle_right.png')
m=src.copy()
for p in allpx: m.putpixel(p,(255,0,0,255))
z(m).save('mask_gear_idle_right.png')
