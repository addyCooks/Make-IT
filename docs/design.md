# The look of Make IT

The design refresh started on 2 December 2026 (Phases 13 to 18 in `docs/PROGRESS.md`). The mood comes from three pictures
the owner chose: two landing pages and a whiteboard app. They have a soft light page with a dotted background, a huge bold
headline with a few blue words, floating colourful shapes and sticky notes, white rounded cards with soft shadows, and pill
buttons. They are inspiration only: no text, logo or artwork is copied from them.

## How it is built: change a token, the whole app follows

Components use plain Tailwind classes (`bg-white`, `text-zinc-600`, `rounded-xl`, `shadow-sm`). The look is set once, in
`src/app/globals.css`, by replacing what those classes mean:

| Token                                                 | What it does                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `--background` / `--foreground`                       | The page (the board's paper) and the main text, for light and dark                       |
| `--color-zinc-50` ... `--color-zinc-950`              | A warm grey scale. It replaces Tailwind's cool zinc, so every `zinc-*` class turns warm  |
| `--radius-md`, `-lg`, `-xl`, `-2xl`                   | Rounder corners at every size (cards and panels are 1rem)                                |
| `--shadow-sm`, `-md`, `-lg`                           | Soft, layered shadows                                                                    |
| `--pastel-yellow` ... `--pastel-orange`, `--note-ink` | The pastel colours and the ink written on them (same list as `src/lib/style/palette.ts`) |

Rules: use the grey scale and the radius and shadow classes, never a one-off hex colour in a component. The brand colour
stays indigo (`indigo-*`), the colour of the logo. The accent colours of the logo (amber) and the pastels are for
decoration.

The dark paper stays `#121212`: it is what white turns into in the dark theme (`src/lib/style/theme.ts`), so exports and
branch pictures match the screen. Exports keep a white paper.

## Checks

- `src/app/designTokens.test.ts` keeps the tokens honest: readable text (WCAG contrast), a grey scale that steps evenly,
  round corners, soft shadows, and CSS pastels that match the code's palette.
- `src/lib/a11y/contrast.ts` measures contrast; `e2e/look.spec.ts` checks the look in a real browser.

## The landing page (Phase 14)

`src/app/page.tsx` only puts the pieces in `src/components/landing/` together: `LandingNav` (the floating top bar), `Hero`
(the headline on a dotted page, with `DecorItem`s: pastel shapes and sticky notes), `FeatureCard` (the three standout
features), `AlsoCards` (six pastel cards), and `CallToAction` and `LandingFooter`. Every word, link and decoration (its
colour, side, tilt and whether a phone shows it) is in `content.ts`, which has its own tests. The decorations are only
decoration: hidden from screen readers and from the mouse, and they stay beside the headline, never on top of it. The
dotted page is the `.bg-dots` layer in `globals.css`; it is its own layer so that fading it out does not fade the notes.

## What comes next

Phase 15 colourful shapes, 16 sticky notes, 17 motion (all of it switched off for people who ask for
less motion), 18 polish and shipping.
