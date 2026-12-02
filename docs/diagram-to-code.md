# Diagram to code (Phase 10)

Make IT can read what is drawn on the board and write code from it, with no AI: it is plain logic, so it is fast, it
gives the same answer every time, and every rule is covered by unit tests. Press the `</>` button at the top
left. A panel opens on the right (in place of the properties panel while it is open) and shows the code, live: it
is worked out again 0.2 s after the drawing stops changing. The whole board is used, so what the panel shows never
depends on what is selected. It works on every board: personal, quick room or saved board (a viewer can read and
copy the code too).

A switch at the top of the panel chooses how the drawing is read.

## ER diagram: PostgreSQL and Prisma

Draw a rectangle for each table, and write inside it (with the text tool, or one text with several lines):

```
users
id: uuid pk
email: text unique
created_at: timestamptz default now()
```

- **The first line is the table's name.** Letters, digits and `_`, not starting with a digit. Every line after it is
  a column: `name: type` and then any of these words, in any order:

  | Word            | Means                                                                                    |
  | --------------- | ---------------------------------------------------------------------------------------- |
  | `pk`            | primary key (several `pk` columns make one key of several columns)                       |
  | `unique`        | unique                                                                                   |
  | `null`          | may be empty. **A column needs a value unless it says `null`.**                          |
  | `default value` | a default: `default 0`, `default now()`, `default 'active'`, `default gen_random_uuid()` |
  | `fk`            | a foreign key (see below); `fk users` says which table it points at                      |

- **Types:** `uuid`, `text`, `varchar(n)`, `char(n)`, `int`/`integer`, `bigint`, `smallint`, `serial`, `bigserial`,
  `bool`/`boolean`, `timestamp`, `timestamptz`, `date`, `time`, `real`, `float`/`double precision`,
  `numeric(p,s)`/`decimal(p,s)`, `json`, `jsonb`, `bytea`, and a list of any of them with `[]` (`text[]`).
- **An arrow is a foreign key.** Draw it from the table that holds the key to the table it points at (the arrowhead
  says which way; with no head it goes from where it starts to where it ends). "orders -> users" means many orders
  belong to one user. Both ends must stick to a table (drag them onto the rectangle, or onto the words inside it).
  - The arrow **adds a column** to the table it leaves, named after the table it points at: `user_id` for `users`,
    `order_category_id` for `order_categories`. It has the type of the primary key it points at (`serial` becomes
    `integer`). If you already wrote a column for it, that one is used and nothing is added twice: either a column
    with that name (`user_id: uuid fk`) or one that names the table (`author_id: uuid fk users`).
  - Two arrows between the same two tables need their columns written (`author_id: uuid fk users` and
    `editor_id: uuid fk users`); otherwise both would add `user_id` and you get a message that says so.
  - An arrow from a table to itself adds an optional `parent_id` (so there can be a first row).
- **PostgreSQL** (`schema.sql`): one `CREATE TABLE` for each table. A table comes after the tables it points at;
  tables that point at each other get their keys with `ALTER TABLE` at the end. Names get quotes only where SQL
  needs them (capital letters, words like `user` and `order`).
- **Prisma** (`schema.prisma`): one model for each table. `order_items` becomes `model OrderItem` with
  `@@map("order_items")`; `created_at` becomes `createdAt @map("created_at")`. Each arrow becomes both sides of
  a relation: the field on the table that holds the key, and a list on the table it points at (one optional value
  for a one-to-one, when the key column is `unique` or is the table's only primary key). Two relations between the
  same models, or a table pointing at itself, get relation names. Only the models are written: the `generator` and
  `datasource` blocks depend on the Prisma version, so they are left to you.

## Component tree: folders and files

Draw a rectangle for each React component with its name inside, and an arrow from a component to each component it
renders.

- The first line is the name, made into PascalCase (`user card` is `UserCard`). Boxes with the same name are **the
  same component**, so one used in two places can be drawn twice.
- The result is a folder tree and one `.tsx` file per component, downloaded as `components.zip`:

  ```
  components/
  └── App/
      ├── App.tsx
      ├── Header/
      │   ├── Header.tsx
      │   └── Logo/Logo.tsx
      └── Footer/Footer.tsx
  ```

  A component sits inside its parent's folder. One that nothing renders goes straight in `components/`. One that **two
  or more parents render** goes in `components/shared/`, so there is one copy and every import works. Each file
  imports and renders its children, from left to right as they are drawn; a component with no children shows its
  name. The panel shows the folder tree and each file, with Copy, Download (one file) and Download all (.zip).

## When the drawing can not be converted

The panel says so, in plain words, instead of showing code. A message with a red `!` is an error (no code until it
is fixed); a yellow `i` is a warning (the code is still shown). **Click a message to select the shapes it is about**
(the board moves to show them if they are out of sight). Some of what it says:

- an arrow that is not connected to a table (or one end loose: "An arrow does not end on a table. Drag its end onto
  a table so it sticks."), or one that ends on an ellipse, on a rectangle with no text, or on a shape that was deleted;
- a table name that is not a plain word, a first line that looks like a column, a column line that can not be read
  (it names the table and the line, and for a wrong type suggests the right one: `string` -> `text`),
  two tables or two columns with the same name, a table with no primary key;
- a foreign key to a table with a primary key of more than one column, an `fk` column that points at a table that
  does not exist; a warning for an `fk` column that no arrow uses (it stays a plain column);
- in a component tree: a name that is not usable, a component that renders itself or renders another that renders it
  again (the message spells the ring out), a component called Shared next to the `shared/` folder, and a warning for a
  component connected to nothing;
- a warning for a rectangle with no text (it is left out).

## How it is built

- `src/lib/codegen/` is pure logic with unit tests: `names` (snake, camel and Pascal case, singular), `columns` (one
  column line), `diagram` (boxes and arrows from the scene: the text whose middle is inside a rectangle, the arrow
  bindings, the messages), `er` and `components` (the two readings), `sql`, `prisma`, `componentFiles`, and
  `generate` (the one function the panel calls). `fixtures.ts` draws the small example diagrams the tests use.
- `src/lib/export/zip.ts` is a small zip writer (files stored, not squeezed), so there is no new dependency.
- `src/lib/geometry/reveal.ts` moves the view to show shapes a message is about.
- `src/store/codeStore.ts` and `src/components/board/code/` are the panel.

## Tests

- **Unit (235 new tests):** each module above. The generated SQL is also **run in a real PostgreSQL** (the embedded
  PGlite): the foreign keys reject bad rows, rings and self-references work, every type is accepted. The zip is read
  back by a small reader in the test, and a zip made by it was also opened by Python's `zipfile` and by .NET.
  Every rule was also broken on purpose to check that a test fails.
- **End to end** (`e2e/diagram-code.spec.ts`, 4 tests): draw two tables with the text tool and an arrow and watch
  the SQL appear and change; Prisma, Copy and Download; an arrow that is not connected shows a message, clicking
  it selects the arrow, deleting it brings the code back; a component tree, a file to look at, and the zip.

## What is not done (on purpose, for now)

- **The Prisma schema was not run through Prisma itself** (that needs Prisma's own tools, which are not part of this
  project). It follows the Prisma rules as I know them, but a problem may show up the first time you use it.
- Foreign keys over several columns, many-to-many (draw the middle table yourself), enums, indexes, `ON DELETE`
  rules, `CHECK` constraints and views are not drawn.
- A default is passed on as written (`default active` without quotes is not valid SQL, and is not checked).
- Types with spaces (`timestamp with time zone`) are not read: use `timestamptz`, `float8`.
- Shapes are read as they sit: a text belongs to the smallest rectangle round its middle, and rotated shapes are
  treated as if they were not rotated. Table and component names use the first line only.
- Component files are TypeScript React (`.tsx`) with no props, styles or tests. Component names that differ only by
  capital letters are the same component.
- The code is worked out again from the whole board after every pause in drawing. On a very large board that
  costs time (about the number of rectangles times the number of texts).
