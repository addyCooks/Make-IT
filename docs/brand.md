# The Make IT logo

The logo is the word **Make**, hand-lettered with a marker stroke, followed by **IT** inside a sketched box with an amber
spark in the corner. It is drawn once, in `scripts/brand/build.mjs`, and every file below is made from that drawing. The
letters are shapes, not text, so the logo looks the same on a computer that has none of our fonts.

To change the drawing, edit the script and run:

```powershell
npm run brand:build
```

`src/lib/brand/assets.test.ts` checks that every file exists, that the SVGs are clean (no fonts, no images, nothing
outside the file) and that the pictures have the sizes the places below ask for.

## The files

| File                                    | What it is                              | Where to use it                           |
| --------------------------------------- | --------------------------------------- | ----------------------------------------- |
| `public/brand/make-it-logo.svg`         | "Make" + boxed IT, dark lettering       | Light backgrounds: README, slides, print  |
| `public/brand/make-it-logo-on-dark.svg` | The same with white lettering           | Dark backgrounds                          |
| `public/brand/make-it-mark.svg`         | Just the boxed IT, square               | Avatars, stickers                         |
| `public/brand/make-it-google-120.png`   | The boxed IT on white, 120 x 120 pixels | Google's OAuth consent screen (see below) |
| `src/app/icon.svg`                      | A pale tile with the sketched box + IT  | The browser tab (Next.js picks it up)     |
| `src/app/favicon.ico`                   | The same tile at 16, 32 and 48 pixels   | Old browsers                              |
| `src/app/apple-icon.png`                | The same tile as a 180 x 180 square     | A phone's home screen                     |

The tab icon draws the same box and IT with heavier lines on a pale tile, because the thin lines of the full logo get
blurry at 16 pixels.

## Colours

| Name         | Value     | Used for                              |
| ------------ | --------- | ------------------------------------- |
| Indigo       | `#4f46e5` | The box and the IT letters            |
| Pale indigo  | `#eef2ff` | The tab icon's tile                   |
| Ink          | `#1e1b4b` | The word "Make" on a light background |
| Light indigo | `#818cf8` | The box on a dark background          |
| Amber        | `#fbbf24` | The spark                             |

## Google's consent screen

In Google Cloud, **Google Auth Platform > Branding > App logo**, upload `public/brand/make-it-google-120.png`.
Google says that once an app has a logo, it must be submitted for verification unless its publishing status is
"Testing", so add the logo when you publish the app, not before.

## The name

The project is called **Make IT**. The logo says so, and so does everything a visitor or a reader sees: the page titles,
the landing page, the messages, the README and the docs. It was first called **REA**, a working name, and
`src/lib/brand/name.test.ts` fails if that old name creeps back in.

A few internal names still say "rea" **on purpose**, because renaming them would make people lose boards that their
browsers or servers saved under the old name:

- the browser's IndexedDB database `rea`, the `rea.identity` key and the saved-board databases `rea-room-...`;
- the sync server's name on Render, `rea-sync-server` (renaming it changes its web address), and the package names;
- the old file type: boards saved before the rename say `type: "rea"` and end in `.rea`. They still open. New files
  end in `.makeit` and are named `make-it-board-YYYY-MM-DD.makeit`.
