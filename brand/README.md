# Cargo Navis brand kit

## Primary logo
The cube on a white rounded tile, with "Cargo Navis" beside it (Sora 700, letter spacing −2.5%).

| | |
|---|---|
| Tile | 2.9× the cap height of the text, corner radius 33% of the tile |
| Cube in the tile | 58% of the tile width; 62% on tiles ≤ 32px (favicon, small app tiles) |
| Gap from tile to text | ≈ 1× cap height |
| On teal / dark | white tile, white text |
| On light | white tile + 1px border (#D5DBDB / site border), text #255859 |

## Colours
| | |
|---|---|
| Cube, top + left | #4AB5B3 |
| Cube, right (light backgrounds) | #255859 |
| Cube, right (dark backgrounds, no tile) | #A0E7E4 |
| Text on light | #255859 |
| Site teal (backgrounds) | #0B5560 |

## Folders
- `svg/`: masters. `logo-horizontal-on-{dark,light}.svg`, `logo-stacked-on-{dark,light}.svg`, `logomark*.svg` (plain cube, cube for dark backgrounds, one-colour dark and white, tile with and without a border), `wordmark*.svg`. All text is outlined, so no font is needed.
  - `svg/no-tile/`: the earlier tile-less lockups (cube next to the text), for print or one-colour use.
- `png/`: the same logos at 480, 960 and 1920px wide, and the logomark and tile at 256, 512 and 1024px.
- `social/`: profile pictures (white with the cube, or teal with the white tile), 1024px. Both are safe for a circular crop.
- `email/`: logo for an email signature (shown 40px tall, exported at 2×).

The site's own icons (favicon.svg, favicon.ico, apple-touch-icon.png, icon-512.png) live in `public/`, and the cube the site renders inline is `src/assets/brand/logomark.svg`. This folder is not deployed.
