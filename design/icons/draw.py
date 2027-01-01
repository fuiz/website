"""Draws the site's icons, one short recipe each, beside this file.

Build the drawing kit once, with Clipper2 installed, then run it:
    g++ -O2 -shared -fPIC design/icons/geom.cpp -o design/icons/libgeom.so -lClipper2
    python3 design/icons/draw.py
"""
import math, os, re
from kit import *

def own(name):
    """One of the answer symbols or slide drawings, to use as it is."""
    d = re.search(r' d="([^"]+)"', open(HERE + f'/../{name}.svg').read())[1]
    shape = Shape([])
    for part_ in re.split(r'[zZ]', d):
        if part_.strip(): shape = shape ^ draw(part_ + 'z')
    return shape

R = 1.6
block = lambda a, b, c, d, r=R: rect(a, b, c, d, r)
foot = lambda x0, x1, y1=22, h=2.6: rect(x0, y1 - h, x1, y1, .8)
play = lambda cx, cy, s: poly((cx - s * .8, cy - s), (cx + s, cy), (cx - s * .8, cy + s), r=s * .2)
def arrow(x0, y0, x1, y1, w=BAR, hl=7.4, hw=12.6, r=1.0):
    n = math.hypot(x1 - x0, y1 - y0); ux, uy = (x1 - x0) / n, (y1 - y0) / n
    bx, by = x1 - ux * hl, y1 - uy * hl
    head = poly((x1, y1), (bx - uy * hw / 2, by + ux * hw / 2), (bx + uy * hw / 2, by - ux * hw / 2), r=r)
    return (head + line((x0, y0), (bx + ux, by + uy), w=w)).soft(0, .5)
tick = lambda cx=12, cy=12, k=1, w=2.1: line((cx - 4.6 * k, cy + .2 * k), (cx - 1.4 * k, cy + 3.4 * k), (cx + 4.8 * k, cy - 3.6 * k), w=w)
def plus(cx, cy, l, w): return line((cx - l, cy), (cx + l, cy), w=w) + line((cx, cy - l), (cx, cy + l), w=w)
def cross(cx, cy, l, w): return plus(cx, cy, l, w).turn(45, cx, cy)
def bang(cx, y0, y1, w=2.2): return line((cx, y0), (cx, y1 - w * 1.75), w=w) + disc(cx, y1 - w * .58, w * .62)
def ask(cx, cy, k=1, w=2.1):
    q = arc(cx, cy - 2.4 * k, 2.75 * k, 185, 400, w=w)
    a = math.radians(400); x, y = cx + 2.75 * k * math.cos(a), cy - 2.4 * k + 2.75 * k * math.sin(a)
    hook = line(*[(cx + 2.75 * k * math.cos(math.radians(t)), cy - 2.4 * k + 2.75 * k * math.sin(math.radians(t))) for t in range(185, 401, 5)], (cx, cy + 1.6 * k), (cx, cy + 2.6 * k), w=w, sharp=False)
    return hook.soft(0, .3) + disc(cx, cy + 5.6 * k, w * .62)
def behind(front, dx, dy): return part(front.move(dx, dy), front)
SLASH = line((3.2, 3.2), (20.8, 20.8), w=2.6)
def off(s, sl=SLASH): return (s - sl.grow(GAP)).soft(.45, 0) + sl
def person(cx, top, k, base, w=1.0):
    r = 4.4 * k; hy = top + r
    ry = base - (top + 2 * r + GAP)
    return disc(cx, hy, r) + (oval(cx, base, 8.6 * k * w, ry) & rect(-9, 0, 40, base)).soft(1.0 * min(1, k + .2), 0)
def heart(cx, cy, w):
    h = own('symbols/shapes-heart'); x0, y0, x1, y1 = h.box(); k = w / (x1 - x0)
    return h.move(cx - (x0 + x1) / 2, cy - (y0 + y1) / 2).scale(k, cx, cy)
def star(cx, cy, r, soft=.5): 
    p = []
    for i in range(10):
        q = r if i % 2 == 0 else r * .5; a = math.radians(-90 + 36 * i); p.append((cx + q * math.cos(a), cy + q * math.sin(a)))
    return poly(*p, r=soft)
CLOUD = (disc(7.4, 14.4, 5.4) + disc(12.6, 10.4, 6.4) + disc(17.6, 14.8, 5) + rect(7.4, 13, 17.6, 19.8)).soft(0, .8)
SHEET = poly((4, 2), (13.6, 2), (20, 8.4), (20, 22), (4, 22), r=R)
fold = line((13.2, 1), (13.2, 8.8), (21, 8.8), w=GAP, end='flat')
CH = lambda: line((8.9, 5.4), (15.5, 12), (8.9, 18.6), w=2.9)
AR = lambda: arrow(2.5, 12, 21.5, 12, hl=8.6, hw=15)
def undo():
    a = line((8, 8.6), (14.6, 8.6), *arcpts(14.6, 14.1, 5.5, -90, 90)[1:], (9, 19.6), w=BAR, sharp=False)
    return (a + poly((2, 8.6), (9.6, 2.4), (9.6, 14.8), r=1)).soft(0, .5)
def refresh():
    a = arc(12, 12.6, 7.9, 30, 312, w=BAR)
    return (a + poly((21, 2), (21, 11.4), (11.6, 11.4 - .0), r=.9).turn(0).move(0, -.4)).soft(0, .4)
def repeat():
    a = line((3.6, 11), (3.6, 9), *arcpts(6.6, 9, 3, 180, 270)[1:], (15.5, 6), w=2.8, sharp=False)
    h = a + poly((22, 6), (15, 1), (15, 11), r=.9)
    return h + h.turn(180)
def shuffle():
    up = line((2.5, 17.5), (6.2, 17.5), (14.2, 6.5), (16.5, 6.5), w=2.8) + poly((22, 6.5), (15.6, 1.9), (15.6, 11.1), r=.9)
    dn = line((2.5, 6.5), (6.2, 6.5), (14.2, 17.5), (16.5, 17.5), w=2.8) + poly((22, 17.5), (15.6, 12.9), (15.6, 22.1), r=.9)
    return up + (dn - line((6.2, 17.5), (14.2, 6.5), w=2.8 + 2 * GAP, end='flat')).soft(.4, 0)
def bin_():
    lid = (rect(3, 4.4, 21, 7.2, .8) + rect(8.6, 2, 15.4, 5, .9)).soft(.8, .5)
    body = poly((4.6, 8.7), (19.4, 8.7), (18.3, 22), (5.7, 22), r=R)
    return lid + body - line((9.8, 11.8), (9.8, 18.8), w=GAP) - line((14.2, 11.8), (14.2, 18.8), w=GAP)
def gear():
    t = Shape([])
    for i in range(8): t = t + poly((9.4, 0), (14.6, 0), (13.6, 6), (10.4, 6), r=0).move(0, 1.6).turn(45 * i)
    t = (t & disc(12, 12, 10.3)) + disc(12, 12, 7.6)
    return t.soft(.8, .5) - disc(12, 12, 3.3)
def bookmark(): return poly((5, 2), (19, 2), (19, 22), (12, 16.6), (5, 22), r=1.2)
def folder():
    front = poly((5.6, 10), (23, 10), (20, 20.5), (2.2, 20.5), r=1.2)
    back = poly((1.6, 3.5), (8.6, 3.5), (10.8, 6), (20, 6), (20, 20), (1.6, 20), r=1.2)
    return front + part(back, front, 1.4).soft(.45, 0)
def lockbody(): return block(3.5, 10.6, 20.5, 22) - (disc(12, 15.2, 1.7) + line((12, 15.2), (12, 18.9), w=1.7))
def shackle(cut=11.5): return line((7.7, 11.5), (7.7, 6.9), *arcpts(12, 6.9, 4.3, 180, 360)[1:], (16.3, cut), w=2.7, end='flat', sharp=False)
def eye():
    lens = draw('M.8 12C3.6 7.2 7.6 4.6 12 4.6S20.4 7.2 23.2 12C20.4 16.8 16.4 19.4 12 19.4S3.6 16.8 .8 12Z').soft(1, 0)
    return lens - (disc(12, 12, 4.7) - disc(12, 12, 2.9))
def speaker(): return poly((1.6, 8), (6, 8), (12.4, 2.6), (12.4, 21.4), (6, 16), (1.6, 16), r=1.1)
def sun():
    s = disc(12, 12, 5)
    for i in range(8): s = s + line((12, 2), (12, 5), w=2.4).move(0, -.2).turn(45 * i)
    return s
def watch():
    return disc(12, 13.4, 8.6) + rect(8.4, .8, 15.6, 3.3, .8) + line((18.7, 5.2), (20.3, 6.8), w=2.4)
hand = lambda: line((12, 8.2), (12, 13.6), (15.4, 15.5), w=1.9)
def glass(top, bottom):
    out = draw('M5 2H19V5.6C19 8.6 15.4 10.6 14.2 12C15.4 13.4 19 15.4 19 18.4V22H5V18.4C5 15.4 8.6 13.4 9.8 12C8.6 10.6 5 8.6 5 5.6Z').soft(0, .5)
    caps = rect(3, 1.6, 21, 4, .8) + rect(3, 20, 21, 22.4, .8)
    inn = out.grow(-1.9); s = out
    if not top: s = s - (inn & rect(0, 4, 24, 10.9))
    if not bottom: s = s - (inn & rect(0, 13.1, 24, 20))
    return s + caps
def bubble(x0, y0, x1, y1, t=4.2, r=R, side=1):
    tail = poly((x0 + 4, y1 - 2), (x0 + 10.5, y1 - 2), (x0 + 5, y1 + t), (x0 + 4, y1 + t), r=0)
    b = (block(x0, y0, x1, y1, r) + tail).soft(.8, .4)
    return b if side == 1 else b.flip((x0 + x1) / 2)
def forum():
    f = bubble(7.6, 8.6, 22, 18.6, 3.6, side=-1); b = bubble(2, 2, 17, 12.6, 3.8)
    return f + part(b, f).soft(.5, 0)
def medal():
    d = disc(12, 8.8, 6.8)
    tails = poly((7.4, 11), (16.6, 11), (18.6, 22.6), (12, 18.4), (5.4, 22.6), r=.9)
    return d - star(12, 8.9, 3.9, .3) + part(tails, d).soft(.4, 0)
def flame():
    f = draw('M12.6 1.4C13.4 5.4 19.6 8.6 19.6 14.6C19.6 19 16.2 22.4 12 22.4S4.4 19 4.4 14.6C4.4 11.8 5.8 9.6 7.4 8C7.8 9.6 8.4 10.6 9.6 11.2C9.2 7.4 10.2 3.8 12.6 1.4Z').soft(.7, .4)
    c = draw('M12.2 12.6C12.6 14.4 15 15.4 15 17.6C15 19.2 13.7 20.4 12 20.4S9 19.2 9 17.6C9 15.6 11.6 14.8 12.2 12.6Z').soft(.4, 0)
    return f - c
def pin(): 
    d = draw('M12 1.6C16.6 1.6 20 5 20 9.3C20 11 19.3 12.7 18.5 14.2L13.6 21.8C12.9 22.9 11.1 22.9 10.4 21.8L5.5 14.2C4.7 12.7 4 11 4 9.3C4 5 7.4 1.6 12 1.6Z')
    return d - disc(12, 9.5, 2.9)
def vote():
    slip = block(6, 1.4, 18, 14) - tick(12, 6.1, .8, 1.8)
    box = block(2, 12.6, 22, 22)
    return part(slip, box).soft(.4, 0) + box - line((8, 17.2), (16, 17.2), w=GAP)
def picture(x0=2, y0=3.4, x1=22, y1=20.6):
    return block(x0, y0, x1, y1)
ridge = lambda: line((0, 18.6), (7.6, 11.4), (12, 15.6), (15.6, 12.6), (24, 19.6), w=GAP, end='flat')
def addpic():
    p = plus(18.8, 5.6, 4.2, 2.6)
    return ((block(1.6, 4.6, 20, 21) - line((0, 19.4), (7, 12.4), (11.2, 16.4), (14, 14), (22, 20.6), w=GAP, end='flat')) - rect(12.6, 0, 24, 11.4, 1.6)).soft(.6, 0) + p
SCREEN = lambda: block(2, 3, 22, 17.4) + foot(7, 17, 21.5)
def note():
    return disc(6.4, 18.2, 3.8) + disc(17.4, 16.2, 3.8) + poly((7.6, 5.4), (21.2, 2.4), (21.2, 7.4), (7.6, 10.4), r=.6) + rect(7.6, 6, 10.2, 18.2, .3) + rect(18.6, 4, 21.2, 16.2, .3)
def mail():
    return (block(2, 4, 22, 20) - line((0, 5.2), (12, 13.6), (24, 5.2), w=GAP, end='flat')).soft(.4, 0)
def globe():
    d = disc(12, 12, 10)
    e = oval(12, 12, 5.2, 11) - oval(12, 12, 3.7, 9.6)
    return (d - e - line((0, 8.6), (24, 8.6), w=1.4, end='flat') - line((0, 15.4), (24, 15.4), w=1.4, end='flat')).soft(.3, 0)
def licence(): return disc(12, 12, 10) - arc(12, 12, 4.7, 48, 312, w=2.5)
def privacy():
    s = draw('M12 1.6L21 4.8V11.4C21 16.8 17.4 20.8 12 22.6C6.6 20.8 3 16.8 3 11.4V4.8Z').soft(1.2, 0)
    return s - (disc(12, 10.2, 2.3) + line((12, 10.6), (12, 16), w=1.9))
def bulb(): return own('slides/brainstorm')
def brush():
    h = poly((10.5, -1), (13.5, -1), (14.6, 11.4), (9.4, 11.4), r=.9)
    b = draw('M8.4 12.9H15.6C16.6 16 15.4 18.4 13.6 20.4C12.8 21.4 12.3 22.6 12 24.2C11 22.6 9.4 21 8.4 19.4C7.2 17.4 7.4 15 8.4 12.9Z').soft(.7, 0)
    return (h + b).turn(45, 12, 12)
def sparkle(cx, cy, r): return Shape([[(cx + r * abs(math.cos(t)) ** 3 * (1 if math.cos(t) > 0 else -1), cy + r * abs(math.sin(t)) ** 3 * (1 if math.sin(t) > 0 else -1)) for t in [2 * math.pi * i / 720 for i in range(720)]]]).soft(.5, 0)
def books():
    s = foot(2, 22)
    a = rect(2.6, 5, 7, 17.9, .9); b = rect(8.5, 2, 12.9, 17.9, .9) - rect(8, 5.8, 14, 7.2)
    c = poly((14.6, 4.6), (18.6, 3.5), (22, 16.8), (18, 17.9), r=.9)
    return s + a + b + c
def case():
    b = block(2, 7, 22, 21); h = line((8.4, 8), (8.4, 3.8), (15.6, 3.8), (15.6, 8), w=2.4)
    b = b - line((0, 13.6), (9.6, 13.6), w=GAP, end='flat') - line((14.4, 13.6), (24, 13.6), w=GAP, end='flat') - (rect(9, 11.6, 15, 16.2, 1) - rect(10.5, 11.6, 13.5, 14.7, .6))
    return (b + h).soft(.3, 0)
def clapper():
    st = rect(2, 3.6, 22, 8, .9)
    for x in (4.6, 11.2, 17.8): st = st - line((x + 2.4, 2), (x - .4, 9.6), w=1.9, end='flat')
    return st.soft(.3, 0).turn(-9, 2, 8) + block(2, 9.5, 22, 21.4)
def temple():
    r = poly((12, 1), (22.4, 7.8), (1.6, 7.8), r=.9)
    c = Shape([])
    for x in (5.4, 12, 18.6): c = c + rect(x - 1.7, 9.3, x + 1.7, 17.9, .6)
    return r + c + foot(2, 22)
def gavel():
    h = rect(6.6, 3.6, 13.4, 11.4, .7) + rect(3.6, 2.4, 5.4, 12.6, .7) + rect(14.6, 2.4, 16.4, 12.6, .7)
    h = rect(4.4, 3.8, 15.6, 11.2, .7) + rect(3, 2.4, 6, 12.6, .8) + rect(14, 2.4, 17, 12.6, .8) + rect(8.6, 10, 11.4, 23, .8)
    return h.turn(-45, 10, 7.5).move(-.4, 1) + foot(2, 13)
def football():
    P = lambda r, a0=-90: [(12 + r * math.cos(math.radians(a0 + 72 * i)), 12 + r * math.sin(math.radians(a0 + 72 * i))) for i in range(5)]
    b = ring(12, 12, 10, 2) + poly(*P(4.5), r=.4)
    for i in range(5):
        a = -90 + 72 * i; e = lambda r, d=0: (12 + r * math.cos(math.radians(a + d)), 12 + r * math.sin(math.radians(a + d)))
        b = b + line(e(3.6), e(8), w=1.6, end='flat') + (poly(e(6.5), e(9, 22), e(12, 26), e(12, -26), e(9, -22)) & disc(12, 12, 9.5))
    return b.soft(.3, .2)
def plane():
    w=poly((22.8,1.2),(1,9),(9.4,14.6),(15,23),r=1.1)
    return (w-line((16.2,7.8),(8,16),w=GAP+.1,end='flat')).soft(.4,.0)
def podium():
    b=(rect(8.4,8.6,15.6,21.6,0)+rect(1.8,12.6,9,21.6,0)+rect(15,15,22.2,21.6,0)).soft(1.1,.35)
    return b+star(12,4.2,4.1,.5)
def diagonal(out=True):
    if out: q=poly((21.6,2.4),(21.6,11),(13,2.4),r=1)+line((18.6,5.4),(13.6,10.4),w=BAR)
    else: q=poly((13.4,10.6),(13.4,2),(22,10.6),r=1)+line((16.4,7.6),(21,3),w=BAR)
    q=q.soft(0,.4); return q+q.turn(180)
def community(hw=11,bw=5.4):
    h=heart(12,6.9,hw); p=disc(4.6,10.4,2.9)+(oval(5.9,22,bw,7.4)&rect(0,0,24,22)).soft(.9,0)
    return h+both(p)
def steps():
    s=Shape([])
    for x in (4.6,12,19.4): s=s+block(x-2.95,13,x+2.95,18.9,1)
    return s+poly((8.2,5.6),(15.8,5.6),(12,11),r=.9)
def mask(x,y,k): return draw(f'M{x} {y}C{x+4*k} {y+1.6*k} {x+9*k} {y+1.6*k} {x+13*k} {y}V{y+7*k}C{x+13*k} {y+11.4*k} {x+10*k} {y+14.6*k} {x+6.5*k} {y+14.6*k}S{x} {y+11.4*k} {x} {y+7*k}Z').soft(1,0)
def gamepad():
    b=draw('M7 5H17C20 5 21.2 7.1 21.8 10.4L22.8 16C23.3 19.2 19.7 20.6 17.8 18.2L15.4 15.6H8.6L6.2 18.2C4.3 20.6 .7 19.2 1.2 16L2.2 10.4C2.8 7.1 4 5 7 5Z').soft(.8,.6)
    return b-plus(7.9,10.3,3,2)-disc(14.8,12.1,1.5)-disc(17.8,8.8,1.5)
def calculator():
    b=block(4,1.6,20,22.4)-rect(6.8,4.6,17.2,9.4,.6)
    for x in(8.2,12,15.8):
        for y in(13.4,18): b=b-rect(x-1.3,y-1.3,x+1.3,y+1.3,.5)
    return b
def open_book():
    p=draw('M11.1 6.2C8.8 4.4 5.6 3.6 1.4 3.6V18.4C5.6 18.4 8.8 19 11.1 20.8Z').soft(.8,0)
    p=p-line((4.4,8.6),(8.3,9.6),w=2)-line((4.4,13),(8.3,14),w=2); return p+p.flip()
def big_keys():
    k=block(1.4,4.2,22.6,19.8)
    for i in range(4):
        for y in(7.2,): k=k-rect(4.3+i*4.27,y,6.9+i*4.27,y+2.4,.5)
    for i in range(4): k=k-rect(4.3+i*4.27,11.1,6.9+i*4.27,13.5,.5) if 0 else k
    return k-rect(4.3,13.9,7,16.6,.5)-rect(8.7,13.9,19.7,16.6,.5)
def recap():
    a=arc(12.4,12.4,8.2,-132,150,w=2.8)
    q=poly((2.6,1.8),(2.6,10.4),(11.2,10.4),r=.9)
    return (a+q).soft(0,.4)+line((12.4,8),(12.4,12.8),(15.8,14.8),w=2.2)
def pen():
    p=rect(8.4,-1.4,15.6,2,.9)+poly((8.4,3.5),(15.6,3.5),(15.6,17),(12.9,22.4),(11.1,22.4),(8.4,17),r=.8)
    return p.turn(45)
def torn_picture():
    p=block(2,3.2,22,20.8)-disc(7,8.2,1.9)-line((0,18.6),(5.4,14),(9.4,17.4),(14.4,12.4),(24,20),w=GAP,end='flat')
    z=[(15.4,0),(11.2,9.4),(15.2,12.4),(11,24)]
    L=poly((-2,-2),*z,(-2,26)); return (p&L).move(-.8,0).soft(.4,0)+(p-L).turn(5,16,12).move(.9,.5).soft(.4,0)
def one_two():
    one=line((2.8,4.6),(5.6,2.6),(5.6,10.6),w=2.3,end='soft')
    two=line(*arcpts(4.9,15.6,2.1,195,400),(2.9,20.8),(8.2,20.8),w=2.2,sharp=False)
    return one+two+rect(11,5.1,22.6,8.1,.8)+rect(11,16.1,22.6,19.1,.8)
def cup():
    cup=draw('M6.2 1.8H17.8V8.4C17.8 12.2 15.4 14.6 12 14.6S6.2 12.2 6.2 8.4Z').soft(.8,0)
    ear=arc(6.2,7,3.3,90,270,w=2.2,end='flat')
    return (cup+both(ear)+rect(10.5,13,13.5,18)).soft(0,.4)+foot(6,18)
def question_cards():
    f=block(6.6,1.8,22.2,17.4); return f-ask(14.4,8.9,.93,2)+behind(f,-4.8,4.8).soft(.5,0)
def languages():
    A=line((12.4,22),(17.2,10.8),(22,22),w=2.3,end='flat').soft(.4,.2)+line((14,18.6),(20.4,18.6),w=2)
    wen=line((1.4,4.8),(14,4.8),w=2.2)+line((7.7,1.6),(7.7,4.8),w=2.2)+line((11,4.8),(9.6,9),(6.4,12.4),(2,14.8),w=2.2)+line((4.4,5),(5.8,8.8),(8.6,12),(11.4,13.8),w=2.2)
    return A+part(wen,A,1).soft(.3,0)
def free_shape():
    q=[(3,8),(13.4,1.8),(22.6,9.4),(18,21.8),(4.6,21)]
    return poly(*q,r=1.5)-poly(*q).grow(-3,True).soft(.5,0)
def loop(cx, cy, across, tall, w):
    pts = []
    for i in range(361):
        t = math.radians(i); k = 1 / (1 + math.sin(t) ** 2); pts.append((cx + across * math.cos(t) * k, cy + tall * math.sin(t) * math.cos(t) * k))
    q = Shape([])
    for i in range(0, 360, 4): q = q + line(pts[i], pts[min(i + 5, 360)], w=w, end='round')
    return q
def endless_watch(): return disc(12, 13, 9.8) + rect(8.2, -.2, 15.8, 2.1, .8) - loop(12, 13, 6.9, 10.6, 2.1)
def trading_tiles():
    turn = line((13.2, 4.4), (15.6, 4.4), *arcpts(15.6, 7.4, 3, -90, 0)[1:], (18.6, 8), w=2.7, sharp=False) + poly((18.6, 12.3), (14, 7), (23.2, 7), r=.8)
    half = block(1.6, 1.6, 10.6, 10.6, 1.5) + turn.soft(0, .4)
    return half + half.turn(180)
def die():
    d = block(3, 3, 21, 21, 2.4)
    for x, y in ((7.5, 7.5), (16.5, 7.5), (12, 12), (7.5, 16.5), (16.5, 16.5)): d = d - disc(x, y, 1.75)
    return d.turn(12)
def drawing_pencil():
    p = (rect(8.7, -3.6, 15.3, -.2, .8) + poly((8.7, 1.2), (15.3, 1.2), (15.3, 12.6), (13, 17.4), (11, 17.4), (8.7, 12.6), r=.7)).turn(45, 12, 8).move(3.4, .4)
    wave = line(*[(2.4 + 18.6 * i / 120, 20 - 1.9 * math.sin(3 * math.pi * i / 120)) for i in range(121)], w=2.8, sharp=False)
    return (part(p, wave, 1.3).soft(.4, 0) + wave).scale(.93)
def mug():
    cup = block(3.8, 8.1, 17.8, 21.8, 5) + block(3.8, 8.1, 17.8, 14, 1)
    handle = arc(18.3, 13.1, 2.6, -90, 90, w=2.2, end='flat') + rect(17, 9.4, 18.4, 11.6, 0) + rect(17, 14.6, 18.4, 16.8, 0)
    steam = line((8.2, 2.9), (8.2, 5.6), w=2.2, end='round')
    return cup - heart(10.8, 15.05, 9) + handle + steam + steam.move(5.2)

def crossed_out(s):
    """The bar of an off state, cut out on its lower left only: cut on both sides, too little of the shape is left."""
    bar = line((2.6, 2.6), (21.4, 21.4), w=2.4)
    return (s - (bar + bar.move(-1.15, 1.15))).soft(.45, 0) + bar
def earth():
    land = draw('M4.6 8.4C6.6 5.2 10 4 11.6 5.4C13 6.8 11.4 8.2 12 9.8C12.6 11.6 10.6 12.4 9.4 13.4C8.4 14.4 9.4 16.6 8 17.4C5.4 16 3.4 11.6 4.6 8.4Z') + draw('M15.6 12C17.4 11 20 11.4 19.8 13.4C19.6 15.8 17.4 18.6 15.4 18.8C13.8 18.8 14.4 17 14.2 15.4C14 13.8 14.4 12.6 15.6 12Z')
    return disc(12, 12, 10) - land.soft(.5, .3)
def not_allowed(): return bubble(1.6, 2.2, 22.4, 18.4, 4) - (ring(12, 10.3, 6.1, 2) + line((8.3, 6.6), (15.7, 14), w=2))
def bullseye():
    c = (10.6, 13.4)
    flight = poly((16.6, 7.4), (16.6, 4.2), (20, .8), (20.6, 3.4), (23.2, 4), (19.8, 7.4), r=.5)
    return part(ring(*c, 9.2, 2.7), line(c, (22, 2), w=2.7), 1.5).soft(.5, 0) + disc(*c, 3.9) + line(c, (19, 5), w=2.7) + flight
def gift():
    bow = both(draw('M12 6C10.4 2.6 6.6 .8 5.6 3.2C5 5 8 6 12 6Z').grow(.3))
    return rect(2, 6.4, 22, 10, .8) - bow + block(4, 11.4, 20, 22) - rect(11, 10.6, 13, 23) + bow
def banknote(): return block(1.4, 5, 22.6, 19) - disc(12, 12, 3.7) - disc(5.4, 12, 1.4) - disc(18.6, 12, 1.4)
def solid_scales():
    pan = (disc(5.6, 9.2, 4.6) & rect(0, 9.2, 24, 20)).soft(.6, 0) + rect(4.6, 6, 6.6, 10)
    return rect(10.5, 2, 13.5, 18.4, .6) + rect(2, 4, 22, 7, .8) + both(pan) + foot(6, 18)
def bubbling_flask():
    b = poly((8.6, 6.1), (15.4, 6.1), (15.4, 9.4), (22, 22), (2, 22), (8.6, 9.4), r=1.6).soft(0, .8)
    return b + rect(7, 2, 17, 4.6, .8) - disc(9.6, 17.4, 1.9) - disc(14.2, 14.2, 1.4)
def pair_of_people():
    a = person(8.2, 3, .92, 21.2, .92); return a + part(person(17, 5.4, .8, 21.2, .92), a)
def masks_apart():
    f = mask(1.4, 5.6, 1.16); b = mask(11.2, 1.4, .93); cx = 1.4 + 6.5 * 1.16
    face = disc(cx - 3.4, 12, 1.6) + disc(cx + 3.4, 12, 1.6) + (disc(cx, 15, 4.5) & rect(0, 15.8, 24, 24)).soft(.4, 0)
    return f - face + part(b, f).soft(.6, 0) - disc(20.2, 6.9, 1.35)
def paints():
    d = (oval(12, 12, 10.8, 9.8) - disc(17.4, 17.6, 3.4)).soft(.9, 0)
    for x, y in ((6.4, 12.8), (9, 7.2), (15.2, 7)): d = d - disc(x, y, 1.9)
    return d

ICONS = {
    'add': lambda: plus(12, 12, 8.5, BAR).soft(0, .5),
    'remove': lambda: line((3.5, 12), (20.5, 12)),
    'close': lambda: cross(12, 12, 9.4, BAR).soft(0, .5),
    'check': lambda: line((3.6, 12.6), (9.2, 18.2), (20.4, 6.2), w=BAR),
    'chevron-right': lambda: CH(),
    'chevron-left': lambda: CH().flip(),
    'chevron-down': lambda: CH().turn(90),
    'chevron-up': lambda: CH().turn(-90),
    'dots': lambda: disc(4.6, 12, 2.4) + disc(12, 12, 2.4) + disc(19.4, 12, 2.4),
    'dots-vertical': lambda: disc(12, 4.6, 2.4) + disc(12, 12, 2.4) + disc(12, 19.4, 2.4),
    'search': lambda: ring(10.2, 10.2, 8.2, 3) + line((15.4, 15.4), (21, 21), w=3.4),
    'arrow-left': lambda: AR().flip(),
    'arrow-up': lambda: AR().turn(-90),
    'arrow-down': lambda: AR().turn(90),
    'swap-vertical': lambda: arrow(6.9, 20.5, 6.9, 2.5, hl=6, hw=9.6, r=.9) + arrow(17.1, 3.5, 17.1, 21.5, hl=6, hw=9.6, r=.9),
    'download': lambda: arrow(12, 2, 12, 17, hl=7.4, hw=14) + foot(3, 21),
    'paper-plane': lambda: plane(),
    'undo': lambda: undo(),
    'redo': lambda: undo().flip(),
    'refresh': lambda: refresh(),
    'repeat': lambda: repeat(),
    'shuffle': lambda: shuffle(),
    'full-screen': lambda: diagonal(),
    'leave-full-screen': lambda: diagonal(False),
    'falling': lambda: line((3, 5.6), (9, 11.6), (12.4, 8.4), (17.5, 13.6), w=BAR) + poly((21.6, 19), (21.6, 8.8), (11.4, 19), r=1),
    'bin': lambda: bin_(),
    'pencil': lambda: pen(),
    'copy': lambda: block(7.4, 7, 21, 22) + part(block(3, 2, 16.6, 17), block(7.4, 7, 21, 22)).soft(.5, 0),
    'share': lambda: line((6, 12), (17.6, 5.2), w=2.2) + line((6, 12), (17.6, 18.8), w=2.2) + disc(5.6, 12, 3.6) + disc(18, 5.4, 3.4) + disc(18, 18.6, 3.4),
    'gear': lambda: gear(),
    'play': lambda: poly((5, 2.4), (21, 12), (5, 21.6), r=1.6),
    'pause': lambda: block(4, 3, 10, 21, 1.2) + block(14, 3, 20, 21, 1.2),
    'skip': lambda: poly((3.6, 3.4), (15.4, 12), (3.6, 20.6), r=1.3) + rect(17, 3.6, 20.4, 20.4, .8),
    'stopwatch-play': lambda: watch()-play(12.5,13.4,4.6),
    'checkboxes': lambda: (lambda f: f - tick(14.2, 14.2, .95, 1.9) + part(block(2, 2, 16.4, 16.4), f).soft(.5, 0))(block(6.6, 6.6, 22, 22)),
    'checkbox': lambda: block(3, 3, 21, 21) - tick(12, 12, 1.12, 2.3),
    'check-circle': lambda: disc(12, 12, 10) - tick(12, 12, 1.12, 2.3),
    'bookmark': lambda: bookmark(),
    'folder': lambda: folder(),
    'drawing-pencil': lambda: drawing_pencil(),
    'sheet': lambda: (SHEET - fold).soft(.45, 0) - line((7.6, 13), (16.4, 13), w=GAP) - line((7.6, 17), (13.6, 17), w=GAP),
    'warning': lambda: poly((12, .6), (23.6, 21.6), (.4, 21.6), r=1.9) - bang(12, 8.4, 18.9, 2.3),
    'error': lambda: disc(12, 12, 10) - bang(12, 6, 18, 2.4),
    'locked': lambda: lockbody() + shackle(),
    'unlocked': lambda: lockbody() + (shackle(14).move(0, 1.5).turn(26, 16.4, 11) - rect(0, 9.1, 14.4, 24)).soft(.4, 0),
    'eye': lambda: eye(),
    'eye-off': lambda: crossed_out(eye()),
    'sound-on': lambda: speaker() + arc(11.4, 12, 4.7, -42, 42, w=2.4) + arc(11.4, 12, 9.4, -44, 44, w=2.4),
    'sound-off': lambda: speaker() + cross(18.6, 12, 4.4, 2.6),
    'sun': lambda: sun(),
    'moon': lambda: own('symbols/shapes-moon'),
    'stopwatch': lambda: watch() - hand(),
    'hourglass-full': lambda: glass(1, 1),
    'hourglass-empty': lambda: glass(0, 0),
    'hourglass-top': lambda: glass(1, 0),
    'hourglass-bottom': lambda: glass(0, 1),
    'history': lambda: recap(),
    'cloud-check': lambda: CLOUD - tick(12.2, 13, .92, 2.1),
    'cloud-off': lambda: crossed_out(CLOUD),
    'cloud-up': lambda: CLOUD-arrow(12.2,18,12.2,7,w=2.5,hl=4.8,hw=9,r=.6),
    'cloud-sync': lambda: CLOUD-arrow(9,17.4,9,7.8,w=2,hl=4.2,hw=6.8,r=.4)-arrow(15.6,8.8,15.6,18.4,w=2,hl=4.2,hw=6.8,r=.4),
        'question-circle': lambda: disc(12, 12, 10) - ask(12, 11.4, 1.12, 2.2),
    'open-arms': lambda: (disc(12, 4.3, 2.7) + line((3.2, 9.9), (20.8, 9.9), w=BAR) + rect(8.6, 8.4, 15.4, 15.4, .8) + line((10.2, 14), (7.4, 21.4), w=BAR) + line((13.8, 14), (16.6, 21.4), w=BAR)).soft(0, .5),
    'person': lambda: person(12, 2, 1, 22),
    'people': lambda: pair_of_people(),
    'add-person': lambda: person(9, 3.4, .86, 21.2) + plus(19.4, 8, 3.6, 2.4),
    'team-list': lambda: person(7.4, 4.4, .74, 20) + rect(15, 5, 22, 7.6, .8) + rect(15, 10.7, 22, 13.3, .8) + rect(15, 16.4, 22, 19, .8),
    'community': lambda: community(11.4,5.2),
    'heart-bubble': lambda: bubble(2, 2.5, 22, 18.4) - heart(12, 10.6, 10.4),
    'bubbles': lambda: forum(),
    'mug': lambda: mug(),
    'cup': lambda: cup(),
    'podium': lambda: podium(),
    'medal': lambda: medal(),
    'target': lambda: bullseye(),
    'gamepad': lambda: gamepad(),
    'shapes': lambda: poly((12, 1.4), (18, 11), (6, 11), r=1) + disc(6.6, 17.2, 4.8) + block(13, 12.7, 22, 21.7, 1.2),
    'flame': lambda: flame(),
    'pin': lambda: pin(),
    'bars': lambda: rect(3, 10.4, 7.6, 21, 1) + rect(9.7, 3, 14.3, 21, 1) + rect(16.4, 7, 21, 21, 1),
    'short-text': lambda: rect(3, 7, 21, 10, .8) + rect(3, 14, 14, 17, .8),
    'numbered-list': lambda: one_two(),
    'scale-points': lambda: steps(),
    'ballot-box': lambda: vote(),
    'question-cards': lambda: question_cards(),
    'picture': lambda: (picture() - ridge()).soft(.4, 0) - disc(15.8, 8.2, 1.9),
    'add-picture': lambda: addpic(),
    'broken-picture': lambda: torn_picture(),
    'screen-eye': lambda: SCREEN() - eye().scale(.64, 12, 10.2, .74).move(0, -1.8 * .74 + 1.3),
    'screen-play': lambda: SCREEN() - play(12.4, 10.2, 4.3),
    'computer': lambda: block(3.6, 3.6, 20.4, 16.6) + foot(1, 23, 20.7) - line((7.4, 7.4), (10.2, 10.1), (7.4, 12.8), w=1.7) - line((12.6, 12.6), (16.4, 12.6), w=1.7),
    'phone': lambda: block(5, 1.6, 19, 22.4, 2.2) - rect(7.2, 4.2, 16.8, 17.4, .5) - line((10.4, 19.9), (13.6, 19.9), w=1.4),
    'keyboard': lambda: big_keys(),
    'notes': lambda: note(),
    'mail': lambda: mail(),
    'globe': lambda: globe(),
    'translate': lambda: languages(),
    'code': lambda: both(line((6.6, 6.4), (1.9 + 1, 12), (6.6, 17.6), w=2.7)) + line((13.8, 4.4), (10.2, 19.6), w=2.5),
    'copyright': lambda: licence(),
    'privacy': lambda: privacy(),
    'scales': lambda: solid_scales(),
    'bulb': lambda: bulb(),
    'palette': lambda: paints(),
    'brush': lambda: brush(),
    'sparkles': lambda: sparkle(10, 13.6, 10) + sparkle(18.8, 5.6, 5.4),
    'rectangle': lambda: block(3, 3, 21, 21, 1.6) - rect(6, 6, 18, 18, .6),
    'ellipse': lambda: ring(12, 12, 10, 3),
    'free-shape': lambda: free_shape(),
    'books': lambda: books(),
    'open-book': lambda: open_book(),
    'briefcase': lambda: case(),
    'calculator': lambda: calculator(),
    'gift': lambda: gift(),
    'clapperboard': lambda: clapper(),
    'banknote': lambda: banknote(),
    'earth': lambda: earth(),
    'temple': lambda: temple(),
    'gavel': lambda: gavel(),
    'flask': lambda: bubbling_flask(),
    'football': lambda: football(),
    'masks': lambda: masks_apart(),
    'stopwatch-endless': lambda: endless_watch(),
    'trading-tiles': lambda: trading_tiles(),
    'die': lambda: die(),
    'not-allowed-text': lambda: not_allowed(),
}

# Lopsided drawings sit in the middle by their outline.
CENTRED = {
    'add-person', 'add-picture', 'banknote', 'books', 'broken-picture', 'brush',
    'bubbles', 'clapperboard', 'community', 'copy', 'drawing-pencil', 'earth',
    'folder', 'free-shape', 'gavel', 'gift', 'history',
    'keyboard', 'masks', 'not-allowed-text', 'notes', 'palette', 'paper-plane',
    'pencil', 'people', 'podium', 'question-cards', 'refresh', 'scale-points',
    'scales', 'sound-on', 'sparkles', 'stopwatch-play', 'target', 'team-list',
    'translate',
}

# Heavier on one side, these look off centre in the middle of the box, so they sit a little aside.
ASIDE = {
    'bookmark': (0, .8), 'check': (0, -.9), 'paper-plane': (-.6, .6), 'play': (1, 0),
    'scale-points': (0, -1.1), 'warning': (0, -1),
}

def shape(name):
    s = ICONS[name]()
    if name in CENTRED:
        x0, y0, x1, y1 = s.box(); s = s.move(12 - (x0 + x1) / 2, 12 - (y0 + y1) / 2)
    return s.move(*ASIDE.get(name, (0, 0)))

if __name__ == '__main__':
    for name in ICONS:
        open(HERE + f'/{name}.svg', 'w').write(svg(shape(name).path()))
    print(len(ICONS), 'icons')
