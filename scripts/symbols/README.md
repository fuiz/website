# Answer symbols

Every answer has a colour and a symbol, and the host picks which set of symbols a game uses.
`draw.py` draws them all from the same few building blocks and writes them to
`src/lib/assets/icons`. Edit the drawing here, not the SVG:

```sh
uv run scripts/symbols/draw.py
```

## The rules

`draw.py` refuses to pass a symbol that breaks the ones marked ✓.

- **Box** ✓: 24 units, with 2 kept clear on every side. The longer side is 20.
- **Gaps and marks** ✓: 1.5 wide, always. No solid part is thinner than that either, so nothing
  fills in or drops out on a phone.
- **Corners**: two radii only, 1.5 on parts at least 8 both ways and 0.75 on the rest.
- **Weight** ✓: white covers about 40–70% of the box, so no answer looks louder than another.
- **Gaps mean depth**: leave one only where a part sits in front of another. Parts that grow from
  each other join.
- **Balanced, not symmetrical**: a drawing may lean, by 20 or 45°.
- **Marks are real**: seeds, ribs, an eye. No shine and no decoration.
- **Shared parts**: one leaf curve, one base under the chess pieces, one band under the hats.

## Choosing a symbol

- People say them aloud, so each needs a name nobody confuses with another in its set.
- A phone often shows only the symbol and its colour, so the outline has to be enough.
- The first four come up most: most questions have four answers or fewer.
- Where a thing has a colour, put it on that colour: red, blue, green, orange, maroon, teal,
  violet, dark grey.
