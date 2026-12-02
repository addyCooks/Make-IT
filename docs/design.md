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

## Colourful shapes (Phase 15)

New rectangles, diamonds and ellipses get a random pastel fill (the six colours of `src/lib/style/palette.ts`), and
`pickPastel` never gives the same colour twice in a row. Arrows, lines, pen strokes and text have no fill, so they stay
as they were. The fill style is the one used last (solid unless somebody picked hatching), so a filled shape can be picked
by clicking inside it.

- **The setting.** `randomFill` in the UI store is on at the start. Choosing any background in the style panel (a pastel,
  grey, white or "none") switches it off, and the next shapes take that colour. The rainbow **Random** swatch at the end of
  the Background row switches it back on; with shapes selected it also gives each of them a new pastel of its own, as one
  undo step (`applyRandomFill` in `src/store/styleActions.ts`). It is not saved with the board: a reload starts random again.
- **The palette.** The Background row is "none", the six pastels, a warm grey and white (`BACKGROUND_COLORS` in
  `src/lib/style/options.ts`), plus the Random swatch.
- **Dark theme.** `themeFill` (in `src/lib/style/theme.ts`) draws a background in the dark theme. White and greys flip like
  ink, but a real colour keeps its hue and saturation and is drawn at one even dark brightness, so every pastel stays
  colourful and light ink on top stays readable (contrast 4.5 or more). It is used by the canvas, the SVG export and the
  panel's swatches. Flipping the lightness, as ink does, had turned the pastels into muddy brown and maroon.

## Sticky notes (Phase 16)

A coloured note with words on it, from the **Sticky note** tool (key `9` or `N`). Clicking with the tool starts a new note
centred on the click, in a random pastel (`noteLook` in `src/lib/style/notes.ts`: random while the random colours are on, the
chosen colour otherwise, yellow if that colour is no pastel) and with a random tilt of 0.5 to 3 degrees (`randomTilt`). The note
is made only when the editor closes with words in it (`finishNoteEdit` in `src/lib/tools/note.ts`, the same rules as text), so
making a note with its words is one undo step. Double-clicking a note, or clicking it with the text or note tool, edits it;
taking out all the words deletes it.

- **The element.** `StickyElement` (`src/lib/elements/types.ts`) has `text`, `fontFamily`, its paper colour in
  `backgroundColor` and its tilt in `angle`, so moving, resizing, turning, grouping, copying, saving and sharing all work with
  the code that already exists. A new note is a 180 by 180 square (`NOTE_SIZE`). No font size is stored: the words are fitted to
  the paper when it is drawn.
- **Fitting the words.** `src/lib/render/noteText.ts` is plain maths on measured widths: it wraps the words to the paper inside
  its padding and chooses the biggest letters from 26 down to 12 that fit; past that the lines that fit are kept and the last
  one ends in "…". The canvas, the SVG export and the note editor all use it, so they put every word in the same place. The
  canvas keeps the result per element version, like the other cached drawings.
- **The look.** `src/lib/render/notePaint.ts` paints the paper (rounded corners, a soft shadow made by the canvas's own shadow)
  and the words from the top left. The colours are the same in both themes, like paper on a dark desk: the pastel as it is and
  the dark note ink (`noteInk` turns the ink white on paper too dark for it). The SVG export stacks two faint shapes for the
  shadow, because a blurred shadow does not look the same in every program that opens an SVG.
- **The editor.** `NoteEditor` shows the note's own paper, tilt and shadow over the canvas with a text field on it, and the
  letters shrink as you type, as the canvas will draw them.
- **The style panel.** For notes it offers the six pastels and Random (no "none"), the font and the opacity, and the swatches
  are not darkened in the dark theme. A note never becomes see-through: `styleChanges` ignores "none" for it.
- **Elsewhere.** Arrows can stick to notes. The branch compare calls them "Sticky note". The AI interviewer's board text lists a
  note among the notes (never as the label of a box or an arrow), or as a component when an arrow points at it.

## What comes next

Phase 17 motion (all of it switched off for people who ask for less motion; notes and shapes will pop in), 18 polish and
shipping.
