import type { ErColumn, ErSchema, ErTable, Relation } from "./er";
import { camelCase, pascalCase, singular } from "./names";

interface Field {
  name: string;
  type: string;
  attributes: string[];
}

/** The Prisma type of a column, and the native type that keeps the database column the same as in the SQL. */
function scalar(column: ErColumn): { type: string; native: string | null } {
  const [precision, scale] = (column.size ?? "").split(",");
  switch (column.baseType) {
    case "uuid":
      return { type: "String", native: "@db.Uuid" };
    case "text":
      return { type: "String", native: null };
    case "varchar":
      return { type: "String", native: column.size ? `@db.VarChar(${column.size})` : null };
    case "char":
      return { type: "String", native: `@db.Char(${column.size ?? 1})` };
    case "integer":
    case "serial":
      return { type: "Int", native: null };
    case "smallint":
      return { type: "Int", native: "@db.SmallInt" };
    case "bigint":
    case "bigserial":
      return { type: "BigInt", native: null };
    case "boolean":
      return { type: "Boolean", native: null };
    case "timestamp":
      return { type: "DateTime", native: "@db.Timestamp(6)" };
    case "timestamptz":
      return { type: "DateTime", native: "@db.Timestamptz(6)" };
    case "date":
      return { type: "DateTime", native: "@db.Date" };
    case "time":
      return { type: "DateTime", native: "@db.Time(6)" };
    case "real":
      return { type: "Float", native: "@db.Real" };
    case "double precision":
      return { type: "Float", native: null };
    case "numeric":
      return {
        type: "Decimal",
        native: precision ? `@db.Decimal(${precision}, ${scale ?? 0})` : null,
      };
    case "json":
      return { type: "Json", native: "@db.Json" };
    case "jsonb":
      return { type: "Json", native: null };
    case "bytea":
      return { type: "Bytes", native: null };
  }
}

/** The @default(...) for a column, or null. A default Prisma has no word for is left to the database. */
function defaultAttribute(column: ErColumn, type: string): string | null {
  if (column.baseType === "serial" || column.baseType === "bigserial") {
    return "@default(autoincrement())";
  }
  const written = column.default;
  if (written === null || written.toLowerCase() === "null") return null;
  const lower = written.toLowerCase();
  const database = `@default(dbgenerated(${JSON.stringify(written)}))`;
  if (column.array) return written === "'{}'" ? "@default([])" : database;
  if (lower === "now()" && type === "DateTime") return "@default(now())";
  if ((lower === "gen_random_uuid()" || lower === "uuid_generate_v4()") && type === "String") {
    return "@default(uuid())";
  }
  if (/^-?\d+(\.\d+)?$/.test(written) && ["Int", "BigInt", "Float", "Decimal"].includes(type)) {
    return `@default(${written})`;
  }
  if ((lower === "true" || lower === "false") && type === "Boolean") return `@default(${lower})`;
  if (written.startsWith("'") && written.endsWith("'") && type === "String") {
    return `@default(${JSON.stringify(written.slice(1, -1).replace(/''/g, "'"))})`;
  }
  return database;
}

/** A name that is not in `taken` yet: the wanted one, or with `suffix` added until it is free. */
function free(taken: Set<string>, wanted: string, suffix: string): string {
  let name = wanted;
  while (taken.has(name)) name += suffix;
  taken.add(name);
  return name;
}

const withoutId = (column: string) => column.replace(/_id$/i, "");

interface ModelPlan {
  table: ErTable;
  name: string;
  scalars: Field[];
  /** The relation fields, forward ones (this model holds the key) and the other side. */
  relations: Field[];
  taken: Set<string>;
  fieldOf: Map<string, string>;
}

/**
 * The Prisma models for an ER diagram. A table `order_items` becomes `model OrderItem` with
 * `@@map("order_items")`, a column `created_at` becomes `createdAt @map("created_at")`, and every arrow becomes
 * a relation with both of its sides (a list on the table pointed at, or one optional value for a one to one).
 * Only the models are written: the generator and datasource blocks depend on the Prisma version in use.
 */
export function generatePrisma(schema: ErSchema): string {
  if (schema.tables.length === 0) return "";

  // model names, and the fields that come from columns
  const usedModels = new Set<string>();
  const plans = new Map<string, ModelPlan>();
  for (const table of schema.tables) {
    // two tables can come to the same model name (user and users): the later ones are numbered
    const wanted = pascalCase(singular(table.name)) || "Model";
    let name = wanted;
    for (let number = 2; usedModels.has(name); number++) name = `${wanted}${number}`;
    usedModels.add(name);
    const taken = new Set<string>();
    const fieldOf = new Map<string, string>();
    const scalars = table.columns.map((column): Field => {
      const fieldName = free(taken, camelCase(column.name), "Col");
      fieldOf.set(column.name, fieldName);
      const { type, native } = scalar(column);
      const singleKey = table.columns.filter((c) => c.primaryKey).length === 1;
      const attributes = [
        column.primaryKey && singleKey ? "@id" : null,
        defaultAttribute(column, type),
        column.unique && !(column.primaryKey && singleKey) ? "@unique" : null,
        fieldName !== column.name ? `@map(${JSON.stringify(column.name)})` : null,
        native,
      ].filter((attribute): attribute is string => attribute !== null);
      return {
        name: fieldName,
        type: `${type}${column.array ? "[]" : column.nullable ? "?" : ""}`,
        attributes,
      };
    });
    plans.set(table.name, { table, name, scalars, relations: [], taken, fieldOf });
  }

  // relations: a field on the table that holds the key, and one on the table it points at
  const between = (a: string, b: string) =>
    schema.relations.filter((r: Relation) => r.table === a && r.refTable === b).length;
  const forward: Field[][] = [];
  const back: Field[][] = [];
  schema.relations.forEach((relation, index) => {
    const from = plans.get(relation.table)!;
    const to = plans.get(relation.refTable)!;
    const column = from.table.columns.find((c) => c.name === relation.column)!;
    const needsName = from === to || between(relation.table, relation.refTable) > 1;

    const base =
      /_id$/i.test(relation.column) && withoutId(relation.column) !== ""
        ? camelCase(withoutId(relation.column))
        : camelCase(singular(relation.refTable));
    const forwardName = free(from.taken, base, "Rel");
    const relationName = needsName ? JSON.stringify(`${from.name}_${forwardName}`) : null;

    const keys = from.table.columns.filter((c) => c.primaryKey);
    const oneToOne = column.unique || (column.primaryKey && keys.length === 1);
    const backBase = needsName
      ? from === to && relation.column === "parent_id"
        ? "children"
        : `${camelCase(relation.table)}By${pascalCase(base)}`
      : oneToOne
        ? camelCase(singular(relation.table))
        : camelCase(relation.table);
    const backName = free(to.taken, backBase, "Rel");

    forward[index] = [
      {
        name: forwardName,
        type: `${to.name}${column.nullable ? "?" : ""}`,
        attributes: [
          `@relation(${relationName ? `${relationName}, ` : ""}fields: [${from.fieldOf.get(relation.column)}], references: [${to.fieldOf.get(relation.refColumn)}])`,
        ],
      },
    ];
    back[index] = [
      {
        name: backName,
        type: oneToOne ? `${from.name}?` : `${from.name}[]`,
        attributes: relationName ? [`@relation(${relationName})`] : [],
      },
    ];
  });
  schema.relations.forEach((relation, index) => {
    plans.get(relation.table)!.relations.push(...forward[index]);
  });
  schema.relations.forEach((relation, index) => {
    plans.get(relation.refTable)!.relations.push(...back[index]);
  });

  const models = [...plans.values()].map((plan) => modelText(plan));
  const header = [
    "// Prisma models, generated from the diagram.",
    "// Add the generator and datasource blocks of your project above them.",
  ].join("\n");
  return `${header}\n\n${models.join("\n\n")}\n`;
}

function modelText(plan: ModelPlan): string {
  const fields = [...plan.scalars, ...plan.relations];
  const nameWidth = Math.max(...fields.map((field) => field.name.length));
  const typeWidth = Math.max(...fields.map((field) => field.type.length));
  const lines = fields.map((field) =>
    `  ${field.name.padEnd(nameWidth)} ${field.type.padEnd(typeWidth)} ${field.attributes.join(" ")}`.trimEnd(),
  );

  const block: string[] = [];
  const keys = plan.table.columns.filter((column) => column.primaryKey);
  if (keys.length > 1) {
    block.push(`@@id([${keys.map((column) => plan.fieldOf.get(column.name)).join(", ")}])`);
  }
  if (plan.name !== plan.table.name) block.push(`@@map(${JSON.stringify(plan.table.name)})`);

  const body = block.length > 0 ? [...lines, "", ...block.map((line) => `  ${line}`)] : lines;
  return `model ${plan.name} {\n${body.join("\n")}\n}`;
}
