# Asset manifest

The 2026-11 redesign draws the product screens in HTML (`src/site/mock/*`), so there are no screenshot images.
Fonts are self-hosted through `@fontsource` packages (Geist, Geist Mono, Sora), imported in `src/styles/global.css`.
The original Webflow assets (old screenshots, DM Sans, Font Awesome) were removed in the redesign; they remain in git history.

## Client logos — `src/assets/logos/` (7 clients)
| file | client |
|---|---|
| garic.webp | Garić |
| animago.webp | Animago d.o.o |
| lust-transporti.webp | Lust Transporti d.o.o |
| transporti-sokol.webp | Transporti Sokol |
| vukelja-transporti.webp | Vukelja Transporti |
| samec-transporti.webp | Šamec Transporti d.o.o. (samec-transporti.hr; source is 173×78, only size published) |
| auto-cavelj.webp | Auto Čavelj (autocavelj.com) |

## Brand — `src/assets/brand/`
logomark.svg: the Cargo Navis cube (light-background colours), used inline by `site/ui/Logo.astro` and the app mocks.
On a white tile the cube is 58% of the tile width; on small tiles (≤ 32px) 62%.

## Icons — `public/`
favicon.svg (switches the tile border off in dark mode), favicon.ico (16/32/48), apple-touch-icon.png (180, opaque),
icon-512.png (rounded tile; the Organization logo in the structured data). No web manifest: the marketing site is not a
PWA (only the web app is).
Generated from the brand kit; regenerate rather than editing by hand.
