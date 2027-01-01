# Icons

The site's own icons, for everything but the [answer symbols and slide drawings](../symbols/README.md).
Import one by its name: `import Bin from '~icons/ui/bin'`. `draw.py` writes them
beside itself; edit the drawing there, not the SVG. Its first lines say how to run it.
`bold`, `browser`, `dumbbell`, `grip` and `root` have no recipe yet: those were drawn by hand.

An icon is named after what it shows. Each means one thing: the cup is always points, the pencil
drawing a line is always a new quiz, the mug is always donating. No two rows of a list share an icon: questions in random
order are crossing arrows, answers are tiles trading places, random teams are a die.

**In one line: solid blocks, parted by a cut.** It is the hand of the question-type symbols (`slides`) and the
answer symbols, carried over to everything else.

## Two details that make them Fuiz's
1. **The loose bar.** Things that stand, close or land have a separate bar, parted from the body by the cut: the lid
   of the bin, the tray of download, the foot of the screen, the base of the cup, the shelf of the library, the
   button of the stopwatch, the rim of the flask. It comes from the feet of the chess symbols and the slide symbol.
2. **The cut.** Where two parts meet or overlap, there is no outline: the back part is cut away around the front
   part, always equally wide. Copy, folder, people, chat, questions and masks all work this way.

## Grid
| | units of 24 |
|---|---|
| Canvas | 24 x 24, always |
| Drawing area | 2 to 22. Points, tips and very wide icons may reach 1 or 23 |
| Disc | 20 across |
| Square | 18 (3 to 21), since it weighs more than a disc of the same width |
| Lying block | 20 x 14 to 17 |
| Standing block | 14 to 16 x 20 |
| Triangle | about 21 wide, so it weighs as much as the disc |

Edges sit on whole or half units, so 24 and 48 px are crisp or evenly soft on both sides. No drawing can be crisp at
20 px *and* 24 px, and the site mostly uses sizes between (16.5, 18.7, 19.2, 21.6 px...). Hence big shapes, not hairlines.

## Measures
| | units |
|---|---|
| The cut between parts (`GAP`) | 1.5 |
| Detail cut into a block | 1.5 to 2.3; a sign that carries the meaning (tick, !) at least 1.9 |
| Arm standing alone: plus, arrow shaft, undo (`BAR`) | 3 |
| Chevrons, which only assist | 2.9, in a smaller drawing |
| Secondary arm: sound waves, sun rays, shackle | 2.2 to 2.7 |
| Loose bar | 2.6 high (2.2 to 3) |
| Smallest hole | 1.2 radius (1 for a decoration nobody needs) |
| Corners of blocks | 1.6 |
| Corners of bars and points | 0.8 |
| Inner corners | 0.35 to 0.5 |

- **Ends** are flat with soft corners, like Poppins. Never fully round, never sharp.
- **Angles**: 45 degrees first. Slight tilt only where the thing itself tilts (clapperboard, leaning book, broken picture).
- **Perspective**: none. Straight from the front or the side.
- **Arrowheads** are solid triangles, as in the ranking symbol. Chevrons are for opening and stepping, never for moving.
- **Outlined shapes** only where the outline *is* the meaning: rectangle, ellipse and free shape on a picture, the magnifier,
  the empty hourglass, the phone's screen.

## Pairs
- The part that stays, stays on the same spot, so nothing jumps: speaker, lock body, hourglass frame, sheet.
- **Off** is a bar from top left to bottom right, 2.4 wide, with the cut on its lower left only (eye, cloud). Cut on
  both sides, too little of the thing is left to know it by.
- **Muted** is the exception: the waves give way to a cross. A bar through the speaker eats it at 16 px.
- **Unlocked**: the shackle swings open on its right foot.
- Never tell two states apart by colour, or by filled against outlined.

## Making them equal to the eye
- Blur them side by side: no icon may stand out as a dark spot or a pale one.
- Centre the outline box. Play leans right by about one unit on purpose; the unlocked shackle hangs out on its own.
- A cut on a dark ground looks wider. If it is good on white at 16 px, it is good on navy.
- If an icon needs more than about four parts at 16 px, cuts included, choose another picture. Never draw one below 16 px.

## Drawing a new one
1. Say what it means in one word. If an icon for that word exists, use it (points is always the cup).
2. Find the thing, seen from the front. Fill it. Then ask what must be cut to recognise it, and cut only that.
3. Does it stand, close or land? Give it the loose bar.
4. Write the recipe in `draw.py` with `block`, `disc`, `line`, `foot`, `part(back, front)`, and run it. Each file
   comes out as one path with `currentColor`, no strokes, masks, ids or transforms.
5. Look at it at 16, 20 and 24 px on off-white, navy and a red tile, between two neighbours, and blurred.

## Mirroring
Left and right partners are exact mirrors (undo/redo, chevrons), so the site's `scaleX(-1)` for right-to-left
languages keeps working. Do not mirror signs with writing: question mark, numbers, languages, music, the tick.
