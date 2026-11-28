import { describe, expect, it } from "vitest";
import type { SceneElement } from "@/lib/elements/types";
import { readComponentTree } from "./components";
import { folderTree, generateComponentFiles, relativeImport } from "./componentFiles";
import { arrow, box, type Box } from "./fixtures";

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

function filesOf(elements: SceneElement[]) {
  const { tree, problems } = readComponentTree(elements);
  if (!tree) throw new Error(problems.map((p) => p.message).join(" | "));
  return generateComponentFiles(tree);
}

const contentOf = (files: { path: string; content: string }[], path: string) => {
  const file = files.find((f) => f.path === path);
  if (!file) throw new Error(`no ${path} in ${files.map((f) => f.path).join(", ")}`);
  return file.content;
};

/** App -> Header -> Logo, App -> Footer. */
function example() {
  const app = box(300, 0, ["App"]);
  const header = box(0, 200, ["Header"]);
  const footer = box(600, 200, ["Footer"]);
  const logo = box(0, 400, ["Logo"]);
  return scene(
    app,
    header,
    footer,
    logo,
    arrow(app.rect, header.rect),
    arrow(app.rect, footer.rect),
    arrow(header.rect, logo.rect),
  );
}

describe("generateComponentFiles", () => {
  it("puts each component in a folder inside its parent's folder", () => {
    expect(filesOf(example()).map((f) => f.path)).toEqual([
      "components/App/App.tsx",
      "components/App/Header/Header.tsx",
      "components/App/Header/Logo/Logo.tsx",
      "components/App/Footer/Footer.tsx",
    ]);
  });

  it("writes a component that renders its children, importing each one", () => {
    expect(contentOf(filesOf(example()), "components/App/App.tsx")).toBe(
      [
        'import { Header } from "./Header/Header";',
        'import { Footer } from "./Footer/Footer";',
        "",
        "export function App() {",
        "  return (",
        "    <div>",
        "      <Header />",
        "      <Footer />",
        "    </div>",
        "  );",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("writes a component with no children as a box that shows its name", () => {
    expect(contentOf(filesOf(example()), "components/App/Header/Logo/Logo.tsx")).toBe(
      ["export function Logo() {", "  return <div>Logo</div>;", "}", ""].join("\n"),
    );
  });

  it("moves a component that two parents render into the shared folder", () => {
    const app = box(300, 0, ["App"]);
    const header = box(0, 200, ["Header"]);
    const footer = box(600, 200, ["Footer"]);
    const button = box(300, 400, ["Button"]);
    const files = filesOf(
      scene(
        app,
        header,
        footer,
        button,
        arrow(app.rect, header.rect),
        arrow(app.rect, footer.rect),
        arrow(header.rect, button.rect),
        arrow(footer.rect, button.rect),
      ),
    );
    expect(files.map((f) => f.path)).toEqual([
      "components/App/App.tsx",
      "components/App/Header/Header.tsx",
      "components/App/Footer/Footer.tsx",
      "components/shared/Button/Button.tsx",
    ]);
    expect(contentOf(files, "components/App/Header/Header.tsx")).toContain(
      'import { Button } from "../../shared/Button/Button";',
    );
    expect(contentOf(files, "components/App/Footer/Footer.tsx")).toContain(
      'import { Button } from "../../shared/Button/Button";',
    );
  });

  it("keeps what only a shared component renders inside the shared component's folder", () => {
    const a = box(0, 0, ["PageA"]);
    const b = box(400, 0, ["PageB"]);
    const card = box(200, 200, ["Card"]);
    const icon = box(200, 400, ["Icon"]);
    const files = filesOf(
      scene(
        a,
        b,
        card,
        icon,
        arrow(a.rect, card.rect),
        arrow(b.rect, card.rect),
        arrow(card.rect, icon.rect),
      ),
    );
    expect(files.map((f) => f.path)).toEqual([
      "components/PageA/PageA.tsx",
      "components/PageB/PageB.tsx",
      "components/shared/Card/Card.tsx",
      "components/shared/Card/Icon/Icon.tsx",
    ]);
    expect(contentOf(files, "components/shared/Card/Card.tsx")).toContain(
      'import { Icon } from "./Icon/Icon";',
    );
    expect(contentOf(files, "components/PageA/PageA.tsx")).toContain(
      'import { Card } from "../shared/Card/Card";',
    );
  });

  it("puts every root in the components folder", () => {
    const a = box(0, 0, ["Home"]);
    const b = box(400, 0, ["Settings"]);
    expect(filesOf(scene(a, b)).map((f) => f.path)).toEqual([
      "components/Home/Home.tsx",
      "components/Settings/Settings.tsx",
    ]);
  });

  it("makes no files for an empty tree", () => {
    expect(generateComponentFiles({ components: [], roots: [] })).toEqual([]);
  });

  it("makes a file for every component, once, and every import leads to a file that exists", () => {
    const app = box(300, 0, ["App"]);
    const nav = box(0, 200, ["Nav"]);
    const main = box(600, 200, ["Main"]);
    const card = box(300, 400, ["Card"]);
    const icon = box(300, 600, ["Icon"]);
    const files = filesOf(
      scene(
        app,
        nav,
        main,
        card,
        icon,
        arrow(app.rect, nav.rect),
        arrow(app.rect, main.rect),
        arrow(nav.rect, card.rect),
        arrow(main.rect, card.rect),
        arrow(card.rect, icon.rect),
        arrow(nav.rect, icon.rect),
      ),
    );
    const paths = files.map((f) => f.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toHaveLength(5);
    for (const file of files) {
      const folder = file.path.split("/").slice(0, -1);
      for (const match of file.content.matchAll(/from "(\.[^"]+)"/g)) {
        const parts = [...folder];
        for (const part of match[1].split("/")) {
          if (part === "..") parts.pop();
          else if (part !== ".") parts.push(part);
        }
        expect(paths).toContain(`${parts.join("/")}.tsx`);
      }
    }
  });
});

describe("relativeImport", () => {
  it.each([
    ["components/App", "components/App/Header/Header", "./Header/Header"],
    ["components/App/Header", "components/App/Footer/Footer", "../Footer/Footer"],
    ["components/App/Header", "components/shared/Button/Button", "../../shared/Button/Button"],
    ["components/Home", "components/Settings/Settings", "../Settings/Settings"],
  ])("from %s to %s is %s", (from, to, expected) => {
    expect(relativeImport(from, to)).toBe(expected);
  });
});

describe("folderTree", () => {
  it("draws the folders and files as a tree, in the order given", () => {
    expect(folderTree(filesOf(example()).map((f) => f.path))).toBe(
      [
        "components/",
        "└── App/",
        "    ├── App.tsx",
        "    ├── Header/",
        "    │   ├── Header.tsx",
        "    │   └── Logo/",
        "    │       └── Logo.tsx",
        "    └── Footer/",
        "        └── Footer.tsx",
      ].join("\n"),
    );
  });

  it("shows several top-level folders", () => {
    expect(folderTree(["a/x.txt", "a/b/y.txt", "c/z.txt"])).toBe(
      ["a/", "├── x.txt", "└── b/", "    └── y.txt", "c/", "└── z.txt"].join("\n"),
    );
  });

  it("is empty for no files", () => {
    expect(folderTree([])).toBe("");
  });
});
