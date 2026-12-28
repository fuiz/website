# Symbols

`draw.py` draws two families from the same few building blocks: the **answer symbols**, one per
answer, in sets the host picks from, and the **slide drawings**, one per kind of slide. It writes
the icons to `src/lib/assets/icons`. Edit the drawing here, not the SVG:

```sh
uv run scripts/symbols/draw.py
```

## The rules

`draw.py` refuses to pass a symbol that breaks the ones marked ✓.

- **Box** ✓: 24 units, with 2 kept clear on every side. The longer side is 20.
- **Gaps and marks** ✓: 1.5 wide, always. No solid part is thinner than that either, so nothing
  fills in or drops out on a phone.
- **Corners**: two radii only, 1.5 on parts at least 8 both ways and 0.75 on the rest.
- **Weight** ✓: the drawing covers about 40–70% of the box, so none looks louder than another.
- **Gaps mean depth**: leave one only where a part sits in front of another. Parts that grow from
  each other join.
- **Balanced, not symmetrical**: a drawing may lean, by 20 or 45°.
- **Marks are real**: seeds, ribs, an eye. No shine and no decoration.
- **Shared parts**: one leaf curve, one base under the chess pieces, one band under the hats.

## Choosing an answer symbol

- People say them aloud, so each needs a name nobody confuses with another in its set.
- A phone often shows only the symbol and its colour, so the outline has to be enough.
- The first four come up most: most questions have four answers or fewer.
- Where a thing has a colour, put it on that colour: red, blue, green, orange, maroon, teal,
  violet, dark grey.

## Slide drawings

One drawing does two jobs. The splash before a question shows it large, in colour, its parts
flying in; the add-slide picker and the thumbnails show it small, in one colour. Both come out of
the same function, so they can't drift apart. The splash's copy is
`src/lib/question-types/announcement/slideArt.json`.

- **Show what players will do or see**, in the game's own pieces: answer tiles, bars, a pin. No
  scenery: a background that isn't part of the question only gives people something to misread.
- **One idea, six parts or so.** It has to read at 20 pixels.
- **Two types never share a drawing.** Where two are close, change the thing that sets them
  apart: one pin on a target has a right spot, three loose pins don't.
- **Colours are the answer colours**, in answer order when the parts are answers. Whatever isn't
  the point (an empty field, a handle, a base) is `"quiet"`.
- **Every part stands on the same edge** as the game's buttons. No shadows, outlines or shine.
- **No letters or numbers**: they'd need translating.

Multiple choice and true or false are icons only. Their splash is four answer tiles with the
symbols the host picked.

For actions such as add, delete and share, use Material Symbols, outlined where there's a choice.
