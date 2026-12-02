# Excalidraw behaviour notes

Written for Make IT (Phase 0). **Method:** I used the live site (excalidraw.com) as a normal user on
2026-11-25: I clicked through the menus, read its built-in Help dialog, and drew a few shapes. I did
**not** read or copy any of its source code (see the golden rule in `CLAUDE.md`).

How to read this file:

- **Observed** = I saw it happen on the live site.
- **Help dialog** = listed in Excalidraw's own keyboard-shortcut dialog (opened with `?`).
- **Not re-checked** = general behaviour I know of but did not test today. Check it when you build it.

Excalidraw is a moving target (new tools such as AI features appear often), so treat this as a
snapshot, not a spec.

## 1. Screen layout (observed)

- **Top centre:** one rounded toolbar with all the drawing tools.
- **Top left:** a menu (hamburger) button. **Top right:** a purple Share button and a sidebar toggle.
- **Left:** a small "properties" island. With a shape selected it shows stroke colour, background
  colour, a sliders button (opens the full style panel), duplicate, delete and a "..." menu.
- **Bottom left:** zoom level (`100%`) with a mini-map button, then undo and redo buttons.
- **Bottom right:** a help button.
- A grey hint line appears under the toolbar, for example "Enter to add text, Ctrl+Up/Down to create
  a flowchart" when a shape is selected.
- The compact left island is what I saw in a small window. A wide window shows the same options in a
  bigger panel.

## 2. Tools (observed from the live toolbar)

| Tool              | Keys       | Notes                                                                                                                                                                                 |
| ----------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lock tool         | `Q`        | "Keep selected tool active after drawing"                                                                                                                                             |
| Hand (pan)        | `H`        | Drag to move the canvas                                                                                                                                                               |
| Selection         | `V` or `1` | Default tool                                                                                                                                                                          |
| Rectangle         | `R` or `2` | Round corners by default; hand-drawn wobble                                                                                                                                           |
| Diamond           | `D` or `3` |                                                                                                                                                                                       |
| Ellipse           | `O` or `4` |                                                                                                                                                                                       |
| Arrow             | `A` or `5` | Press `A` then click, click, click for a curved arrow (Help dialog)                                                                                                                   |
| Line              | `L` or `6` | Same click-click-click gives a curved line                                                                                                                                            |
| Draw (pen)        | `P` or `7` | Freehand                                                                                                                                                                              |
| Text              | `T` or `8` | Double-click a shape or press `Enter` to add a label                                                                                                                                  |
| Sticky note       | `N`        | New tool, not in Make IT's plan                                                                                                                                                       |
| Eraser            | `E` or `0` |                                                                                                                                                                                       |
| More tools (menu) |            | Insert image `9`, Frame `F`, Web embed, Draw-to-shape `Shift+X`, Laser pointer `K`, Bucket fill `B`, plus three AI/convert items (text to diagram, Mermaid import, wireframe to code) |

**What Make IT copies the idea of (Phases 2-3):** hand, selection, rectangle, diamond, ellipse, arrow,
line, pen, text, eraser, lock tool, number shortcuts `1`-`9`/`0`.
**What Make IT skips:** sticky note, frames, embeds, laser pointer, bucket fill, and the AI tools
(Make IT gets its own AI feature in Phase 11).

**Tool behaviour I observed:** after drawing one shape the tool jumps back to **Selection** and the
new shape is **already selected** (unless the lock tool is on).

## 3. Keyboard shortcuts (Help dialog)

**Tools:** as in the table above. Extra: pick colour from canvas `I` or `Shift+S`/`Shift+G`.

**Drawing helpers:** `Ctrl+Enter` edit line/arrow points - `Enter` edit text or add a label -
`Shift+Enter` new line in text (or `Enter`) - `Esc` or `Ctrl+Enter` finish text - `Ctrl` (held)
prevents arrow binding - `Tab` / `Shift+Tab` toggle shape type - `Ctrl+K` add a link to a shape.

**View:** zoom in `Ctrl +` - zoom out `Ctrl -` - reset zoom `Ctrl 0` - zoom to fit all `Shift+1` -
zoom to selection `Shift+2` - page up/down `PgUp`/`PgDn` (with `Shift` for left/right) - zen mode
`Alt+Z` - snap to objects `Alt+S` - toggle grid `Ctrl+'` - view mode `Alt+R` - toggle light/dark
`Alt+Shift+D` - find on canvas `Ctrl+F` - command palette `Ctrl+/` or `Ctrl+Shift+P`.

**Move the canvas:** hold `Space` and drag, or drag with the mouse wheel.

**Editing:** delete `Delete` - cut/copy/paste `Ctrl+X/C/V` - paste as plain text `Ctrl+Shift+V` -
select all `Ctrl+A` - add to selection `Shift+click` - deep select (inside a group) `Ctrl+click` -
duplicate `Ctrl+D` or `Alt+drag` - copy styles `Ctrl+Alt+C` / paste styles `Ctrl+Alt+V` - copy as
PNG `Shift+Alt+C` - layers: send to back `Ctrl+Shift+[`, bring to front `Ctrl+Shift+]`, backward
`Ctrl+[`, forward `Ctrl+]` - align top/bottom/left/right `Ctrl+Shift+Arrow` - lock/unlock `Ctrl+Shift+L` -
undo `Ctrl+Z` - redo `Ctrl+Y` or `Ctrl+Shift+Z` - group `Ctrl+G` - ungroup `Ctrl+Shift+G` - flip
`Shift+H` / `Shift+V` - stroke colour picker `S` - background picker `G` - font picker `Shift+F` -
font size down/up `Ctrl+Shift+<` / `Ctrl+Shift+>` - reset canvas `Ctrl+Delete`.

## 4. Selection, resizing, rotation, grouping (observed unless noted)

- **Selected shape:** a thin purple box with **four corner handles** and a **rotation handle** (a
  small circle) above the top edge.
- **Add to selection:** `Shift+click` (Help dialog). **Select everything:** `Ctrl+A`. Drag a box on
  empty canvas to select many (not re-checked).
- **Group** (`Ctrl+G`): the group shows **one dashed box** with a single set of handles and a
  rotation handle. The shapes inside lose their own selection boxes. `Ctrl+click` selects a single
  shape inside a group (Help dialog).
- **Resize a group:** dragging a corner handle scaled **every shape in the group together**. The
  rectangle kept its proportions (about 170x100 grew to about 304x178) and the ellipse moved and grew
  with it. Line thickness stayed the same.
- **Not re-checked:** `Shift` while resizing keeps proportions / `Alt` resizes from the centre /
  `Shift` while rotating snaps to 15 degrees / arrow keys nudge the selection (`Shift` = bigger steps) /
  arrows glue ("bind") to shapes and follow them when they move.
- **Copy styles / paste styles** exist as shortcuts (see above).

## 5. Properties panel (observed)

Order in the full panel for a shape with a fill:

1. **Stroke colour** and **Background colour**. Each opens a picker with 15 swatches in 3 rows
   (each swatch has a letter hotkey: `q w e r t`, `a s d f g`, `z x c v b`), a "Shades" area, and a
   **hex code** field with an eyedropper. The first background swatch is "transparent".
2. **Fill** - three choices: hachure (diagonal lines), cross-hatch, solid. **Only shown once a
   background colour is set.** New fills defaulted to **solid** when I picked cyan.
3. **Stroke width** - Thin / Medium / Bold. Medium looked selected by default.
4. **Stroke style** - solid / dashed / dotted. Solid by default.
5. **Sloppiness** - Architect / Artist / Cartoonist (this is the "roughness" setting; Make IT calls it
   roughness 0 / 1 / 2). **Artist** (the middle one) was the default.
6. **Edges** - Sharp / Round. **Round** was the default for the rectangle.
7. **Opacity** - slider 0 to 100, default 100.
8. Below/next to it: duplicate, delete, and "..." for layers, align and more.
   Text elements also get font family, size and alignment (not opened in detail).

**Style memory (observed):** the next shape I drew (an ellipse) **took the cyan background** that I
had just chosen. So new shapes reuse the last used style.
**Changing a property with several shapes selected** updates all of them (not re-checked, but
this is the expected behaviour and it is in Make IT's Phase 4 plan).

## 6. Menu, saving and export (observed)

Hamburger menu: Open `Ctrl+O` - Save to... - Export image `Ctrl+Shift+E` - Live collaboration... -
Command palette `Ctrl+/` - Find on canvas `Ctrl+F` - Help `?` - Reset the canvas - links to the
company's paid product, GitHub, social links - Sign up - Preferences.

**Export image dialog:** toggles for **Background**, **Dark mode**, **Embed scene**; **Scale** 1x /
2x / 3x; buttons **PNG**, **SVG**, **Copy to clipboard**. (Make IT Phase 5 matches this, plus a `.rea`
JSON file.)

The board is auto-saved in the browser, so a reload keeps the drawing (not re-checked).

## 7. Sharing and collaboration from a user's view (observed, not started)

The purple **Share** button opens a dialog with two options:

1. **Live collaboration - Start session.** The text says people can be invited to draw together and
   that the session is **end-to-end encrypted** ("not even our server can see what you draw"). A
   session gives a link; anyone with the link joins. I did **not** click it, because it would create
   a room on their servers.
2. **Shareable link - Export to Link.** "Export as a read-only link."

During a live session users normally see each other's **named, coloured cursors** and a list of who
is online (not re-checked today).

**For Make IT (Phase 7):** share link creates a room, live cursors with name and colour, an online list,
offline editing that syncs later. Make IT's server will also check roles (Phase 8), and encryption is
not planned.

## 8. Things Excalidraw does that Make IT will not copy

Sticky notes, frames, web embeds, laser pointer, bucket fill, AI conversion tools, a paid "Plus"
upsell, and anything that uses its name or logo. Make IT's own extras are the AI interviewer, diagram
to code and Git-style branching.
