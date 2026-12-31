"""Small drawing kit for the Fuiz icons. Units are those of the 24 x 24 grid.

A Shape is a solid area. Add with +, cut with -, keep the common part with &.
part(a, front) cuts `front` out of `a` with the family's gap around it.
save() writes one <path> with real curves."""
import ctypes, math, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
L = ctypes.CDLL(HERE + '/libgeom.so'); P = ctypes.POINTER(ctypes.c_int64)
for f, a in (('boolean', [ctypes.c_int, P, P]), ('evenodd', [P]), ('offset', [P, ctypes.c_double, ctypes.c_int, ctypes.c_int, ctypes.c_double])):
    getattr(L, f).argtypes = a; getattr(L, f).restype = P
L.release.argtypes = [P]
K = 1e6
GAP = 1.5      # between two parts, and the width of a detail cut into a solid
BAR = 3.0      # an arm that stands alone: plus, chevron, arrow shaft
SOFT = 0.8     # outer corners
NOOK = 0.35    # inner corners

def _enc(ps):
    o = [len(ps)]
    for p in ps:
        o.append(len(p))
        for x, y in p: o += [round(x * K), round(y * K)]
    return (ctypes.c_int64 * len(o))(*o)
def _dec(p):
    i = 1; r = []
    for _ in range(p[0]):
        m = p[i]; i += 1
        r.append([(p[i + 2 * j] / K, p[i + 2 * j + 1] / K) for j in range(m)]); i += 2 * m
    L.release(p); return r

class Shape:
    def __init__(s, ps): s.ps = ps
    def _b(s, o, op): return Shape(_dec(L.boolean(op, _enc(s.ps), _enc(o.ps))))
    def __add__(s, o): return s._b(o, 0)
    def __sub__(s, o): return s._b(o, 1)
    def __and__(s, o): return s._b(o, 2)
    def __xor__(s, o): return s._b(o, 3)
    def grow(s, d, sharp=False): return Shape(_dec(L.offset(_enc(s.ps), d * K, 1 if sharp else 0, 0, 0.0004 * K)))
    def soft(s, r=SOFT, nook=NOOK):
        q = s
        if nook: q = q.grow(nook).grow(-nook)
        if r: q = q.grow(-r).grow(r)
        return q
    def map(s, f): 
        q = Shape([[f(x, y) for x, y in p] for p in s.ps])
        a = lambda ps: sum(sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p))) for p in ps)
        if a(q.ps) * a(s.ps) < 0: q.ps = [p[::-1] for p in q.ps]
        return q
    def move(s, dx, dy=0): return s.map(lambda x, y: (x + dx, y + dy))
    def turn(s, deg, cx=12, cy=12):
        c, n = math.cos(math.radians(deg)), math.sin(math.radians(deg))
        return s.map(lambda x, y: (cx + (x - cx) * c - (y - cy) * n, cy + (x - cx) * n + (y - cy) * c))
    def flip(s, cx=12): return s.map(lambda x, y: (2 * cx - x, y))
    def flop(s, cy=12): return s.map(lambda x, y: (x, 2 * cy - y))
    def scale(s, k, cx=12, cy=12, ky=None): ky = k if ky is None else ky; return s.map(lambda x, y: (cx + (x - cx) * k, cy + (y - cy) * ky))
    def box(s):
        X = [x for p in s.ps for x, _ in p]; Y = [y for p in s.ps for _, y in p]
        return min(X), min(Y), max(X), max(Y)
    def area(s): return abs(sum(sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p))) for p in s.ps)) / 2
    def path(s): return to_path(s.ps)

def poly(*pts, r=0):
    a = sum(pts[i-1][0]*pts[i][1]-pts[i][0]*pts[i-1][1] for i in range(len(pts)))
    q = Shape([list(pts) if a > 0 else list(pts)[::-1]])
    q = Shape(_dec(L.boolean(0, _enc(q.ps), _enc([]))))
    return q.soft(r, 0) if r else q
def rect(x0, y0, x1, y1, r=0): return poly((x0, y0), (x1, y0), (x1, y1), (x0, y1), r=r)
def oval(cx, cy, rx, ry=None, n=720):
    ry = rx if ry is None else ry
    return Shape([[(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)) for i in range(n)]])
disc = oval
def ring(cx, cy, r, w): return disc(cx, cy, r) - disc(cx, cy, r - w)
def arcpts(cx, cy, r, a0, a1, n=None):
    n = n or max(8, int(abs(a1 - a0)))
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def line(*pts, w=BAR, end='soft', r=None, sharp=True):
    """A bar along the points. end: soft (flat with small corners), round, flat."""
    e = {'soft': 2, 'flat': 2, 'round': 4, 'square': 3}[end]
    q = Shape(_dec(L.offset(_enc([list(pts)]), w / 2 * K, 1 if sharp and end != 'round' else 0, e, 0.0004 * K)))
    if end == 'soft': q = q.soft(min(SOFT if r is None else r, w * .32), 0)
    return q
def arc(cx, cy, r, a0, a1, w=BAR, end='soft'): return line(*arcpts(cx, cy, r, a0, a1), w=w, end=end, sharp=False)
def wedge(cx, cy, a0, a1, R=40): return poly((cx, cy), *arcpts(cx, cy, R, a0, a1))
def draw(d, n=48):
    """Closed area from an SVG path using absolute or relative M L H V C S Q A-free Z."""
    t = re.findall(r'[MmLlHhVvCcSsQqZz]|-?\d*\.?\d+', d); i = 0; ps = []; cur = []; x = y = 0; c = ''; lc = None
    def num():
        nonlocal i; i += 1; return float(t[i - 1])
    while i < len(t):
        if t[i].isalpha(): c = t[i]; i += 1
        rel = c.islower(); C = c.upper(); bx, by = (x, y) if rel else (0, 0)
        if C == 'Z':
            ps.append(cur); cur = []; continue
        if C == 'M': x, y = bx + num(), by + num(); cur = [(x, y)]; c = 'l' if rel else 'L'; lc = None
        elif C == 'L': x, y = bx + num(), by + num(); cur.append((x, y)); lc = None
        elif C == 'H': x = bx + num(); cur.append((x, y)); lc = None
        elif C == 'V': y = by + num(); cur.append((x, y)); lc = None
        else:
            if C == 'C': p1 = (bx + num(), by + num()); p2 = (bx + num(), by + num())
            elif C == 'S': p1 = (2 * x - lc[0], 2 * y - lc[1]) if lc else (x, y); p2 = (bx + num(), by + num())
            else: q = (bx + num(), by + num())
            e = (bx + num(), by + num())
            if C == 'Q': p1 = (x + 2/3 * (q[0] - x), y + 2/3 * (q[1] - y)); p2 = (e[0] + 2/3 * (q[0] - e[0]), e[1] + 2/3 * (q[1] - e[1]))
            for k in range(1, n + 1):
                u = k / n; v = 1 - u
                cur.append(tuple(v**3*a + 3*v*v*u*b + 3*v*u*u*g + u**3*h for a, b, g, h in zip((x, y), p1, p2, e)))
            x, y = e; lc = p2
    if cur: ps.append(cur)
    q = Shape([]); 
    for p in ps: q = q + poly(*p)
    return q
def part(back, front, gap=GAP): return back - front.grow(gap)
def both(half, cx=12): return half + half.flip(cx)

# ---- writing: lines stay lines, the rest becomes few cubic curves
def _fit(pts, t0, t1, err, out):
    n = len(pts)
    d = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
    p0, p3 = pts[0], pts[-1]
    if n == 2:
        k = d(p0, p3) / 3; out.append((p0, (p0[0] + t0[0]*k, p0[1] + t0[1]*k), (p3[0] + t1[0]*k, p3[1] + t1[1]*k), p3)); return
    u = [0]
    for i in range(1, n): u.append(u[-1] + d(pts[i], pts[i-1]))
    u = [q / u[-1] for q in u]
    for it in range(12):
        c00 = c01 = c11 = x0 = x1 = 0
        for q, p in zip(u, pts):
            b0, b1, b2, b3 = (1-q)**3, 3*q*(1-q)**2, 3*q*q*(1-q), q**3
            a1 = (t0[0]*b1, t0[1]*b1); a2 = (t1[0]*b2, t1[1]*b2)
            c00 += a1[0]**2 + a1[1]**2; c01 += a1[0]*a2[0] + a1[1]*a2[1]; c11 += a2[0]**2 + a2[1]**2
            tx = p[0] - (p0[0]*(b0+b1) + p3[0]*(b2+b3)); ty = p[1] - (p0[1]*(b0+b1) + p3[1]*(b2+b3))
            x0 += a1[0]*tx + a1[1]*ty; x1 += a2[0]*tx + a2[1]*ty
        D = c00*c11 - c01*c01; s = d(p0, p3)
        if abs(D) > 1e-12: al, ar = (x0*c11 - x1*c01)/D, (c00*x1 - c01*x0)/D
        else: al = ar = s/3
        if al < 1e-4*s or ar < 1e-4*s: al = ar = s/3
        B = (p0, (p0[0]+t0[0]*al, p0[1]+t0[1]*al), (p3[0]+t1[0]*ar, p3[1]+t1[1]*ar), p3)
        worst = 0; at = n//2
        nu = []
        for i, (q, p) in enumerate(zip(u, pts)):
            v = 1-q
            f = [v**3*B[0][k] + 3*v*v*q*B[1][k] + 3*v*q*q*B[2][k] + q**3*B[3][k] - p[k] for k in (0, 1)]
            f1 = [3*(v*v*(B[1][k]-B[0][k]) + 2*v*q*(B[2][k]-B[1][k]) + q*q*(B[3][k]-B[2][k])) for k in (0, 1)]
            f2 = [6*(v*(B[2][k]-2*B[1][k]+B[0][k]) + q*(B[3][k]-2*B[2][k]+B[1][k])) for k in (0, 1)]
            e = math.hypot(*f)
            if e > worst: worst, at = e, i
            den = f1[0]**2 + f1[1]**2 + f[0]*f2[0] + f[1]*f2[1]
            nu.append(min(1, max(0, q - (f[0]*f1[0] + f[1]*f1[1])/den)) if abs(den) > 1e-12 else q)
        if worst < err: out.append(B); return
        if worst > err * 40: break
        u = nu
    at = min(max(at, 1), n - 2)
    a, b = pts[max(0, at-1)], pts[min(n-1, at+1)]; k = d(a, b) or 1
    t = ((a[0]-b[0])/k, (a[1]-b[1])/k)
    _fit(pts[:at+1], t0, t, err, out); _fit(pts[at:], (-t[0], -t[1]), t1, err, out)

def _ring(p, err):
    # drop near-doubles
    q = []
    for a in p:
        if not q or math.hypot(a[0]-q[-1][0], a[1]-q[-1][1]) > 0.004: q.append(a)
    if math.hypot(q[0][0]-q[-1][0], q[0][1]-q[-1][1]) < 0.004: q.pop()
    # join segments that go straight on
    ch = True
    while ch and len(q) > 3:
        ch = False; r = []
        n = len(q)
        for i in range(n):
            a, b, c = (r[-1] if r else q[i-1]), q[i], q[(i+1) % n]
            l = math.hypot(c[0]-a[0], c[1]-a[1])
            h = abs((c[0]-a[0])*(b[1]-a[1]) - (c[1]-a[1])*(b[0]-a[0])) / l if l else 1
            if h < 1e-5 and (b[0]-a[0])*(c[0]-b[0]) + (b[1]-a[1])*(c[1]-b[1]) > 0: ch = True; continue
            r.append(b)
        q = r
    n = len(q)
    dirs = [(lambda a, b: (math.atan2(b[1]-a[1], b[0]-a[0]), math.hypot(b[0]-a[0], b[1]-a[1])))(q[i], q[(i+1) % n]) for i in range(n)]
    LONG = 0.42
    turn = lambda i: abs((dirs[i][0] - dirs[i-1][0] + math.pi) % (2*math.pi) - math.pi)
    corner = [turn(i) > math.radians(16) for i in range(n)]
    brk = [corner[i] or dirs[i][1] > LONG or dirs[i-1][1] > LONG for i in range(n)]
    # vertices where a curve reaches its leftmost, top.. point make good joints on closed curves
    if not any(brk):
        for f in (lambda v: v[0], lambda v: -v[0], lambda v: v[1], lambda v: -v[1]): brk[max(range(n), key=lambda i: f(q[i]))] = True
    s = brk.index(True); idx = [i % n for i in range(s, s + n + 1)]
    segs = []; run = [idx[0]]
    for i in idx[1:]:
        run.append(i)
        if brk[i]: segs.append(run); run = [i]
    unit = lambda a, b: (lambda l: ((b[0]-a[0])/l, (b[1]-a[1])/l))(math.hypot(b[0]-a[0], b[1]-a[1]))
    cmds = [('M', q[s])]
    for k, g in enumerate(segs):
        pts = [q[i] for i in g]
        if len(pts) == 2: cmds.append(('L', pts[-1])); continue
        # end tangents: along the neighbouring straight if it runs on smoothly
        def tan(end):
            a, b = (pts[0], pts[1]) if end == 0 else (pts[-1], pts[-2])
            own = unit(a, b)
            nb = segs[(k-1) % len(segs)] if end == 0 else segs[(k+1) % len(segs)]
            if len(nb) == 2:
                m = unit(q[nb[0]], q[nb[1]]) if end == 0 else unit(q[nb[1]], q[nb[0]])
            else:
                o = q[nb[-2]] if end == 0 else q[nb[1]]; m = unit(o, b)
            return m if m[0]*own[0] + m[1]*own[1] > math.cos(math.radians(9)) else own
        o = []; _fit(pts, tan(0), tan(1), err, o)
        for c in o: cmds.append(('C', c[1], c[2], c[3]))
    return cmds

def _n(v): 
    s = f'{v:.2f}'.rstrip('0').rstrip('.'); s = '0' if s in ('-0', '') else s
    return s.replace('0.', '.', 1) if s.startswith('0.') else s.replace('-0.', '-.', 1) if s.startswith('-0.') else s
def to_path(ps, err=0.008):
    o = ''
    for p in ps:
        if len(p) < 3 or abs(sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p))))/2 < .02: continue
        px = py = 0.0
        for c in _ring(p, err):
            R = [(round(a, 2), round(b, 2)) for a, b in c[1:]]
            if c[0] == 'M': o += f'M{_n(R[0][0])} {_n(R[0][1])}'
            elif c[0] == 'L':
                x, y = R[0]
                if (x, y) == (px, py): continue
                o += f'H{_n(x)}' if y == py else f'V{_n(y)}' if x == px else f'L{_n(x)} {_n(y)}'
            else: o += 'C' + ' '.join(f'{_n(a)} {_n(b)}' for a, b in R)
            px, py = R[-1]
        o += 'Z'
    return o
def svg(d): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="{d}"/></svg>\n'
