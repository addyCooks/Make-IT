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
features), `ConnectorSection` (the AI connector: the address to paste, with a Copy button in `ConnectorAddress`, three
steps and the ten tools), `AlsoCards` (twelve pastel cards, going round the six colours twice), and `CallToAction` and
`LandingFooter`. Every word, link and decoration (its colour, side, tilt and whether a phone shows it) is in `content.ts`
and `connectorContent.ts`, which have their own tests; the connector's tool list is checked against the connector's real
tools, so the page cannot say "ten tools" when there are eleven. The connector address is the page's own address plus
`/mcp`, so a copy of Make IT on another website shows its own address. The decorations are only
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

## Motion (Phase 17)

Things ease, pop and float instead of jumping, and **none of it moves for someone who asked their device for less motion**
(the system setting `prefers-reduced-motion`). One place decides each kind:

- **The rule that switches it off.** The last block of `src/app/globals.css` says, for `prefers-reduced-motion: reduce`, that
  every animation and every transition is `none !important`. Everything that moves is a CSS class or transition, so that one
  rule covers all of it, including pieces added later. The board's own animation (below) asks the same question
  (`prefersReducedMotion` in `src/lib/motion/reduced.ts`) and does nothing. The end-to-end tests run with reduced motion on,
  so that nothing is ever caught half-way; `e2e/motion.spec.ts` switches it on and off for itself.
- **Tokens.** `--motion-fast` (150 ms, colour changes), `--motion-base` (220 ms, things arriving) and `--motion-slow`
  (520 ms, the landing page), and the curve `--ease-out`.
- **Buttons and links.** A base rule eases colours, borders, shadows and opacity, and a pressed button (and menu item, and the
  landing pills through `motion-press`) sinks to 96 %.
- **Things that arrive.** `motion-fade` (the dark layer behind a dialog, the toolbar), `motion-pop` (dialogs, menus, a new
  note's paper in its editor), `motion-slide-down` (the toast, the landing top bar), `motion-slide-in` (the code, interview
  and style panels) and `motion-rise` (the landing headline, one piece after another with `--motion-delay`). They are
  "from" animations that play when the thing is first drawn and animate only `transform` and `opacity`, so they never fight
  Tailwind's `translate`, `rotate` and `scale` properties. Leaving has no animation (the piece simply goes).
- **Changing theme.** `fadeTheme` (`src/lib/style/themeFade.ts`) puts the class `theme-fading` on the page for 400 ms around
  the switch; while it is there every colour, border and shadow eases to its new value, and the canvas fades up from 55 %. The
  class is gone the rest of the time so ordinary changes are not slowed down.
- **Shapes and notes on the board.** `createAppearTracker` (`src/lib/motion/appear.ts`) notices which elements are new since the
  last draw. A new note or text **pops** (from 60 % and see-through, past 100 %, back to 100 %, 280 ms); a new box, diamond or
  ellipse **settles** (from 105 % to 100 %, 200 ms); strokes and lines do not animate. The canvas draws the element scaled
  about its middle (`appear` in `RenderOptions`) and asks for another frame only while something is arriving, so an idle
  board still uses no processor time (`data-animating` on the canvas shows whether one is). Nothing animates for what was
  already on the board, for more than three elements arriving at once (opening a board, a big paste, someone else's whole
  board), or for a note or text the person has just typed, which was on screen in its editor a moment ago.
- **The landing page.** The headline, text and buttons rise one after another; the floating shapes pop in and then bob, each at
  its own pace (`motion-float` with a different duration and a negative start delay per shape, so they never move in step);
  the cards and the closing panel fade up as they scroll into view (`motion-reveal`, a scroll-driven animation, where the
  browser supports it) and the feature cards, the small cards and the buttons lift a little under the pointer.

## Phones and readability (Phase 18)

- **Phone widths.** `e2e/phone.spec.ts` opens the board at 320, 360 and 390 px wide and checks that every button is on the
  screen, at least 36 px each way, not covered and not on top of another, that the toolbar does not scroll sideways, and that
  the landing page, "My boards", "My interviews" and an invite page do not scroll sideways. Ten 36 px tools do not fit in less
  than about 380 px, so below 400 px the toolbar is a grid of two rows of five (`Toolbar.tsx`); a viewer's two tools stay in
  one row.
- **Contrast.** `e2e/contrast.spec.ts` goes through the main screens in both themes (the landing page, the board with the style
  panel, a note, the menu, the shortcuts, the code panel, the interview start screen and the running interview, the export
  dialog, the branches menu, "My boards" and "My interviews" signed out). For every piece of visible text it takes the colour
  the browser draws it in and mixes the see-through layers behind it down to one colour, then needs 4.5 : 1 (3 : 1 for large
  text). Hidden and decorative things are skipped, and so are disabled controls, which the WCAG rules exempt. It found the
  grey shortcut number on the chosen tool in the light theme (now dark indigo) and sixteen grey texts that had no dark-theme
  colour (they now use `dark:text-zinc-400`). When a new grey text is added, give it a dark colour too.
- **The landing pictures.** The three animations and their still posters in `public/landing/` were taken again with the new
  look (`npm run media:capture`, then `python scripts/media/make_gifs.py`).

## My boards wears the landing page's look

"My boards" (`BoardsDashboard`) was plain grey rows and small rectangular buttons; it now looks like a sibling of the landing
page, not a copy. It has the same floating pill bar (`DashboardBar`: the logo, who is signed in, Sign out and a pill-shaped
"New board"), the dotted page (`.bg-dots`, as its own layer), a big heading with an indigo accent and a pastel count tag, a
welcome line, and the two quiet links (the board on this computer, the practice interviews) as outlined pills. Each board
(`BoardCard`) is a white rounded card with a pastel role tag (owner purple, editor blue, viewer yellow), arrives with a short
stagger and lifts under the pointer (both only when motion is allowed). While the boards load the loading animation shows (see
"One loading animation" below), and with no boards there is a friendly card with floating shapes and a "Make your first board"
button (`DashboardStates`). The words and colours that depend on the data are small pure functions in
`src/lib/boards/dashboardLook.ts` (with tests). `e2e/dashboard-look.spec.ts` checks the look in a real browser (bar, dots,
heading size, pill buttons, pastel tag, the lift, the empty state, and no sideways scrolling on a phone);
`e2e/contrast.spec.ts` now also checks the signed-in page in both themes.

## My practice interviews and the sign-in card wear it too

"My practice interviews" (`InterviewsPage`) was the same plain grey page. It now uses the same pieces: the shared floating bar
(`AppBar`, which `DashboardBar` is built on; it has a "My boards" pill), the dotted page, a big heading with an indigo accent
and a pastel count tag ("No interviews yet", "1 interview", "3 interviews"), and white rounded cards. Each saved interview
(`InterviewCard`) shows its topic, date, length and a score tag that is green from 7 up, yellow from 4 and pink below; the chosen
one opens as a rounded detail card (`SavedInterviewView`) with the chat in bubbles and pill buttons. With none saved there is a
card with floating shapes and a "Start a practice interview" button (`InterviewsStates`). The words and colours that depend on the
data are in `src/lib/interviews/interviewsLook.ts` (with tests); `e2e/interviews-look.spec.ts` checks it in a real browser, on a
phone too.

The sign-in page and the connector's Allow page have their own section below. The small error pages (an invite that did not
work, a sign-in that did not finish) keep their plainer look.

## The sign-in page and the connector's Allow page

Both were small old-style cards on a grey page. They now follow the landing page. **The sign-in page** (`SignInScreen`, shown by
`AuthGate` on "My boards", "My practice interviews", a board link, an invite link) has the floating bar (`AuthBar`) with a "Back to the
board" pill, the dotted page, a pastel "Your Make IT account" tag, a big heading that says what the person is signing in for (its
last word in indigo), four pastel tags for what an account gives, and a white rounded card (`SignInPanel`) with pill buttons
for the providers and a dashed "Keep drawing without an account" pill. **The Allow page** (`ConsentScreen`, `ConsentCard`) is a
white card on the same dotted page: who is asking (a pastel pill with the app's first letter), who is signed in, the question
in a big heading, two panels ("It will be able to" with green ticks and "It will not be able to" with pink crosses), a yellow note
that says where the person is sent back to, and pill buttons Allow and Deny. The words of the two lists are in
`src/lib/oauth/permissions.ts` with a test that keeps the promise (it can never delete, invite or change who can see a board).

**Only providers that are switched on.** The sign-in page asks Supabase's public settings (`/auth/v1/settings`, read by
`src/lib/supabase/settings.ts`, parsed by `src/lib/auth/providers.ts`) which of GitHub and Google are on and shows only those, so
Google has no button (and nobody lands on Supabase's raw "provider is not enabled" error page) until it is switched on in
Supabase; it then appears by itself. If the settings can not be read, both buttons are shown, as before. A provider error that
does come back is shown in plain words (`friendlySignInError`). `e2e/auth-look.spec.ts` checks the look (and a phone) and the
providers; `e2e/contrast.spec.ts` also checks the Allow page in both themes.

## One loading animation

Every place that used to say "Loading…" now shows one animation, `public/loader.json` (an After Effects export: a shape that
changes from a square to a triangle to a hexagon as it travels along). It is played by **lottie-web** (the light build, the SVG
renderer; the only new dependency), which is fetched only when a loader is shown.

- **`Loader`** (`src/components/loader/Loader.tsx`) is the animation with a name for a screen reader (`role="status"`, the
  words are visually hidden unless `showLabel` is set); sizes `sm`, `md` and `lg`. **`LoadingScreen`** is a whole page of it, used
  while a board is opening, an invite is being joined, a sign-in is being checked and by the sign-in gate; it needs no
  browser-only code, so the server pages use it as their `Suspense` fallback.
- It is used for: "My boards" and "My practice interviews" (the list and a single interview opening), a saved board opening,
  joining a board, the sign-in check and the sign-in redirect, the connector's consent page, the people list in the share window,
  the merge window, "the interviewer is thinking" and "scoring your interview" (these two keep a visible caption).
- The animation only moves along a low band in the middle of its 400 x 400 drawing, so the loader shows just that band
  (`LOADER_VIEW_BOX` in `src/lib/style/loader.ts`) and the shapes come out a readable size.
- For somebody whose device is set to "reduce motion" the animation stands still on one frame (`stillFrame`; the page's
  global reduce-motion rule cannot stop a script-driven animation, so the `Loader` does it itself and says so with
  `data-animating`). Until the player has loaded (or if it can not), a small pulsing dot stands in.
- Buttons that say "Saving…", "Creating…" or "Deleting…", the connection badge and the save status are not loading screens, so
  they keep their words.
- `public/loader.json` is listed in `.prettierignore` so the exported file stays exactly as it was made. Pure helpers (size, still
  frame, the window, the file's shape) are tested in `src/lib/style/loader.test.ts`; `e2e/loader.spec.ts` checks it in a real
  browser with the database slowed down.

## The board on every screen (4 December 2026)

`e2e/screens.spec.ts` (with `e2e/support/screens.ts`) opens the app at 11 screens: four phones, two phones on their side,
a tablet upright and on its side, two laptops and a 1920 px monitor. On each it opens the whole board in turn (the style
panel, the code panel, the interview panel, the main menu and the branches menu over an open interview panel, the three
dialogs, and the top row after Share) and checks that everything is on the screen, nothing is cut off, the side panels
cover none of the drawing tools, every menu item can be pressed, and the page never scrolls. It also checks the landing
page's top bar and the top bar of a saved board. The first run of it found these, now fixed:

- **A menu went behind a panel.** The row of buttons along the top was below the code and interview panels, so a menu opened
  over one of them was half hidden (on a phone Export and the shortcuts could not be pressed). The row is now `z-30`, the
  panels `z-20`.
- **The branches menu ran off a phone.** It hung from its button, which is not at the left edge. Below 640 px it is fixed to the
  left edge; both menus now scroll when the screen is shorter than they are.
- **The code, interview and style panels covered the tools.** Below 1280 px the toolbar is at the bottom, and the panels came
  down to 64 px from the bottom, over its right end. Now they stop 112 px from the bottom (144 px on a phone under 400 px wide,
  where the toolbar is two rows); from 1280 px the toolbar is at the top and they come down as before.
- **Sharing on a 320 px phone.** The people, the connection badge, Leave and Sign in did not fit one row, so "Sign in" wrapped
  and ran off the screen. Under 400 px the badge is just its dot (its word stays for screen readers), the buttons do not wrap,
  and the row wraps if it still does not fit. The interview clock loses its icon under 360 px.

Not covered: phones narrower than 320 px or shorter than 360 px (a phone on its side that small is rare), and screens over
1920 px, where the buttons simply stay the same size.

## The privacy page (4 December 2026)

`/privacy` has the sign-in page's look: the dotted background and floating bar, a pastel "Last updated" tag, a big heading with an
indigo accent ("Your privacy at Make IT"), a pale indigo card with the short version, the sections as small pills to jump to, and
then one white card per section with a pastel number (the six pastel colours go round, in the dark ink the notes use). The text
is one column 48 rem wide so lines stay easy to read, and long addresses wrap instead of pushing the page sideways at 320 px.
The words are not in the markup: `privacyContent.ts` holds them, a unit test checks that they say what the code does (what the AI
is sent, what is stored, how to delete it), and the contrast test reads the page in both themes. It is linked from the footer of
the home page and from a small line under the sign-in card.

## What comes next

Nothing is planned. The design refresh (Phases 13 to 18) is finished; see "Known issues" in docs/PROGRESS.md for what is left.
