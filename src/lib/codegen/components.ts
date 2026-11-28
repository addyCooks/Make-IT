import type { SceneElement } from "@/lib/elements/types";
import { readDiagram, type Problem } from "./diagram";
import { pascalCase } from "./names";

/** A React component in the diagram. */
export interface Component {
  /** The name used in code: "user card" is UserCard. */
  name: string;
  /** The first line of the box, as it was written. */
  label: string;
  /** The boxes that stand for it (more than one when the same name is drawn again). */
  blockIds: string[];
  /** The components it renders, from left to right. */
  children: string[];
  /** The components that render it. */
  parents: string[];
}

export interface ComponentTree {
  /** In the order they were drawn. */
  components: Component[];
  /** The components that nothing renders, from left to right. */
  roots: string[];
}

export interface TreeReading {
  /** Null when something in the diagram stops code from being made (see the errors in `problems`). */
  tree: ComponentTree | null;
  problems: Problem[];
}

/**
 * Reads a component tree diagram: every rectangle is a React component (named by its first line) and an arrow
 * means "the component it leaves renders the component it points at". Boxes with the same name are the same
 * component, so one that is used in two places can be drawn twice.
 */
export function readComponentTree(elements: readonly SceneElement[]): TreeReading {
  const { blocks, links, problems } = readDiagram(elements, "component");
  const out: Problem[] = [...problems];
  const error = (message: string, elementIds: string[]) =>
    out.push({ level: "error", message, elementIds });

  // --- the components
  const byName = new Map<string, Component>();
  const nameOfBlock = new Map<string, string>();
  const position = new Map<string, { x: number; y: number }>();
  for (const block of blocks) {
    const label = block.lines[0];
    const name = pascalCase(label);
    if (name === "" || /^\d/.test(name)) {
      error(
        `"${label}" can not be a component name: use letters and digits, starting with a letter.`,
        [block.id],
      );
      continue;
    }
    const known = byName.get(name);
    if (known) known.blockIds.push(block.id);
    else byName.set(name, { name, label, blockIds: [block.id], children: [], parents: [] });
    nameOfBlock.set(block.id, name);
    const spot = position.get(name);
    const { x, y } = block.element;
    if (!spot || x < spot.x || (x === spot.x && y < spot.y)) position.set(name, { x, y });
  }
  const leftToRight = (a: string, b: string) => {
    const [p, q] = [position.get(a)!, position.get(b)!];
    return p.x - q.x || p.y - q.y;
  };

  // --- the arrows
  for (const link of links) {
    const from = nameOfBlock.get(link.from.id);
    const to = nameOfBlock.get(link.to.id);
    if (!from || !to) continue; // that box's own message is enough
    if (from === to) {
      error(`"${from}" has an arrow to itself, so it would render itself for ever.`, [
        link.from.id,
      ]);
      continue;
    }
    const parent = byName.get(from)!;
    const child = byName.get(to)!;
    if (!parent.children.includes(to)) parent.children.push(to);
    if (!child.parents.includes(from)) child.parents.push(from);
  }
  for (const component of byName.values()) {
    component.children.sort(leftToRight);
    component.parents.sort(leftToRight);
  }

  // --- a component can not render itself round a ring
  const state = new Map<string, "open" | "done">();
  const path: string[] = [];
  const walk = (name: string) => {
    state.set(name, "open");
    path.push(name);
    for (const child of byName.get(name)!.children) {
      if (state.get(child) === "open") {
        const ring = path.slice(path.indexOf(child));
        const steps = ring.map(
          (item, index) => `${item} renders ${ring[(index + 1) % ring.length]}`,
        );
        const last = `${steps.pop()} again`;
        error(
          `${steps.length > 0 ? `${steps.join(", ")} and ` : ""}${last}: components can not render each other round a ring.`,
          ring.flatMap((item) => byName.get(item)!.blockIds),
        );
      } else if (!state.has(child)) {
        walk(child);
      }
    }
    path.pop();
    state.set(name, "done");
  };
  for (const name of byName.keys()) if (!state.has(name)) walk(name);

  // --- the folder for components used in several places
  const sharedFolder = [...byName.values()].some((component) => component.parents.length > 1);
  const clash = [...byName.values()].find((component) => component.name.toLowerCase() === "shared");
  if (sharedFolder && clash) {
    error(
      "A component called Shared would clash with the shared folder, which holds components that are used in more than one place. Give it another name.",
      clash.blockIds,
    );
  }

  if (byName.size > 1) {
    for (const component of byName.values()) {
      if (component.parents.length === 0 && component.children.length === 0) {
        out.push({
          level: "warning",
          message: `"${component.name}" is not connected to any other component.`,
          elementIds: component.blockIds,
        });
      }
    }
  }

  const failed = out.some((problem) => problem.level === "error");
  const components = [...byName.values()];
  return {
    tree: failed
      ? null
      : {
          components,
          roots: components
            .filter((component) => component.parents.length === 0)
            .map((component) => component.name)
            .sort(leftToRight),
        },
    problems: out,
  };
}
