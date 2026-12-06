from PIL import Image, ImageFilter

def key_magenta(im):
    """Remove the pure magenta (#FF00FF) background and the magenta tint on edge pixels. Returns RGBA."""
    im = im.convert('RGBA'); W, H = im.size; px = im.load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if r > 180 and b > 180 and g < 90: px[x, y] = (0, 0, 0, 0)
    near = im.getchannel('A').filter(ImageFilter.MinFilter(7)).load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if a and near[x, y] == 0 and min(r, b) - g > 25: px[x, y] = (min(r, g + 12), g, min(b, g + 12), a)
    return im

def hard_alpha(im):
    """Every pixel fully opaque or fully transparent."""
    im = im.copy(); p = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = p[x, y]; p[x, y] = (r, g, b, 255) if a >= 128 else (0, 0, 0, 0)
    return im

def shrink(im, size):
    return im.convert('RGBa').resize(size, Image.BOX).convert('RGBA')
