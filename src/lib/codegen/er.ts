import type { SceneElement } from "@/lib/elements/types";
import { parseColumn, type Column } from "./columns";
import { readDiagram, type Block, type Problem } from "./diagram";
import { isIdentifier, singular, snakeCase } from "./names";

/** A column of a table in the diagram. `generated` columns were added because of an arrow. */
export interface ErColumn extends Column {
  generated: boolean;
}

export interface ErTable {
  /** The rectangle's id. */
  id: string;
  name: string;
  columns: ErColumn[];
}

/** A foreign key: `column` of `table` holds the `refColumn` of `refTable`. It comes from an arrow. */
export interface Relation {
  arrowId: string;
  table: string;
  column: string;
  refTable: string;
  refColumn: string;
}

export interface ErSchema {
  /** In the order they were drawn. */
  tables: ErTable[];
  relations: Relation[];
}

export interface ErReading {
  /** Null when something in the diagram stops code from being made (see the errors in `problems`). */
  schema: ErSchema | null;
  problems: Problem[];
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The type of a foreign key column that points at a column of this type. */
function foreignKeyType(target: Column): Pick<Column, "type" | "baseType" | "size" | "array"> {
  if (target.baseType === "serial") {
    return { type: "integer", baseType: "integer", size: null, array: false };
  }
  if (target.baseType === "bigserial") {
    return { type: "bigint", baseType: "bigint", size: null, array: false };
  }
  return { type: target.type, baseType: target.baseType, size: target.size, array: target.array };
}

/**
 * Reads an ER diagram: every rectangle is a table (first line its name, the lines after it columns such as
 * "email: text unique") and every arrow is a foreign key from the table it leaves to the table it points at.
 * An arrow adds a column to the table it leaves (named after the table it points at, such as user_id) unless
 * that table already has one for it; an arrow from a table to itself adds an optional parent_id.
 */
export function readEr(elements: readonly SceneElement[]): ErReading {
  const { blocks, links, problems } = readDiagram(elements, "table");
  const out: Problem[] = [...problems];
  const error = (message: string, elementIds: string[]) =>
    out.push({ level: "error", message, elementIds });

  // --- the tables
  const tables = new Map<string, ErTable>();
  const broken = new Set<string>();
  for (const block of blocks) {
    const table = readTable(block, error);
    tables.set(block.id, table.table);
    if (!table.ok) broken.add(block.id);
  }

  const byName = new Map<string, ErTable[]>();
  for (const table of tables.values()) {
    if (broken.has(table.id) && !isIdentifier(table.name)) continue;
    const key = table.name.toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), table]);
  }
  for (const same_ of byName.values()) {
    if (same_.length < 2) continue;
    error(
      `There ${same_.length === 2 ? "are two" : `are ${same_.length}`} tables called "${same_[0].name}". Give ${same_.length === 2 ? "one of them" : "all but one"} another name.`,
      same_.map((table) => table.id),
    );
    same_.forEach((table) => broken.add(table.id));
  }

  // --- the arrows
  const claimed = new Set<ErColumn>();
  const relations: Relation[] = [];
  for (const link of links) {
    const from = tables.get(link.from.id)!;
    const to = tables.get(link.to.id)!;
    if (broken.has(from.id) || broken.has(to.id)) continue; // that table's own message is enough

    const keys = to.columns.filter((column) => column.primaryKey);
    if (keys.length !== 1) {
      error(
        `An arrow points at "${to.name}", which has more than one primary key column. Arrows to such a table are not supported.`,
        [link.arrowId],
      );
      continue;
    }
    const target = keys[0];
    const autoName = from === to ? "parent_id" : `${snakeCase(singular(to.name))}_id`;

    // a column that was written for this table, or one with the usual name, is used before adding one
    const written =
      from.columns.find(
        (column) =>
          !claimed.has(column) &&
          column.foreignKey &&
          column.references !== null &&
          same(column.references, to.name),
      ) ??
      from.columns.find(
        (column) =>
          !claimed.has(column) &&
          same(column.name, autoName) &&
          (column.references === null || same(column.references, to.name)),
      );

    let column = written;
    if (column) {
      column.foreignKey = true;
      column.references = to.name;
    } else {
      if (from.columns.some((other) => same(other.name, autoName))) {
        error(
          `Table "${from.name}" already has a column called ${autoName}, so this arrow to "${to.name}" can not add it. Write the column yourself, for example "author_id: ${target.type} fk ${to.name}".`,
          [link.arrowId],
        );
        continue;
      }
      column = {
        ...foreignKeyType(target),
        name: autoName,
        primaryKey: false,
        unique: false,
        // a table that points at itself needs a row with no parent to start from
        nullable: from === to,
        default: null,
        foreignKey: true,
        references: to.name,
        generated: true,
      };
      from.columns.push(column);
    }
    claimed.add(column);
    relations.push({
      arrowId: link.arrowId,
      table: from.name,
      column: column.name,
      refTable: to.name,
      refColumn: target.name,
    });
  }

  // --- columns that say fk but that no arrow uses
  for (const table of tables.values()) {
    if (broken.has(table.id)) continue;
    for (const column of table.columns) {
      if (!column.foreignKey || claimed.has(column)) continue;
      const unknown =
        column.references !== null &&
        ![...tables.values()].some((other) => same(other.name, column.references!));
      if (unknown) {
        error(
          `Column "${column.name}" of table "${table.name}" points at "${column.references}", but there is no table with that name.`,
          [table.id],
        );
      } else {
        out.push({
          level: "warning",
          message: column.references
            ? `Column "${column.name}" of table "${table.name}" is marked fk to "${column.references}", but no arrow goes from "${table.name}" to "${column.references}". It is kept as a plain column.`
            : `Column "${column.name}" of table "${table.name}" is marked fk, but no arrow uses it. It is kept as a plain column.`,
          elementIds: [table.id],
        });
      }
    }
  }

  const failed = out.some((problem) => problem.level === "error");
  return {
    schema: failed ? null : { tables: [...tables.values()], relations },
    problems: out,
  };
}

/** One rectangle's lines as a table: its name, its columns and what is wrong with them. */
function readTable(
  block: Block,
  error: (message: string, elementIds: string[]) => void,
): { table: ErTable; ok: boolean } {
  const [name, ...lines] = block.lines;
  let ok = true;
  if (name.includes(":")) {
    error(
      `The first line of this table is "${name}", which looks like a column. Write the table's name on the first line.`,
      [block.id],
    );
    ok = false;
  } else if (!isIdentifier(name)) {
    error(
      `The table name "${name}" is not a good name: use letters, digits and _ only, and do not start with a digit.`,
      [block.id],
    );
    ok = false;
  }

  const columns: ErColumn[] = [];
  let readable = true;
  lines.forEach((line, index) => {
    const result = parseColumn(line);
    if (!result.ok) {
      error(`Table "${name}", line ${index + 2}: ${result.error}`, [block.id]);
      readable = false;
      return;
    }
    const earlier = columns.find((column) => same(column.name, result.column.name));
    if (earlier) {
      error(`Table "${name}" has two columns called "${earlier.name}".`, [block.id]);
      readable = false;
      return;
    }
    columns.push({ ...result.column, generated: false });
  });

  // a missing primary key is only worth a message when every line could be read (it may be on a line that could not)
  if (readable && !columns.some((column) => column.primaryKey)) {
    error(`Table "${name}" has no primary key. Mark a column with pk, for example "id: uuid pk".`, [
      block.id,
    ]);
    readable = false;
  }
  return { table: { id: block.id, name, columns }, ok: ok && readable };
}
