# Design

What Fuiz looks like everywhere: on the website and in the apps.

| | |
| --- | --- |
| [`look.json`](look.json) | The colours, and which symbols the host can choose from |
| [`symbols`](symbols/) | The symbols on the answers |
| [`slides`](slides/) | A drawing for each kind of slide |
| [`icons`](icons/) | Every other icon |
| [`logo`](logo/) | The logo |

The symbols, slides and icons are drawn by the `draw.py` in `symbols` and in `icons`, so change a
drawing there and not in its SVG.

What they say is in [`messages`](../messages/).

## Colours

- **The answers** have eight colours, each with the edge it stands on. On a dark page the darkest
  four get an edge lighter than their face, as a darker one is lost there.
- **Correct and incorrect** are blue and orange, not green and red: that is the pair red-green
  colour blindness collapses, and here the colour is often all that separates the two. These are
  the Okabe-Ito blue and vermillion, which stay distinct for everyone.

Only what every app needs is in `look.json`. The colour of a page or of a menu is up to each, as it
should fit in with the system the app is on.
