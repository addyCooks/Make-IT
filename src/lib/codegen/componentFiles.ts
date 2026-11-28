import type { Component, ComponentTree } from "./components";

export interface GeneratedFile {
  /** With forward slashes, starting at the top folder: "components/App/App.tsx". */
  path: string;
  content: string;
}

const ROOT = "components";
const SHARED = `${ROOT}/shared`;

/** The import path that leads from a folder to a file (without its extension): "./Header/Header", "../Footer/Footer". */
export function relativeImport(fromFolder: string, toFile: string): string {
  const from = fromFolder.split("/");
  const to = toFile.split("/");
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common++;
  const up = from.length - common;
  return `${up === 0 ? "./" : "../".repeat(up)}${to.slice(common).join("/")}`;
}

/**
 * The files for a component tree: one folder for each component with a .tsx file in it that renders its children.
 * A component nests inside the folder of its parent; one that has no parent goes straight in components/, and
 * one that several parents render goes in components/shared/, so there is one copy of it and every import works.
 */
export function generateComponentFiles(tree: ComponentTree): GeneratedFile[] {
  const byName = new Map(tree.components.map((component) => [component.name, component]));
  const folders = new Map<string, string>();
  const folderOf = (component: Component): string => {
    const known = folders.get(component.name);
    if (known) return known;
    const folder =
      component.parents.length === 0
        ? `${ROOT}/${component.name}`
        : component.parents.length === 1
          ? `${folderOf(byName.get(component.parents[0])!)}/${component.name}`
          : `${SHARED}/${component.name}`;
    folders.set(component.name, folder);
    return folder;
  };
  const fileOf = (component: Component) => `${folderOf(component)}/${component.name}`;

  const files: GeneratedFile[] = [];
  const visit = (component: Component) => {
    files.push({
      path: `${fileOf(component)}.tsx`,
      content: componentSource(component, byName, folderOf, fileOf),
    });
    for (const name of component.children) {
      const child = byName.get(name)!;
      if (child.parents.length === 1) visit(child); // the others are placed on their own
    }
  };
  for (const name of tree.roots) visit(byName.get(name)!);
  for (const component of tree.components) if (component.parents.length > 1) visit(component);
  return files;
}

function componentSource(
  component: Component,
  byName: Map<string, Component>,
  folderOf: (component: Component) => string,
  fileOf: (component: Component) => string,
): string {
  if (component.children.length === 0) {
    return `export function ${component.name}() {\n  return <div>${component.name}</div>;\n}\n`;
  }
  const folder = folderOf(component);
  const imports = component.children.map(
    (name) => `import { ${name} } from "${relativeImport(folder, fileOf(byName.get(name)!))}";`,
  );
  const children = component.children.map((name) => `      <${name} />`);
  return [
    ...imports,
    "",
    `export function ${component.name}() {`,
    "  return (",
    "    <div>",
    ...children,
    "    </div>",
    "  );",
    "}",
    "",
  ].join("\n");
}

interface FolderNode {
  /** Folders have entries; files are null. */
  entries: Map<string, FolderNode | null>;
}

/** The files as a tree for people to read, folders first-seen first: "├── Header/" and so on. Empty for no files. */
export function folderTree(paths: readonly string[]): string {
  const top: FolderNode = { entries: new Map() };
  for (const path of paths) {
    const parts = path.split("/");
    let node = top;
    parts.forEach((part, index) => {
      if (index === parts.length - 1) {
        node.entries.set(part, null);
        return;
      }
      let next = node.entries.get(part);
      if (!next) {
        next = { entries: new Map() };
        node.entries.set(part, next);
      }
      node = next;
    });
  }

  const lines: string[] = [];
  const draw = (node: FolderNode, prefix: string) => {
    const entries = [...node.entries];
    entries.forEach(([name, child], index) => {
      const last = index === entries.length - 1;
      lines.push(`${prefix}${last ? "└── " : "├── "}${name}${child ? "/" : ""}`);
      if (child) draw(child, `${prefix}${last ? "    " : "│   "}`);
    });
  };
  for (const [name, child] of top.entries) {
    lines.push(`${name}${child ? "/" : ""}`);
    if (child) draw(child, "");
  }
  return lines.join("\n");
}
