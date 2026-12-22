# CLAUDE.md

Portfolio site for Besik Meskhia ("Jormungandr"). Vite + React 19 + TypeScript + Sass CSS modules, deployed to GitHub Pages by `.github/workflows/deploy.yml`.

## Commands

- `npm run dev`: dev server on port 5173
- `npm run build`: `tsc -b` then `vite build`. Run it before calling work done.
- `npm run lint` / `npm run format`

## Layout

- Composition modelled on jkane.co: a left column of profile cards (`src/components/sidebar/`) and a right panel of detail sections (`src/components/panel/`). Above 1000px both columns scroll independently; below that the page stacks and scrolls normally.
- Content is data, not markup: `src/data/*.ts`. Components never hard-code user-facing copy.
- i18n: every string is `Localized` (`{ en, ka }`). Use `useI18n()` for `t(key)` (UI labels in `src/i18n/strings.ts`) and `l(value)` (data). Georgian is proofread by the owner, so flag new Georgian text for review.

## Styling rules

- Theme: ASCII space, dark only. References: The Monospace Web (ruled boxes, one mono font), Orbital Reach (framed planet, corner ticks). No neon, no fake telemetry text.
- `src/styles/_tokens.scss` is auto-injected into every SCSS file; it must not emit CSS. Colours are CSS custom properties in `src/styles/global.scss`.
- Palette: near-black `--space` `#060a11` plus the rsschool-cv colours: slate `#3b4e51`, sage `#8aa3a6`, ice `#e9f1f2`, ember `#e67e22`. Ember marks the active state; never use it for body text (use `--link`). Components use role variables (`--surface`, `--ink`, `--line`, …).
- Cards are square ruled frames: `card`, `corner-ticks` and `frame-title` (title set into the top border). No border radius.
- Fonts: JetBrains Mono for everything, Noto Sans Georgian as the Georgian fallback, Noto Sans Runic for runes.
- Scene (`src/scene/`): `renderer.ts` draws the planet, serpent ring and stars on one character grid and repaints only changed cells; `AsciiScene.tsx` places the planet so the layout leaves it visible. Keep the scene lazy-loaded and on its own layer, and re-check scroll speed after touching it.
- Worlds: `surfaces.ts` defines planet surfaces by kind (giant, living, star, rock, ice); `worlds.ts` maps sections, categories and projects to them. `Panel.tsx` calls `travelTo()` and the scene dissolves to the new world. Surfaces are baked a few ms per frame; never bake one in a single go, it stalls scrolling.
- Small canvases in the panel share glyph atlases (`sharedAtlas.ts`): project planets (`smallPlanet.ts`, shown when a project has no `image`) and the timeline serpent (`spine.ts`), which repaints only the rows its head moved through.
- `src/scene/rasterize.ts` turns any drawing into characters: section titles (`AsciiTitle`) and the avatar (`AsciiSerpent`).
- Artwork: the logo, avatar and icon use the owner's traced serpent (`src/assets/serpent.svg`). The scene's serpent is computed, not drawn. Don't draw new serpent or logo art; the owner rejected hand-drawn, cartoonish versions.
- Motion: interface animations ignore `prefers-reduced-motion` on purpose (owner's call, `MotionConfig reducedMotion="never"`). Automatic, non-interactive motion (avatar entrance spin) and smooth scrolling still honour it. The scene always moves.
- Brand icons: add named imports to `src/lib/brandIcons.ts` (keeps the bundle tree-shaken).
