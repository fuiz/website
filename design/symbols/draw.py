# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely==2.2.0", "svgelements==1.9.6"]
# ///
"""Draws the answer symbols and the slide drawings, and checks each one against the design rules in README.md.

    uv run design/symbols/draw.py          # rewrite the files
    uv run design/symbols/draw.py --check  # only check the drawings
"""

import json
import math
import sys
from dataclasses import dataclass
from pathlib import Path

from shapely.affinity import rotate, scale, translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union as union
from svgelements import Path as SvgPath

HERE = Path(__file__).parent
SLIDES_FOLDER = HERE.parent / "slides"

CUT = 1.5  # every gap and every mark
BIG, SMALL = 1.5, 0.75  # corner radii: parts 8 or more both ways, and the rest
Q = 24  # segments per quarter circle

# ---------------------------------------------------------------- building blocks


def circle(x, y, r):
    return Point(x, y).buffer(r, Q)


def poly(*points):
    return Polygon(points)


def sample(d, steps):
    points = []
    for segment in SvgPath(d):
        kind = type(segment).__name__
        if kind in ("Move", "Close"):
            continue
        n = 1 if kind == "Line" else steps
        points += [(p.x, p.y) for p in (segment.point(i / n) for i in range(n + 1))]
    return points


def shape(d):
    """The area inside an SVG path."""
    return Polygon(sample(d, 28)).buffer(0)


def bar(*points, w=CUT):
    return LineString(points).buffer(w / 2, Q)


def curve(d, w=CUT):
    return LineString(sample(d, 24)).buffer(w / 2, Q)


def mirror(g):
    return union([g, scale(g, -1, 1, origin=(12, 12))])


def leaf(x, y, angle, length, width):
    """The one leaf shape, growing from (x, y)."""
    r = (length * length / 4 + width * width / 4) / width
    g = circle(length / 2, r - width / 2, r).intersection(circle(length / 2, width / 2 - r, r))
    return translate(rotate(g, angle, origin=(0, 0)), x, y)


def soft(g, r=SMALL):
    """Rounds the outer corners, and closes any notch narrower than a cut."""
    assert r in (BIG, SMALL)
    g = g.buffer(-r, Q).buffer(r, Q)
    return g.buffer(CUT / 2, Q).buffer(-CUT / 2, Q)


def cut(g, *marks):
    """Takes marks out, leaving no slivers behind."""
    return g.difference(union(marks)).buffer(-0.72, Q).buffer(0.72, Q)


def stack(*parts):
    """Front to back: each part is cut back one gap from everything in front."""
    done = parts[0]
    for part in parts[1:]:
        done = union([done, soft(part.difference(done.buffer(CUT, Q)))])
    return done


def center(g):
    a, b, c, d = g.bounds
    return translate(g, 12 - (a + c) / 2, 12 - (b + d) / 2)


def fit(g):
    """Scales the longer side to 20. Gaps scale too, so draw close to size."""
    a, b, c, d = g.bounds
    k = 20 / max(c - a, d - b)
    gaps = hasattr(g, "geoms") or len(g.interiors)
    assert not gaps or abs(k - 1) <= 0.025, f"scaling by {k:.3f} would change the gaps"
    return center(scale(g, k, k, origin=(0, 0)))


# ---------------------------------------------------------------- garden


def strawberry():
    grow = lambda g: scale(g, 1.05, 1.05, origin=(12, 12))
    leaves = ((90, 6.6, 3.8), (50, 7, 3.4), (130, 7, 3.4), (14, 7.6, 3.2), (166, 7.6, 3.2))
    crown = union([leaf(12, 4.4, *l) for l in leaves] + [bar((12, 5.5), (12, 3.25), w=2.5)])
    body = shape("M12 22C9.5 22 3 16.5 3 11.2C3 8 5 6 8 6H16C19 6 21 8 21 11.2C21 16.5 14.5 22 12 22Z")
    seeds = ((7, 13.6), (17, 13.6), (12, 15.2), (9.3, 18.4), (14.7, 18.4))
    g = cut(stack(soft(grow(crown)), grow(body)), *[circle(x, y, 1) for x, y in seeds])
    return fit(rotate(g, 20, origin=(12, 12)))


def blueberry():
    def crown(x, y, reach, tilt):
        angles = [math.radians(tilt + 72 * i) for i in range(5)]
        return union([bar((x, y), (x + reach * math.cos(t), y + reach * math.sin(t))) for t in angles])

    # Three berries huddled at set distances: a in front, then b, then c.
    ab, ac, bc, turn = 9.5, 9.6, 8.8, math.radians(2)
    a, b = (0, 0), (ab * math.cos(turn), ab * math.sin(turn))
    along = (ab**2 + ac**2 - bc**2) / (2 * ab)
    up = math.sqrt(ac**2 - along**2)
    u = (b[0] / ab, b[1] / ab)
    c = (along * u[0] + up * u[1], along * u[1] - up * u[0])
    middle = ((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3)

    crowns = []
    for berry, reach, tilt, push in ((a, 2.3, -100, 0), (b, 1.15, -70, 1.1), (c, 1.15, -95, 1.1)):
        k = push / math.dist(berry, middle)
        x, y = (berry[i] + (berry[i] - middle[i]) * k for i in (0, 1))
        crowns.append(crown(x, y, reach, tilt))
    return fit(cut(stack(circle(*a, 5.8), circle(*b, 4.7), circle(*c, 4.7)), *crowns))


def cactus():
    arms = union([
        curve("M12 15.5H8.5C5.5 15.5 4.3 13.6 4.3 11V9.3", 4.4),
        curve("M12 12.8H15.5C18.5 12.8 19.7 10.9 19.7 8.3V6.8", 4.4),
    ])
    body = soft(union([bar((12, 5.4), (12, 19), w=6.8), box(8.6, 15, 15.4, 21), arms]))
    body = body.intersection(box(0, 0, 24, 21.5))
    g = union([body, bar((4, 21.1), (20, 21.1), w=1.8)]).buffer(SMALL, Q).buffer(-SMALL, Q)
    ribs = ((10.9, 6, 8.6), (13.1, 10.6, 13.2), (10.9, 15.2, 17.4))
    return g.difference(union([bar((x, y0), (x, y1)) for x, y0, y1 in ribs]))


def carrot():
    root = soft(shape(
        "M12 9.3C15.2 9.3 17.2 10.5 17.2 13C17.2 17.5 14.3 26.9 12 26.9S6.8 17.5 6.8 13C6.8 10.5 8.8 9.3 12 9.3Z"
    ))
    top = soft(union([leaf(12, 9.3, a, l, w) for a, l, w in ((-90, 8.8, 3.6), (-143, 7.8, 3.5), (-37, 7.8, 3.5))]))
    g = cut(stack(top, root), bar((5, 15.2), (10.6, 15.2)), bar((5, 19.6), (11, 19.6)))
    return fit(rotate(g, 45, origin=(12, 12)))


def maple_leaf():
    half = poly(
        (12, 0.8), (14.3, 5.6), (17, 4), (15.8, 11), (18.7, 7.4), (19.8, 9.9), (23.4, 9.2),
        (21.7, 12.9), (23.2, 14.2), (17.3, 18.2), (18, 20.3), (13, 19.5), (13, 23.4), (12, 23.4),
    )  # fmt: skip
    return fit(soft(mirror(half)))


def pine_tree():
    def tier(top, bottom, w):
        h = bottom - top
        x = lambda k: f"{12 + w * k:.2f}"
        y = lambda k: f"{top + h * k:.2f}"
        return soft(shape(
            f"M12 {top}C{x(.3)} {y(.5)} {x(.6)} {y(.75)} {x(1)} {bottom - 1}V{bottom}Q12 {bottom + 1.2} {x(-1)} {bottom}"
            f"V{bottom - 1}C{x(-.6)} {y(.75)} {x(-.3)} {y(.5)} 12 {top}Z"
        ))

    trunk = box(10, 18, 14, 22).buffer(-SMALL).buffer(SMALL, Q)
    g = union([tier(0.9, 8.2, 6), tier(3.4, 13.2, 8.2), tier(6.5, 18.3, 10.3), trunk])
    return fit(g.buffer(SMALL, Q).buffer(-SMALL, Q))


def tulip():
    cup = soft(shape(
        "M5.5 2.2Q8 3.3 9.3 5.7L12 1.5L14.7 5.7Q16 3.3 18.5 2.2V8C18.5 11.8 15.8 14 12 14S5.5 11.8 5.5 8Z"
    ))
    green = union([box(10.75, 12, 13.25, 22), mirror(leaf(12, 22, -37, 10.5, 4.4))])
    green = green.difference(cup.buffer(CUT, Q)).union(box(10.75, 13, 13.25, 21))
    return fit(union([cup, soft(green)]))


def mushroom():
    cap = soft(shape(
        "M2 12C2 6 6.3 2 12 2S22 6 22 12C22 13.8 20.5 14.4 18.8 13.8C14.5 12.4 9.5 12.4 5.2 13.8C3.5 14.4 2 13.8 2 12Z"
    ))
    stem = soft(shape(
        "M8.6 11H15.4C15.4 15 15.7 16.6 16.7 18.4C17.9 20.6 16.7 22 14.6 22H9.4C7.3 22 6.1 20.6 7.3 18.4"
        "C8.3 16.6 8.6 15 8.6 12Z"
    ))
    return cut(stack(cap, stem), circle(8.2, 7.8, 2.2), circle(14.6, 5.6, 1.4), circle(16.7, 9.7, 1.7))


# ---------------------------------------------------------------- shapes


def regular(n, outer, inner=None):
    """A polygon, or a star when given an inner radius, pointing up."""
    m = n if inner is None else 2 * n
    radius = lambda i: inner if inner is not None and i % 2 else outer
    turn = lambda i: i * 2 * math.pi / m
    return poly(*[(12 + radius(i) * math.sin(turn(i)), 12 - radius(i) * math.cos(turn(i))) for i in range(m)])


def heart():
    half = "M12 21.5V6.5C13.3 4 15.2 2.8 17.3 2.8C20.3 2.8 22.5 5.2 22.5 8.5C22.5 14.5 14 20.5 12 21.5Z"
    return fit(soft(mirror(shape(half))))


def drop():
    return fit(soft(shape(
        "M12 1C14.5 5.5 19.5 9.5 19.5 14.8A7.5 7.3 0 0 1 4.5 14.8C4.5 9.5 9.5 5.5 12 1Z"
    )))


def lightning():
    return fit(soft(poly((7.6, 1.5), (18, 1.5), (14.9, 8.6), (20.6, 8.6), (7.4, 23), (10, 14), (3.8, 14))))


def moon():
    return fit(soft(circle(12, 12, 10).difference(circle(17.3, 6.7, 7.6))))


# ---------------------------------------------------------------- chess

# Every piece stands on this.
BASE = box(5, 19.5, 19, 22).buffer(-SMALL).buffer(SMALL, Q)


def knight():
    head = soft(shape(
        "M10.5 2L12.3 4C16.5 4.6 19 8.2 19 13C19 14.8 18.7 16.2 18.2 18H7C7 14.5 8.6 12.9 11 11.3"
        "C9.8 11.5 8.8 11.5 8 11.5L6.2 13.2C5.6 13.7 5 13.7 4.5 13.2L3.2 11.8C2.7 11.2 2.7 10.6 3.1 10"
        "L6.5 5.4C7.3 4.4 8.2 4.1 9.3 4Z"
    ))
    mane = curve("M14 7.2C15.6 8.5 16.2 10.3 16.2 12.5")
    return union([translate(cut(head, circle(9.3, 7.4, 0.95), mane), 0.8, 0), BASE])


def rook():
    top = soft(box(5, 2, 19, 8.6).difference(union([box(8.3, 0, 10.3, 4.4), box(13.7, 0, 15.7, 4.4)])))
    return stack(BASE, top, soft(poly((7.3, 8), (16.7, 8), (17.5, 18), (6.5, 18))))


def pawn():
    foot = shape("M8.7 12H15.3C15.3 14.5 16.3 16 18 18H6C7.7 16 8.7 14.5 8.7 12Z")
    return union([soft(union([circle(12, 6.6, 4.6), box(6.6, 10.3, 17.4, 13), foot])), BASE])


def chess_queen():
    crown = soft(poly((4, 6.6), (8.4, 10.6), (12, 3.8), (15.6, 10.6), (20, 6.6), (17.8, 18), (6.2, 18)))
    return union([crown, BASE] + [circle(x, y, 2) for x, y in ((4, 6.8), (12, 4), (20, 6.8))])


def bishop():
    body = shape(
        "M12 4.5C15.5 7 18.8 9.3 18.8 12.5C18.8 14.5 17.5 15.7 16 16.3L16.5 18H7.5L8 16.3"
        "C6.5 15.7 5.2 14.5 5.2 12.5C5.2 9.3 8.5 7 12 4.5Z"
    )
    return union([cut(soft(union([body, circle(12, 4.1, 2.1)])), bar((12.6, 12.4), (19, 6))), BASE])


def board():
    square = lambda i, j: translate(box(-1.7, -1.7, 1.7, 1.7), 5.7 + 4.2 * i, 5.7 + 4.2 * j)
    dark = [square(i, j).buffer(-SMALL).buffer(SMALL, Q) for i in range(4) for j in range(4) if (i + j) % 2]
    return cut(soft(box(2.5, 2.5, 21.5, 21.5), BIG), *dark)


def chess_king():
    arch = shape("M12 7.6C13.5 6.5 15.3 6 17 6C19.7 6 21.5 7.9 21.5 10.5C21.5 13.3 19.4 15 18.3 18H12Z")
    body = soft(union([soft(mirror(arch)), circle(12, 4.4, 2.4)]))
    return union([body.difference(mirror(bar((15.3, 14), (16.7, 10.8), w=3.2))), BASE])


def elephant():
    head = shape(
        "M12.5 2C18 2 21.5 5 21.5 9.5C21.5 11.5 21 13 19.6 14.5V18H11C11 15.5 10.7 13.7 9.5 12L5.2 9.5"
        "C5.2 5 8 2 12.5 2Z"
    )
    trunk = curve("M7.3 8.2C6.2 10.2 7 12.4 6.7 14.2C6.2 17 3.5 16.9 3.3 14.2", 3.4)
    ear = curve("M13.3 5.6C12.3 8.5 13.3 13.3 16.3 13.5C18.3 13.6 20 13.2 22.5 12")
    g = cut(soft(union([head, trunk])), ear, circle(9.7, 7.3, 1))
    a, _, c, _ = g.bounds
    return union([translate(g, 12 - (a + c) / 2, 0), translate(BASE, 1.2, 0)])


# ---------------------------------------------------------------- cards

# Every hat sits on this band.
BAND = soft(shape("M5 17.6C9.4 19 14.6 19 19 17.6V21C14.6 22.4 9.4 22.4 5 21Z"))
BAND = translate(BAND, 0, 22 - BAND.bounds[3])

# Spades and clubs stand on this.
STEM = mirror(shape("M12 13H13.2C13.3 17.5 14.3 20 16.6 22H12Z"))


def above(g, front=BAND):
    return soft(soft(g).difference(front.buffer(CUT + 0.02, Q)))


def spade():
    half = shape("M12 1.5C14.5 5 21.8 8.6 21.8 13.6C21.8 16.6 19.7 18.6 17.1 18.6C15 18.6 13.2 17.6 12 15.6Z")
    return fit(soft(union([mirror(half), STEM])))


def club():
    lobes = [circle(12, 6.6, 4.75), circle(6.7, 13.7, 4.75), circle(17.3, 13.7, 4.75), circle(12, 11.5, 2.8)]
    return fit(soft(union([*lobes, STEM])))


def diamond():
    return fit(soft(poly((12, 1), (20.8, 12), (12, 23), (3.2, 12))))


def card_queen():
    half = poly(
        (3, 9.3), (4.3, 8.5), (7, 12.4), (6.9, 5), (8.3, 5), (10.1, 11.8), (11.2, 3.6), (12, 3.6),
        (12, 20), (5, 20), (4.9, 15.5),
    )  # fmt: skip
    beads = [circle(x, y, 1.6) for x, y in ((3.6, 8.9), (7.5, 5), (12, 3.6))]
    return center(union([above(mirror(union([half, *beads]))), BAND]))


def card_jack():
    cap = above(shape(
        "M5 20V17.6C2.4 16.4 1.4 14.2 2.2 12.2C3.4 9.6 7 9.2 10.4 10C14.6 11 19.6 11 21.6 13.4"
        "C22.4 15 21.4 16.8 19 17.6V20Z"
    ))
    feather = shape("M7.4 13C6.6 7 12 2 21.8 2C22.2 6 20 10 16.4 13Z")
    feather = soft(feather.difference(cap.buffer(CUT + 0.02, Q)))
    return center(union([BAND, cap, feather]))


def card_king():
    arch = shape(
        "M5 20V16.4C3 13.8 2 11.8 2 9.8C2 7 4.4 5.4 7 5.4C9.2 5.4 11 6.2 12 7.6V20Z"
    )
    opening = soft(shape(
        "M7.6 13.6C5.8 11.6 5 10.6 5.4 9.5C6 8.2 8 8.2 9 9.6C9.8 10.8 10 11.8 10 13.6Z"
    ))
    crown = above(union([mirror(arch), circle(12, 4.1, 2.1), box(10.9, 4, 13.1, 9)]))
    return center(union([crown.difference(mirror(opening)), BAND]))


def joker():
    horn = shape(
        "M12 20H5V17.4C7.4 16.4 8.4 14.6 8 12.4C7.6 10.2 6.2 9 5 10.6L4.8 12.6H2.8C1.6 6.6 3.6 3 6.8 3"
        "C9.6 3 11.4 6.4 12 10.8Z"
    )
    return center(above(mirror(union([horn, circle(3.9, 12.9, 1.9)]))).union(BAND))


# ---------------------------------------------------------------- slide types

# Each is a list of parts, front to back. The splash colours them one by one; the small
# icon is all of them together, with the marks cut out.


@dataclass
class Part:
    shape: object
    colour: int | str  # an answer colour, or "quiet" for what isn't the point
    marks: object = None


def tile(x0, y0, x1, y1):
    """A box with the corners its size calls for."""
    return soft(box(x0, y0, x1, y1), BIG if min(x1 - x0, y1 - y0) >= 8 else SMALL)


def pill(x0, y0, x1, y1):
    r = (y1 - y0) / 2
    return bar((x0 + r, y0 + r), (x1 - r, y0 + r), w=2 * r)


def behind(g, *front):
    return soft(g.difference(union(front).buffer(CUT + 0.01, Q)))


def tick(x, y, k=1):
    return bar((x - 2.3 * k, y + 0.2 * k), (x - 0.6 * k, y + 1.9 * k), (x + 2.4 * k, y - 1.6 * k))


def cross(x, y, r=1.9):
    return union([bar((x - r, y - r), (x + r, y + r)), bar((x - r, y + r), (x + r, y - r))])


def marker(x, y, r, colour):
    """A map pin with its point at (x, y)."""
    head = y - 2.2 * r
    body = union([
        circle(x, head, r),
        poly((x - 0.9 * r, head + 0.44 * r), (x, y + 0.9), (x + 0.9 * r, head + 0.44 * r)),
    ])
    body = body.buffer(-SMALL, Q).buffer(SMALL + 0.01, Q)
    return Part(body, colour, circle(x, head, max(0.36 * r, 0.8)))


def slide_multiple_choice():
    corners = ((2.5, 2.5), (12.75, 2.5), (2.5, 12.75), (12.75, 12.75))
    parts = [Part(tile(x, y, x + 8.75, y + 8.75), i) for i, (x, y) in enumerate(corners)]
    parts[0].marks = tick(6.85, 6.75, 0.88)
    return parts


def slide_true_false():
    return [Part(tile(2, 5, 11.25, 19), 0, tick(6.6, 11.9)), Part(tile(12.75, 5, 22, 19), 1, cross(17.4, 12))]


def slide_short_answer():
    field = Part(tile(2, 4, 22, 13), "quiet", bar((6, 6.8), (6, 10.2)))
    return [field] + [Part(tile(x, 14.5, x + 5.67, 20), i) for i, x in enumerate((2, 9.17, 16.33))]


def slide_slider():
    thumb = circle(12.6, 16.9, 3.3)
    bubble = soft(union([tile(6.6, 3.4, 18.6, 9.8), poly((10.4, 9), (14.8, 9), (12.6, 11.7))]))
    track = pill(2, 14.9, 22, 18.9)
    left, right = track.intersection(box(0, 0, 12.6, 24)), track.intersection(box(12.6, 0, 24, 24))
    return [Part(thumb, 0), Part(bubble, 0, bar((10.4, 6.6), (14.8, 6.6))), Part(behind(left, thumb), 0), Part(behind(right, thumb), "quiet")]


def slide_pin_answer():
    pin = marker(12, 16.1, 4.4, 0)
    ring = lambda r, k: scale(circle(12, 16.5, r), 1, k, origin=(12, 16.5))
    return [pin, Part(behind(ring(10, 0.55).difference(ring(7.2, 0.42)), pin.shape), 1)]


def slide_ranking():
    rows = [Part(tile(2, y, 14, y + 5.67), i) for i, y in enumerate((2, 9.17, 16.33))]
    head = poly((15.5, 8), (18.75, 2.2), (22, 8))
    arrow = union([head, scale(head, 1, -1, origin=(12, 12)), box(17.75, 7, 19.75, 17)])
    return [*rows, Part(soft(arrow), "quiet")]


def slide_poll():
    return [Part(tile(2, y, x, y + 5.67), i) for i, (y, x) in enumerate(((2, 22), (9.17, 11), (16.33, 16)))]


def slide_scale():
    parts = []
    for i, top in enumerate((12, 8, 2, 6, 10.5)):
        x = 2 + 4.3 * i
        parts += [Part(tile(x, top, x + 2.8, 17.7), i), Part(tile(x, 19.2, x + 2.8, 22), 2 if i == 2 else "quiet")]
    return parts


def slide_nps():
    x, y = 12, 16
    ray = lambda a, r: (x + r * math.cos(math.radians(a)), y - r * math.sin(math.radians(a)))
    needle = union([circle(x, y, 2.6), poly(ray(150, 1.9), ray(65, 9.4), ray(55, 9.4), ray(-30, 1.9))])
    needle = soft(needle.buffer(SMALL, Q).buffer(-SMALL, Q))
    dial = circle(x, y, 10).difference(circle(x, y, 4.6)).intersection(box(0, 0, 24, y + 2.6))
    low = dial.intersection(poly((x, y), ray(120, 40), ray(180, 40), ray(225, 40)))
    middle = dial.intersection(poly((x, y), ray(60, 40), ray(90, 40), ray(120, 40)))
    high = dial.intersection(poly((x, y), ray(-45, 40), ray(0, 40), ray(60, 40)))
    return [
        Part(needle, "quiet"),
        Part(behind(middle, needle), 3),
        Part(behind(low, needle, middle), 0),
        Part(behind(high, needle), 5),
    ]


def slide_drop_pin():
    return [marker(7.6, 18.9, 5.2, 0), marker(18.8, 10.6, 2.7, 1), marker(17.3, 22.1, 3.1, 3)]


def slide_word_cloud():
    pills = ((2, 8.9, 22, 15.1), (4, 3.4, 12, 7.4), (13.5, 3.4, 19, 7.4), (12, 16.6, 20, 20.6), (6, 16.6, 10.5, 20.6))
    return [Part(pill(*at), i) for i, at in enumerate(pills)]


def slide_open_ended():
    bubble = soft(union([tile(2, 3, 22, 17.5), poly((5.5, 16), (12.5, 16), (5.5, 22))]))
    return [Part(bubble, 1, union([bar((6.2, 8), (17.8, 8)), bar((6.2, 12.4), (13.6, 12.4))]))]


def slide_brainstorm():
    base = tile(8.6, 18.6, 15.4, 22)
    bulb = union([circle(12, 9, 7), shape("M6.4 13L9 17.1H15L17.6 13Z")])
    return [Part(soft(bulb).buffer(1, Q).buffer(-1, Q), 3), Part(base, "quiet")]


def slide_info():
    lines = union([bar((6, 7.4), (13, 7.4)), bar((6, 12.4), (18, 12.4))])
    return [Part(tile(2, 3, 22, 17.3), 5, lines), Part(tile(7.5, 18.8, 16.5, 21.3), "quiet")]


def whole(parts):
    return cut(union([part.shape for part in parts]), *[part.marks for part in parts if part.marks])


# ---------------------------------------------------------------- the sets

# In answer order. `design/look.json` puts them together; the heart is in two sets.
SYMBOLS = {
    "garden-strawberry": strawberry,
    "garden-blueberry": blueberry,
    "garden-cactus": cactus,
    "garden-carrot": carrot,
    "garden-maple-leaf": maple_leaf,
    "garden-pine-tree": pine_tree,
    "garden-tulip": tulip,
    "garden-mushroom": mushroom,
    "shapes-circle": lambda: circle(12, 12, 9.2),
    "shapes-triangle": lambda: fit(soft(regular(3, 13), BIG)),
    "shapes-square": lambda: soft(box(3.7, 3.7, 20.3, 20.3), BIG),
    "shapes-star": lambda: fit(soft(regular(5, 12, 6), BIG)),
    "shapes-heart": heart,
    "shapes-drop": drop,
    "shapes-lightning": lightning,
    "shapes-moon": moon,
    "chess-knight": knight,
    "chess-rook": rook,
    "chess-pawn": pawn,
    "chess-queen": chess_queen,
    "chess-bishop": bishop,
    "chess-board": board,
    "chess-king": chess_king,
    "chess-elephant": elephant,
    "cards-spade": spade,
    "cards-club": club,
    "cards-diamond": diamond,
    "cards-queen": card_queen,
    "cards-jack": card_jack,
    "cards-king": card_king,
    "cards-joker": joker,
}

# One for each kind of slide in the picker: `slideTemplates.ts` in the create page.
SLIDES = {
    "multiple-choice": slide_multiple_choice,
    "true-false": slide_true_false,
    "short-answer": slide_short_answer,
    "slider": slide_slider,
    "pin-answer": slide_pin_answer,
    "ranking": slide_ranking,
    "poll": slide_poll,
    "scale": slide_scale,
    "nps": slide_nps,
    "drop-pin": slide_drop_pin,
    "word-cloud": slide_word_cloud,
    "open-ended": slide_open_ended,
    "brainstorm": slide_brainstorm,
    "info": slide_info,
}


# Heavier on one side, these look off centre in the middle of the box, so they sit a little aside.
ASIDE = {"shapes-triangle": (0, -1), "shapes-lightning": (0.2, 0.8), "shapes-moon": (0.8, -0.8)}


def problems(g, weights=(38, 70)):
    """What in a drawing breaks the rules."""
    a, b, c, d = g.bounds
    found = []
    if min(a, b) < 1.95 or max(c, d) > 22.05:
        found.append(f"outside the safe area: {a:.1f} {b:.1f} {c:.1f} {d:.1f}")
    if max(c - a, d - b) < 19.4 and g.area < 250:
        found.append(f"too small: {max(c - a, d - b):.1f}")

    # Closing by just under a cut fills only gaps narrower than one; opening
    # drops only parts narrower than one. Rounding noise is under 0.12.
    r = CUT * 0.47
    area = lambda h: sum(p.area for p in getattr(h, "geoms", [h]) if p.area > 0.12)
    if area(g.buffer(r, Q).buffer(-r, Q).difference(g)):
        found.append(f"a gap narrower than {CUT}")
    if area(g.difference(g.buffer(-r, Q).buffer(r, Q))):
        found.append(f"a part thinner than {CUT}")

    if abs((a + c) / 2 - 12) > 0.35 or abs((b + d) / 2 - 12) > 0.6:
        found.append(f"off centre: {(a + c) / 2:.2f} {(b + d) / 2:.2f}")
    weight = g.area / 4
    if not weights[0] <= weight <= weights[1]:
        found.append(f"covers {weight:.0f}% of the area")
    return found


def number(hundredths):
    """As short as SVG allows: 10.5, .5, -.25."""
    text = f"{abs(hundredths) / 100:.2f}".rstrip("0").rstrip(".")
    if text.startswith("0."):
        text = text[1:]
    return f"-{text}" if hundredths < 0 else text


def path(g):
    g = g.simplify(0.012)
    d = ""
    for part in getattr(g, "geoms", [g]):
        for ring in (part.exterior, *part.interiors):
            # Whole hundredths, so the relative steps add up exactly.
            points = [(round(x * 100), round(y * 100)) for x, y in ring.coords[:-1]]
            d += f"M{number(points[0][0])} {number(points[0][1])}l"
            steps = [(x1 - x0, y1 - y0) for (x0, y0), (x1, y1) in zip(points, points[1:]) if (x0, y0) != (x1, y1)]
            d += " ".join(f"{number(x)} {number(y)}" for x, y in steps).replace(" -", "-") + "z"
    return d


def svg(g):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
        f'<path fill="currentColor" fill-rule="evenodd" d="{path(g)}"/></svg>\n'
    )


def art():
    """The parts of every slide drawing, for the splash to colour and move one by one."""
    drawings = {}
    for name, draw in SLIDES.items():
        if name in ("multiple-choice", "true-false"):
            continue  # their splash shows the answer symbols the host picked
        drawings[name] = [
            {
                "d": path(part.shape),
                "colour": part.colour,
                "at": [round(part.shape.centroid.x - 12, 1), round(part.shape.centroid.y - 12, 1)],
            }
            | ({"marks": path(part.marks)} if part.marks else {})
            for part in draw()
        ]
    return json.dumps(drawings, separators=(",", ":")) + "\n"


def main():
    failed = False
    drawings = {HERE / f"{name}.svg": (draw(), (38, 70)) for name, draw in SYMBOLS.items()}
    drawings |= {SLIDES_FOLDER / f"{name}.svg": (whole(draw()), (35, 72)) for name, draw in SLIDES.items()}
    for file, (drawing, weights) in drawings.items():
        for problem in problems(drawing, weights):
            failed = True
            print(f"{file.stem}: {problem}")
        if "--check" not in sys.argv:
            file.write_text(svg(translate(drawing, *ASIDE.get(file.stem, (0, 0)))))
    if "--check" not in sys.argv:
        (SLIDES_FOLDER / "slideArt.json").write_text(art())
    if failed:
        sys.exit(1)
    print(f"All {len(drawings)} symbols follow the rules.")


if __name__ == "__main__":
    main()
