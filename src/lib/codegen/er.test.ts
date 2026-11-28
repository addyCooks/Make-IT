import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { readEr, type ErSchema } from "./er";
import { arrow, box, type Box } from "./fixtures";

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

function schemaOf(elements: SceneElement[]): ErSchema {
  const { schema, problems } = readEr(elements);
  if (!schema)
    throw new Error(`expected a schema, got: ${problems.map((p) => p.message).join(" | ")}`);
  return schema;
}

const messages = (elements: SceneElement[], level?: "error" | "warning") =>
  readEr(elements)
    .problems.filter((p) => !level || p.level === level)
    .map((p) => p.message);

const users = () => box(0, 0, ["users", "id: uuid pk", "email: text unique"]);
const orders = () => box(400, 0, ["orders", "id: uuid pk", "total: numeric(10,2) default 0"]);

describe("readEr: tables", () => {
  it("reads the name and the columns", () => {
    const u = users();
    const schema = schemaOf(scene(u));
    expect(schema.tables).toHaveLength(1);
    expect(schema.tables[0].id).toBe(u.rect.id);
    expect(schema.tables[0].name).toBe("users");
    expect(schema.tables[0].columns.map((c) => [c.name, c.type, c.primaryKey, c.unique])).toEqual([
      ["id", "uuid", true, false],
      ["email", "text", false, true],
    ]);
    expect(schema.relations).toEqual([]);
  });

  it("keeps the tables in the order they were drawn", () => {
    const schema = schemaOf(scene(orders(), users()));
    expect(schema.tables.map((t) => t.name)).toEqual(["orders", "users"]);
  });

  it("is an empty schema, with nothing to say, for an empty board", () => {
    expect(readEr([])).toEqual({ schema: { tables: [], relations: [] }, problems: [] });
  });

  it("allows a primary key of several columns", () => {
    const link = box(0, 0, ["user_roles", "user_id: uuid pk", "role_id: uuid pk"]);
    expect(schemaOf(scene(link)).tables[0].columns.every((c) => c.primaryKey)).toBe(true);
  });
});

describe("readEr: mistakes in a table", () => {
  it("needs a table name that is a plain word", () => {
    const bad = box(0, 0, ["my table", "id: uuid pk"]);
    const { schema, problems } = readEr(scene(bad));
    expect(schema).toBeNull();
    expect(problems).toEqual([
      {
        level: "error",
        message:
          'The table name "my table" is not a good name: use letters, digits and _ only, and do not start with a digit.',
        elementIds: [bad.rect.id],
      },
    ]);
  });

  it("notices a first line that looks like a column", () => {
    const bad = box(0, 0, ["id: uuid pk", "email: text"]);
    expect(messages(scene(bad))[0]).toBe(
      'The first line of this table is "id: uuid pk", which looks like a column. Write the table\'s name on the first line.',
    );
  });

  it("says which table and which line has a column that can not be read", () => {
    const bad = box(0, 0, ["users", "id: uuid pk", "email text", "name: strng"]);
    const { problems } = readEr(scene(bad));
    const errors = problems.filter((p) => p.level === "error");
    expect(errors).toHaveLength(2);
    expect(errors[0].message).toContain('Table "users", line 3');
    expect(errors[0].message).toContain('"name: type"');
    expect(errors[1].message).toContain('Table "users", line 4');
    expect(errors[1].message).toContain('Unknown type "strng"');
    expect(errors[0].elementIds).toEqual([bad.rect.id]);
  });

  it("needs a primary key", () => {
    const bad = box(0, 0, ["notes", "text: text"]);
    expect(messages(scene(bad), "error")).toEqual([
      'Table "notes" has no primary key. Mark a column with pk, for example "id: uuid pk".',
    ]);
  });

  it("does not allow two tables with the same name, even in other capitals", () => {
    const a = box(0, 0, ["users", "id: uuid pk"]);
    const b = box(400, 0, ["Users", "id: uuid pk"]);
    const { problems } = readEr(scene(a, b));
    expect(problems).toEqual([
      {
        level: "error",
        message: 'There are two tables called "users". Give one of them another name.',
        elementIds: [a.rect.id, b.rect.id],
      },
    ]);
  });

  it("does not allow two columns with the same name in one table", () => {
    const bad = box(0, 0, ["users", "id: uuid pk", "email: text", "Email: text"]);
    expect(messages(scene(bad), "error")).toEqual([
      'Table "users" has two columns called "email".',
    ]);
  });

  it("reports every table's mistakes, not just the first", () => {
    const a = box(0, 0, ["my table", "id: uuid pk"]);
    const b = box(400, 0, ["notes", "text: text"]);
    expect(messages(scene(a, b), "error")).toHaveLength(2);
  });
});

describe("readEr: arrows are foreign keys", () => {
  it("adds a column to the table the arrow leaves, named after the table it points at", () => {
    const u = users();
    const o = orders();
    const link = arrow(o.rect, u.rect);
    const schema = schemaOf(scene(u, o, link));
    const orderColumns = schema.tables[1].columns;
    expect(orderColumns.map((c) => c.name)).toEqual(["id", "total", "user_id"]);
    expect(orderColumns[2]).toMatchObject({
      type: "uuid", // the type of users' primary key
      nullable: false,
      foreignKey: true,
      references: "users",
      generated: true,
    });
    expect(schema.relations).toEqual([
      { arrowId: link.id, table: "orders", column: "user_id", refTable: "users", refColumn: "id" },
    ]);
  });

  it("uses the singular of the table's name, and snake_case for longer names", () => {
    const categories = box(0, 0, ["order_categories", "id: int pk"]);
    const items = box(400, 0, ["items", "id: int pk"]);
    const schema = schemaOf(scene(categories, items, arrow(items.rect, categories.rect)));
    expect(schema.tables[1].columns.map((c) => c.name)).toEqual(["id", "order_category_id"]);
  });

  it("gives the new column the type behind a serial primary key", () => {
    const a = box(0, 0, ["posts", "id: serial pk"]);
    const b = box(400, 0, ["comments", "id: bigserial pk"]);
    const c = box(800, 0, ["likes", "id: int pk"]);
    const schema = schemaOf(scene(a, b, c, arrow(b.rect, a.rect), arrow(c.rect, b.rect)));
    expect(schema.tables[1].columns.find((col) => col.name === "post_id")?.type).toBe("integer");
    expect(schema.tables[2].columns.find((col) => col.name === "comment_id")?.type).toBe("bigint");
  });

  it("copies the size of the primary key's type", () => {
    const a = box(0, 0, ["codes", "code: varchar(8) pk"]);
    const b = box(400, 0, ["items", "id: int pk"]);
    const schema = schemaOf(scene(a, b, arrow(b.rect, a.rect)));
    expect(schema.tables[1].columns.find((col) => col.name === "code_id")?.type).toBe("varchar(8)");
  });

  it("uses a column that is already there instead of adding a second one", () => {
    const u = users();
    const o = box(400, 0, ["orders", "id: uuid pk", "user_id: uuid fk"]);
    const schema = schemaOf(scene(u, o, arrow(o.rect, u.rect)));
    expect(schema.tables[1].columns.map((c) => c.name)).toEqual(["id", "user_id"]);
    expect(schema.tables[1].columns[1].generated).toBe(false);
    expect(schema.relations[0]).toMatchObject({ table: "orders", column: "user_id" });
  });

  it("uses a column with the usual name even without fk", () => {
    const u = users();
    const o = box(400, 0, ["orders", "id: uuid pk", "user_id: uuid null"]);
    const schema = schemaOf(scene(u, o, arrow(o.rect, u.rect)));
    expect(schema.tables[1].columns).toHaveLength(2);
    expect(schema.tables[1].columns[1]).toMatchObject({ nullable: true, foreignKey: true });
  });

  it("uses a column that says which table it points to, whatever it is called", () => {
    const u = users();
    const p = box(400, 0, ["posts", "id: uuid pk", "author_id: uuid fk users"]);
    const schema = schemaOf(scene(u, p, arrow(p.rect, u.rect)));
    expect(schema.tables[1].columns.map((c) => c.name)).toEqual(["id", "author_id"]);
    expect(schema.relations[0]).toMatchObject({ column: "author_id", refTable: "users" });
  });

  it("matches the table name without caring about capitals", () => {
    const u = users();
    const p = box(400, 0, ["posts", "id: uuid pk", "author_id: uuid fk USERS"]);
    const schema = schemaOf(scene(u, p, arrow(p.rect, u.rect)));
    expect(schema.relations[0].column).toBe("author_id");
  });

  it("gives every arrow its own column when the columns are written", () => {
    const u = users();
    const p = box(400, 0, [
      "posts",
      "id: uuid pk",
      "author_id: uuid fk users",
      "editor_id: uuid fk users",
    ]);
    const schema = schemaOf(scene(u, p, arrow(p.rect, u.rect), arrow(p.rect, u.rect)));
    expect(schema.relations.map((r) => r.column)).toEqual(["author_id", "editor_id"]);
  });

  it("adds the usual column for one arrow and uses a written one for another", () => {
    const u = users();
    const p = box(400, 0, ["posts", "id: uuid pk", "editor_id: uuid fk users"]);
    const schema = schemaOf(scene(u, p, arrow(p.rect, u.rect), arrow(p.rect, u.rect)));
    expect(schema.relations.map((r) => r.column)).toEqual(["editor_id", "user_id"]);
  });

  it("asks for the columns to be written when two arrows would add the same one", () => {
    const u = users();
    const p = box(400, 0, ["posts", "id: uuid pk"]);
    const { schema, problems } = readEr(scene(u, p, arrow(p.rect, u.rect), arrow(p.rect, u.rect)));
    expect(schema).toBeNull();
    expect(problems[0].message).toBe(
      'Table "posts" already has a column called user_id, so this arrow to "users" can not add it. Write the column yourself, for example "author_id: uuid fk users".',
    );
  });

  it("does not take over a column that points at another table", () => {
    const u = users();
    const o = box(400, 0, ["orders", "id: uuid pk", "user_id: uuid fk accounts"]);
    const a = box(800, 0, ["accounts", "id: uuid pk"]);
    const { problems } = readEr(scene(u, o, a, arrow(o.rect, u.rect)));
    expect(problems.filter((p) => p.level === "error")[0].message).toContain(
      'Table "orders" already has a column called user_id',
    );
  });

  it("makes a table's arrow to itself an optional column called parent_id", () => {
    const c = box(0, 0, ["categories", "id: int pk", "name: text"]);
    const schema = schemaOf(scene(c, arrow(c.rect, c.rect)));
    const added = schema.tables[0].columns[2];
    expect(added).toMatchObject({
      name: "parent_id",
      type: "integer",
      nullable: true,
      generated: true,
    });
    expect(schema.relations[0]).toMatchObject({ table: "categories", refTable: "categories" });
  });

  it("works in either direction when the head is at the start", () => {
    const u = users();
    const o = orders();
    const schema = schemaOf(scene(u, o, arrow(u.rect, o.rect, { reversed: true })));
    expect(schema.relations[0]).toMatchObject({ table: "orders", refTable: "users" });
  });

  it("needs the table it points at to have one primary key column", () => {
    const link = box(0, 0, ["user_roles", "user_id: uuid pk", "role_id: uuid pk"]);
    const o = orders();
    expect(messages(scene(link, o, arrow(o.rect, link.rect)), "error")).toEqual([
      'An arrow points at "user_roles", which has more than one primary key column. Arrows to such a table are not supported.',
    ]);
  });

  it("reports a column that says it points at a table that does not exist", () => {
    const p = box(0, 0, ["posts", "id: uuid pk", "author_id: uuid fk nobody"]);
    expect(messages(scene(p), "error")).toEqual([
      'Column "author_id" of table "posts" points at "nobody", but there is no table with that name.',
    ]);
  });

  it("warns about an fk column that no arrow uses, and keeps it as a plain column", () => {
    const u = users();
    const p = box(400, 0, [
      "posts",
      "id: uuid pk",
      "author_id: uuid fk users",
      "owner_id: uuid fk",
    ]);
    const { schema, problems } = readEr(scene(u, p));
    expect(schema?.tables[1].columns).toHaveLength(3);
    expect(problems.map((x) => [x.level, x.message])).toEqual([
      [
        "warning",
        'Column "author_id" of table "posts" is marked fk to "users", but no arrow goes from "posts" to "users". It is kept as a plain column.',
      ],
      [
        "warning",
        'Column "owner_id" of table "posts" is marked fk, but no arrow uses it. It is kept as a plain column.',
      ],
    ]);
    expect(schema?.relations).toEqual([]);
  });
});

describe("readEr: arrows that can not be used", () => {
  it("reports an arrow that is not connected to a table, and makes no schema", () => {
    const u = users();
    const o = orders();
    const loose = arrow(o.rect, u.rect, { unbound: "end" });
    const { schema, problems } = readEr(scene(u, o, loose));
    expect(schema).toBeNull();
    expect(problems).toEqual([
      {
        level: "error",
        message: "An arrow does not end on a table. Drag its end onto a table so it sticks.",
        elementIds: [loose.id],
      },
    ]);
  });

  it("makes a schema in spite of warnings", () => {
    const empty = createElement("rectangle", { x: 900, y: 900, width: 40, height: 40 });
    const { schema, problems } = readEr(scene(users(), empty));
    expect(schema?.tables).toHaveLength(1);
    expect(problems).toHaveLength(1);
    expect(problems[0].level).toBe("warning");
  });

  it("does not pile a second complaint on an arrow that sticks to a broken table", () => {
    const broken = box(0, 0, ["my table", "id: uuid pk"]);
    const o = orders();
    const { problems } = readEr(scene(broken, o, arrow(o.rect, broken.rect)));
    expect(problems.filter((p) => p.level === "error")).toHaveLength(1);
  });
});
