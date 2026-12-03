# The Make IT MCP server

This lets an AI agent (Claude Desktop, Claude Code, or any other tool that speaks the
[Model Context Protocol](https://modelcontextprotocol.io)) **create and edit Make IT diagrams**. The agent says "a web
app talks to an API, the API talks to a database" and the server draws the board, lays it out, and saves it as a
`.makeit` file that you open in Make IT.

> Want it to work on your **saved boards**, with sign-in and nothing to install? That is the hosted **[connector](connector.md)**.
> This page is the local server, which works on `.makeit` files in a folder.

This is the **local** version. It reads and writes `.makeit` files in one folder on your computer. No account, no
network, no live rooms. What comes next is listed at the [end](#next-steps).

## Install

You need [Node.js](https://nodejs.org) 22 or newer and this project.

```bash
npm install
```

Pick a folder for the boards (for example `Documents/make-it-boards`) and create it. The server only ever touches
files inside that one folder.

Check that it starts (it prints some help and stops):

```bash
npm run --silent mcp -- --help
```

> Use `--silent` here. Plain `npm run mcp` prints a banner on standard output, and standard output is where the
> protocol travels, so the banner would break a real client. That is why the settings below run `node` directly.

## Connect it to a client

The server is a program that the client starts and talks to through its standard input and output. You tell the client
two things: run `node`, with **the launcher script** and **your boards folder**. Use full paths.

### Claude Desktop

Open the settings file (in Claude Desktop: Settings, Developer, Edit Config, or open it yourself) and add the server:

- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "make-it": {
      "command": "node",
      "args": [
        "C:\\Users\\you\\Desktop\\MakeIT\\scripts\\mcp.mjs",
        "C:\\Users\\you\\Documents\\make-it-boards"
      ]
    }
  }
}
```

On macOS or Linux the paths look like `"/Users/you/MakeIT/scripts/mcp.mjs"` and `"/Users/you/make-it-boards"`. In JSON,
a Windows backslash is written twice (`\\`); forward slashes work too. If the file already has other settings, add
`"mcpServers"` next to them. Then quit Claude Desktop completely and open it again.

### Claude Code

```powershell
claude mcp add make-it -- node C:\Users\you\Desktop\MakeIT\scripts\mcp.mjs C:\Users\you\Documents\make-it-boards
```

Add `--scope user` after `add` to have it in every project instead of only this one.

### Any other client

The command is `node`, the arguments are the full path of `scripts/mcp.mjs` and the folder. The transport is stdio.

The first start takes a few seconds (the TypeScript is compiled as it starts). Messages meant for a person (for
example "ready, working folder: ...") go to standard error, which most clients keep in a log.

## How a board is described

An agent never gives coordinates. It describes **nodes** and **edges**:

- **node**: `id` (its name, used to connect, change and remove it), `label` (the words in it), `kind`.
- **kind**: `box` (a service or component, the default), `diamond` (a decision or a database), `ellipse` (a start, a
  user or an outside system), or `note` (a sticky note with free text).
- **edge**: `from` and `to` (node ids) and an optional short `label` written along the arrow.

Ids use letters (any alphabet), numbers, spaces, `_`, `-` and `.`, up to 64 characters, and may not contain `:` or `>`.
A label can have several lines (`\n`), which is how an entity table is written: its name, then one column per line.

The server lays the nodes out in layers from left to right, with room for the arrows, and no two shapes overlap.
When nodes are added to a board that already has some, they go in a block **below** it and nothing that was there
moves. Arrows are stuck to their two shapes, so they follow the shapes when you move them in Make IT.

Paths are inside the boards folder, written relative to it (`design.makeit`, `2026/shop.makeit`), and must end in
`.makeit`.

## The nine tools

Every call is checked first. A wrong call gets a short message that says what is wrong and what to change, so the
agent can fix it and try again. The answers below are real ones (a few are shortened).

### `create_board`

Makes a new board file from nodes and edges. It **refuses to replace a file that exists** unless `overwrite` is `true`.

```json
{
  "path": "shop.makeit",
  "nodes": [
    { "id": "web", "label": "Web app" },
    { "id": "api", "label": "API", "kind": "ellipse" },
    { "id": "db", "label": "Database", "kind": "diamond" }
  ],
  "edges": [
    { "from": "web", "to": "api", "label": "HTTPS" },
    { "from": "api", "to": "db", "label": "SQL" }
  ]
}
```

```text
Created shop.makeit with 3 nodes and 2 edges. The layout is automatic.
Node ids: web, api, db.
Use these ids with add_edges, update_node and remove_node, and open the file in Make IT to see it.
```

Run again on the same path:

```text
shop.makeit already exists. Pass overwrite: true to replace it, or choose another file name.
```

### `describe_board`

Reads a board and describes it: the same text the [AI interviewer](interview.md) reads, then every node with its id,
kind and words, and every edge. Use it to see a board and to find the ids the editing tools need. It also works on
boards drawn by hand in Make IT. It never changes the file.

```text
Board summary: 3 components, 2 connections.

Components:
- Web app (rectangle)
- API (ellipse)
- Database (diamond)

Connections:
- Web app -> API: "HTTPS"
- API -> Database: "SQL"

Nodes (the ids to use with the other tools):
- web (box): Web app
- api (ellipse): API
- db (diamond): Database

Edges:
- web -> api: "HTTPS"
- api -> db: "SQL"
```

### `add_nodes`

Adds nodes (and edges) to a board. New nodes go below what is there; an edge may join a new node to an old one. Ids
must be new. **Edits the file in place.**

```json
{
  "path": "shop.makeit",
  "nodes": [{ "id": "cache", "label": "Redis cache", "kind": "ellipse" }],
  "edges": [{ "from": "api", "to": "cache", "label": "reads" }]
}
```

```text
Added 1 node and 1 edge to shop.makeit. The board now has 4 nodes and 3 edges.
New node ids: cache.
```

### `add_edges`

Adds arrows between nodes that are already on the board. Refuses one that exists, one from a node to itself, and one
to a node that is not there:

```text
Edge 1 points to 'dbb', which doesn't exist. Did you mean 'db'? Known nodes: web, api, db.
```

```text
Added 1 edge to shop.makeit. The board now has 4 nodes and 4 edges.
```

### `update_node`

Changes one node's `label`, its `kind`, or both. The node keeps its id and its middle, its arrows stay stuck to it and
follow its new outline, and the words along them move with them. It grows when the new words need room and there is
room, and never shrinks. **Edits the file in place.**

```json
{ "path": "shop.makeit", "id": "api", "label": "Orders API" }
```

```text
Updated 'api': words. The board has 4 nodes and 4 edges.
```

### `remove_node`

Removes a node, the words in it, and every arrow that joined it to another node, and says which:

```text
Removed 'cache' (Redis cache) and the words in it, and 2 edges that joined it (api -> cache, web -> cache). 3 nodes and 2 edges remain.
```

### `export_svg`

Draws the board as an SVG picture (the hand-drawn look) and saves it next to the board, or at `outputPath`. Options:
`theme` (`light` or `dark`), `background` (default `true`), `scale` (1 to 3). It **refuses to replace a file** unless
`overwrite` is `true`. The board is not changed.

```text
Wrote shop.svg (17 KB, 746 x 136 px). Open it in a browser or any image viewer. The board file was not changed.
```

### `board_to_code`

Turns a board into code, using the same generator as [diagram to code](diagram-to-code.md). It returns the code as
text and **writes no file** (save it with your own file tools).

- `mode: "er"`: every **box** is a table (first line its name, then one column per line, such as `email: text unique`)
  and every arrow is a foreign key from the table it leaves to the table it points at. You get SQL and a Prisma schema
  (`format`: `sql`, `prisma` or `both`).
- `mode: "components"`: every box is a React component, and an arrow means "renders". You get the folder tree and the
  files (the first 40 files are written out).

```text
ER diagram: 2 tables.

SQL:
CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE
);

CREATE TABLE orders (
  id uuid PRIMARY KEY,
  total integer NOT NULL,
  user_id uuid NOT NULL REFERENCES users (id)
);
```

Warnings (for example a component that nothing connects to) come after the code. When something stops the code, you
get the reasons as an error and no code. Only **box** nodes are read: a diamond, an ellipse or a note is not a table or
a component, and an arrow must join two boxes.

### `compare_boards`

Compares two board files the way Make IT compares two branches of a board: the first is the base (before), the second
the new one (after). It lists the nodes and edges that were added, removed or changed, then the drawn elements.
It never changes either file.

```text
Comparing shop.makeit (before) with er.makeit (after).
Elements: 5 added, 10 removed, 0 changed, 0 unchanged.
Nodes and edges:
- node 'users' added (box "users / id: uuid pk / email: text unique")
- node 'web' removed (box "Web app")
- edge orders -> users added
- edge web -> api removed ("HTTPS")
...
```

## Limits

| What                                 | Limit                                                                       |
| ------------------------------------ | --------------------------------------------------------------------------- |
| Nodes in one call                    | 100                                                                         |
| Edges in one call                    | 300                                                                         |
| Nodes on one board                   | 300                                                                         |
| A label / the words on an arrow / id | 200 / 60 / 64 characters                                                    |
| Size of a board file it will read    | 5 MB                                                                        |
| `describe_board` lists               | 300 nodes and 400 edges, then says how many more                            |
| `board_to_code` writes out           | 40 component files, then says how many more                                 |
| One call at a time                   | The server runs one tool at a time, so two calls never overwrite each other |

Things it does not do (yet), good to know:

- **Layout.** Layers run left to right. A new node never moves an old one, so a board that grows many times can get
  untidy; the layout is only "fresh" in `create_board`.
- **Arrows** are straight, or have one bend: round a box that is in the way, or so that two arrows going opposite ways
  between the same boxes do not lie on top of each other. In a very crowded diagram an arrow can still pass over a box,
  and the words of an arrow can touch its line. The server checks that, when the board is read back, each arrow gets its
  own words, and moves words that would be taken for another arrow's. In a very tight place there may be no spot where
  that works, and then the words stay where they fit best.
- **Words** are measured with a careful guess (there are no real fonts here). Make IT measures every text again with
  the real font when it opens a board, so you will not see a difference. In `export_svg` the picture names the same
  handwriting font as Make IT but does not carry the font file, so a viewer without it uses another handwriting font.
- **A bigger label** grows its box only as far as the neighbours allow. If there is no room, the box keeps its size and
  the answer warns that the words may not fit.
- **Colours** come from the kind of the node. There is no tool for colours, groups, free lines, pen strokes or moving a
  node yet.
- **The saved view** (where the board was scrolled to, the grid, the last colours used) that Make IT keeps in a file it
  saved itself is not kept when a tool edits that file. The drawing is.
- A board drawn **by hand in Make IT** works with every tool. Its node ids are long random ids; `describe_board` lists
  them. A box's words are the texts inside it, so `update_node` keeps one text and removes the others.

## Security notes

- **Local only.** The server makes no network connections and needs no key or account. It runs as you, on your computer.
- **One folder.** Every path must be inside the folder you gave it. These are refused: `..`, an absolute path somewhere
  else, a folder that is really a link (symlink or junction) leading out, names Windows reserves (`CON`, `NUL`, ...) and
  Windows stream names (`file.makeit:hidden`), an empty or odd path, and the wrong file ending (`.makeit` for boards,
  `.svg` for pictures). Other kinds of files are never read or written.
- **No surprise overwrites.** `create_board` and `export_svg` never replace a file unless `overwrite` is `true`. The
  editing tools (`add_nodes`, `add_edges`, `update_node`, `remove_node`) do change the board you point them at, that is
  their job; they write to a temporary file and swap it in, so a call that fails leaves the board as it was. The server
  never deletes a file.
- **What an agent can do, in short:** create `.makeit` and `.svg` files in that folder, and change the boards in it.
  Nothing else. Keep the boards in a folder of their own, and keep it in git or backed up if the boards matter.
- **Board text is data.** Words in a board come back to the AI when it reads one (`describe_board`, `compare_boards`).
  A board from someone else could contain words that look like instructions. Treat boards you did not make as untrusted,
  like any text you paste into an AI.
- **Size limits** (above) stop a call from making a huge board or reading a huge file.
- Nothing but the protocol is written to standard output; the server's own messages go to standard error.

## If it does not work

| You see                                     | Do this                                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| The client says it can not start the server | Check both paths are full paths and exist. Try `node C:\...\scripts\mcp.mjs --help` in a terminal        |
| `spawn node ENOENT`                         | The client can not find `node`. Put the full path of `node.exe` in `"command"`                           |
| "needs its packages"                        | Run `npm install` in the Make IT folder                                                                  |
| "The folder ... does not exist"             | Make the boards folder first. The server does not create it                                              |
| Garbled or "invalid JSON" errors            | Something wrote to standard output. Do not start it with plain `npm run mcp`; use `node scripts/mcp.mjs` |
| The tools do not show up                    | Quit the client fully and open it again. Look at the client's MCP log for the server's messages          |
| A tool says "outside the folder"            | Use a path inside the boards folder, such as `design.makeit`                                             |

## How it is built

All of it is in `src/mcp/`, written for this project (the only new packages are `@modelcontextprotocol/sdk`, the
official SDK; `zod`, which checks the input; `@dagrejs/dagre`, which does the layering of the layout; and `tsx` for
development). It uses the project's own pure code: the element and file format, the SVG export, the interviewer's board
reader, the diagram-to-code generator and the branch compare. A test follows every import from `src/mcp` and fails if
any of it reaches React, Zustand, the DOM or other browser-only code.

- `graph/layout.ts`: the pure layout (boxes and arrows in, positions out), tested for overlaps, cycles and ordering.
- `graph/build.ts`, `connect.ts`, `labels.ts`, `change.ts`, `read.ts`: make a board from nodes and edges, draw arrows,
  place their words, change a node, and read a board back as nodes and edges.
- `files.ts`: the safe access to the folder.
- `tools/`: the nine tools, each with its own tests. `server.ts`, `cli.ts`: the server and the command.
- `stdio.e2e.test.ts`: starts the real server over stdio, calls the tools like a client, and checks the resulting file
  is a valid board.

## Next steps

The connector ([connector.md](connector.md)) now does the saved boards and the hosted server. Natural next steps, not built:

1. **Live rooms.** Join a shared Make IT room (the Yjs sync server) so an agent draws while people watch and edit, with
   its own cursor.
2. ~~Saved boards~~ (done in the connector).
3. **Branch tools.** Fork a board, change the fork, and merge it back with conflict choices, through the same
   branching code the app uses. Today `compare_boards` only reads.
4. ~~A hosted, remote server~~ (done: the connector).
5. Smaller things: a tool to move or re-layout nodes, colours and groups, a packaged install (`npx`) with no project
   checkout, and font embedding in `export_svg`.
