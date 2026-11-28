import type { ErColumn, ErSchema, ErTable, Relation } from "./er";

/** Words PostgreSQL does not let you use as a name without quotes. */
const RESERVED = new Set(
  (
    "all analyse analyze and any array as asc asymmetric both case cast check collate column constraint " +
    "create current_catalog current_date current_role current_time current_timestamp current_user default " +
    "deferrable desc distinct do else end except false fetch for foreign from grant group having in " +
    "initially intersect into lateral leading limit localtime localtimestamp not null offset on only or " +
    "order placing primary references returning select session_user some symmetric table then to trailing " +
    "true union unique user using variadic when where window with"
  ).split(" "),
);

/** A name as SQL wants it: left alone when that is safe, in double quotes when it has capitals or is a reserved word. */
export function quoteIdentifier(name: string): string {
  return /^[a-z_][a-z0-9_]*$/.test(name) && !RESERVED.has(name)
    ? name
    : `"${name.replace(/"/g, '""')}"`;
}

/**
 * The tables in the order they can be created: a table comes after the tables its foreign keys point at.
 * Tables that point at each other can not all come after each other, so the first of them is made without the
 * foreign keys that would point forward, and those are added with ALTER TABLE at the end.
 */
function creationOrder(schema: ErSchema): { tables: ErTable[]; later: Relation[] } {
  const remaining = [...schema.tables];
  const made = new Set<string>();
  const tables: ErTable[] = [];
  const later: Relation[] = [];
  const relationsOf = (table: ErTable) =>
    schema.relations.filter((relation) => relation.table === table.name);

  while (remaining.length > 0) {
    let index = remaining.findIndex((table) =>
      relationsOf(table).every(
        (relation) => relation.refTable === table.name || made.has(relation.refTable),
      ),
    );
    if (index < 0) index = 0; // a ring of tables: break it at the first one drawn
    const [table] = remaining.splice(index, 1);
    for (const relation of relationsOf(table)) {
      if (relation.refTable !== table.name && !made.has(relation.refTable)) later.push(relation);
    }
    made.add(table.name);
    tables.push(table);
  }
  return { tables, later };
}

function columnSql(column: ErColumn, onlyKey: boolean, relation: Relation | undefined): string {
  const parts = [quoteIdentifier(column.name), column.type];
  if (column.primaryKey && onlyKey) parts.push("PRIMARY KEY");
  else if (!column.nullable) parts.push("NOT NULL");
  if (column.unique && !(column.primaryKey && onlyKey)) parts.push("UNIQUE");
  if (column.default !== null) parts.push(`DEFAULT ${column.default}`);
  if (relation) {
    parts.push(
      `REFERENCES ${quoteIdentifier(relation.refTable)} (${quoteIdentifier(relation.refColumn)})`,
    );
  }
  return parts.join(" ");
}

/** The PostgreSQL script for an ER diagram: one CREATE TABLE for each table, with its keys. Empty for no tables. */
export function generateSql(schema: ErSchema): string {
  if (schema.tables.length === 0) return "";
  const { tables, later } = creationOrder(schema);

  const blocks = tables.map((table) => {
    const keys = table.columns.filter((column) => column.primaryKey);
    const onlyKey = keys.length === 1;
    const lines = table.columns.map((column) =>
      columnSql(
        column,
        onlyKey,
        schema.relations.find(
          (relation) =>
            relation.table === table.name &&
            relation.column === column.name &&
            !later.includes(relation),
        ),
      ),
    );
    if (!onlyKey) {
      lines.push(`PRIMARY KEY (${keys.map((column) => quoteIdentifier(column.name)).join(", ")})`);
    }
    return `CREATE TABLE ${quoteIdentifier(table.name)} (\n${lines.map((line) => `  ${line}`).join(",\n")}\n);`;
  });

  const alters = later.map(
    (relation) =>
      `ALTER TABLE ${quoteIdentifier(relation.table)} ADD CONSTRAINT ${quoteIdentifier(`${relation.table}_${relation.column}_fkey`)} FOREIGN KEY (${quoteIdentifier(relation.column)}) REFERENCES ${quoteIdentifier(relation.refTable)} (${quoteIdentifier(relation.refColumn)});`,
  );

  const parts = ["-- PostgreSQL schema, generated from the diagram", ...blocks];
  if (alters.length > 0) parts.push(alters.join("\n"));
  return `${parts.join("\n\n")}\n`;
}
