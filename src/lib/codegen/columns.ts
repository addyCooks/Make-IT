import { isIdentifier } from "./names";

/** The PostgreSQL types a column can have (the names the generators work with). */
export type BaseType =
  | "uuid"
  | "text"
  | "varchar"
  | "char"
  | "integer"
  | "bigint"
  | "smallint"
  | "serial"
  | "bigserial"
  | "boolean"
  | "timestamp"
  | "timestamptz"
  | "date"
  | "time"
  | "real"
  | "double precision"
  | "numeric"
  | "json"
  | "jsonb"
  | "bytea";

/** One column of a table, as read from a line like "email: text unique". */
export interface Column {
  name: string;
  /** The type as SQL writes it: "varchar(255)", "numeric(10,2)", "text[]". */
  type: string;
  baseType: BaseType;
  /** What was in the brackets after the type ("255", "10,2"), or null. */
  size: string | null;
  array: boolean;
  primaryKey: boolean;
  unique: boolean;
  /** Columns need a value unless the line says `null`. */
  nullable: boolean;
  /** The default as written ("now()", "0", "'active'"), or null. */
  default: string | null;
  /** The line said `fk` (a foreign key). */
  foreignKey: boolean;
  /** The table named after `fk`, as in "author_id: uuid fk users", or null. */
  references: string | null;
}

export type ColumnResult = { ok: true; column: Column } | { ok: false; error: string };

/** Every spelling that can be written on a diagram, and the type it stands for. */
const TYPE_NAMES: Record<string, BaseType> = {
  uuid: "uuid",
  text: "text",
  varchar: "varchar",
  char: "char",
  integer: "integer",
  int: "integer",
  int4: "integer",
  bigint: "bigint",
  int8: "bigint",
  smallint: "smallint",
  int2: "smallint",
  serial: "serial",
  bigserial: "bigserial",
  boolean: "boolean",
  bool: "boolean",
  timestamp: "timestamp",
  timestamptz: "timestamptz",
  date: "date",
  time: "time",
  real: "real",
  float4: "real",
  float: "double precision",
  float8: "double precision",
  double: "double precision",
  numeric: "numeric",
  decimal: "numeric",
  json: "json",
  jsonb: "jsonb",
  bytea: "bytea",
};

/** Words people write that are not PostgreSQL types, and the type they most likely mean. */
const TYPE_HINTS: Record<string, string> = {
  string: "text",
  str: "text",
  number: "integer",
  long: "bigint",
  datetime: "timestamptz",
};

const MODIFIERS = new Set(["pk", "unique", "null", "nullable", "fk", "default"]);
const SIZED = new Set<BaseType>(["varchar", "char", "numeric"]);
const DEFAULT_VALUE = /^('(?:[^']|'')*'|-?\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*(?:\s*\([^)]*\))?)/;

const fail = (error: string): ColumnResult => ({ ok: false, error });

/**
 * Reads one line of a table: "name: type" and then any of `pk`, `unique`, `null`, `fk` (or `fk table`) and
 * `default value`, in any order ("id: uuid pk default gen_random_uuid()"). On a line that can not be read the
 * error says what is wrong in plain words.
 */
export function parseColumn(line: string): ColumnResult {
  const text = line.trim();
  const colon = text.indexOf(":");
  if (colon < 0) {
    return fail(
      `Write each column as "name: type", for example "email: text unique". I can not read "${text}".`,
    );
  }
  const name = text.slice(0, colon).trim();
  const rest = text.slice(colon + 1).trim();
  if (name === "") return fail('This column has no name. Write it as "name: type".');
  if (!isIdentifier(name)) {
    return fail(
      `"${name}" is not a good column name: use letters, digits and _ only, and do not start with a digit.`,
    );
  }
  if (rest === "") return fail(`Column "${name}" has no type. Write it as "${name}: text".`);

  const typeWord = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
  if (!typeWord) {
    return fail(`Column "${name}" needs a type after the colon, but I can not read "${rest}".`);
  }
  let position = typeWord[0].length;
  const written = typeWord[0].toLowerCase();
  if (written === "double") {
    const precision = /^\s+precision\b/i.exec(rest.slice(position));
    if (precision) position += precision[0].length;
  }
  const baseType = TYPE_NAMES[written];
  if (!baseType) {
    const hint = TYPE_HINTS[written];
    return fail(
      hint
        ? `Unknown type "${typeWord[0]}" in column "${name}". Did you mean "${hint}"?`
        : `Unknown type "${typeWord[0]}" in column "${name}". Types I know: ${Object.keys(TYPE_NAMES).join(", ")}.`,
    );
  }

  let size: string | null = null;
  const sized = /^\s*\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\)/.exec(rest.slice(position));
  if (sized) {
    if (!SIZED.has(baseType) || (sized[2] !== undefined && baseType !== "numeric")) {
      return fail(`The type "${baseType}" does not take a size (column "${name}").`);
    }
    size = sized[2] === undefined ? sized[1] : `${sized[1]},${sized[2]}`;
    position += sized[0].length;
  } else {
    const broken = /^\s*(\([^)]*\)?)/.exec(rest.slice(position));
    if (broken) {
      return fail(
        `I can not read "${broken[1]}" after the type in column "${name}". A size looks like (255).`,
      );
    }
  }
  const brackets = /^\s*\[\]/.exec(rest.slice(position));
  if (brackets) position += brackets[0].length;

  const column: Column = {
    name,
    type: `${baseType}${size ? `(${size})` : ""}${brackets ? "[]" : ""}`,
    baseType,
    size,
    array: !!brackets,
    primaryKey: false,
    unique: false,
    nullable: false,
    default: null,
    foreignKey: false,
    references: null,
  };

  let tail = rest.slice(position).trim();
  while (tail !== "") {
    const wordMatch = /^[A-Za-z_]+/.exec(tail);
    if (!wordMatch) {
      return fail(`I can not read "${tail}" after the type in column "${name}".`);
    }
    const word = wordMatch[0].toLowerCase();
    tail = tail.slice(wordMatch[0].length).trim();
    if (word === "pk") column.primaryKey = true;
    else if (word === "unique") column.unique = true;
    else if (word === "null" || word === "nullable") column.nullable = true;
    else if (word === "fk") {
      column.foreignKey = true;
      const table = /^[A-Za-z_][A-Za-z0-9_]*/.exec(tail);
      if (table && !MODIFIERS.has(table[0].toLowerCase())) {
        column.references = table[0];
        tail = tail.slice(table[0].length).trim();
      }
    } else if (word === "default") {
      const value = DEFAULT_VALUE.exec(tail);
      if (!value) {
        return fail(
          `Column "${name}": default needs a value, for example "default 0" or "default now()".`,
        );
      }
      column.default = value[0];
      tail = tail.slice(value[0].length).trim();
    } else {
      return fail(
        `Unknown word "${wordMatch[0]}" after the type in column "${name}". You can use: pk, unique, null, fk, default <value>.`,
      );
    }
  }

  if (column.primaryKey && column.nullable) {
    return fail(`Column "${name}" is a primary key, so it can not be null.`);
  }
  return { ok: true, column };
}
