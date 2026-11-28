import { describe, expect, it } from "vitest";
import type { SceneElement } from "@/lib/elements/types";
import { readEr } from "./er";
import { arrow, box, type Box } from "./fixtures";
import { generatePrisma } from "./prisma";

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

function prismaOf(elements: SceneElement[]): string {
  const { schema, problems } = readEr(elements);
  if (!schema) throw new Error(problems.map((p) => p.message).join(" | "));
  return generatePrisma(schema);
}

/** The lines of one model, to look at without the rest, with the columns' padding squeezed to one space. */
function model(code: string, name: string): string {
  const match = new RegExp(`model ${name} \\{[\\s\\S]*?\\n\\}`).exec(code);
  if (!match) throw new Error(`no model ${name} in:\n${code}`);
  return match[0].replace(/(\S) {2,}/g, "$1 ");
}

const HEADER = [
  "// Prisma models, generated from the diagram.",
  "// Add the generator and datasource blocks of your project above them.",
  "",
].join("\n");

describe("generatePrisma", () => {
  it("writes the example from the plan: models, relations and the names of the tables", () => {
    const users = box(0, 0, [
      "users",
      "id: uuid pk default gen_random_uuid()",
      "email: text unique",
    ]);
    const orders = box(400, 0, ["orders", "id: serial pk", "total: numeric(10,2) default 0"]);
    expect(prismaOf(scene(users, orders, arrow(orders.rect, users.rect)))).toBe(
      `${HEADER}
model User {
  id     String  @id @default(uuid()) @db.Uuid
  email  String  @unique
  orders Order[]

  @@map("users")
}

model Order {
  id     Int     @id @default(autoincrement())
  total  Decimal @default(0) @db.Decimal(10, 2)
  userId String  @map("user_id") @db.Uuid
  user   User    @relation(fields: [userId], references: [id])

  @@map("orders")
}
`,
    );
  });

  it("is empty for a diagram with no tables", () => {
    expect(generatePrisma({ tables: [], relations: [] })).toBe("");
  });

  it("names a model after its table: singular, in capitals, mapped back to the table", () => {
    const items = box(0, 0, ["order_items", "id: int pk"]);
    const user = box(400, 0, ["User", "id: int pk"]);
    const code = prismaOf(scene(items, user));
    expect(model(code, "OrderItem")).toContain('@@map("order_items")');
    expect(model(code, "User")).not.toContain("@@map"); // the table is already called User
  });

  it("gives two tables that would get one name different model names", () => {
    const a = box(0, 0, ["user", "id: int pk"]);
    const b = box(400, 0, ["users", "id: int pk"]);
    const code = prismaOf(scene(a, b));
    expect(model(code, "User")).toContain('@@map("user")');
    expect(model(code, "User2")).toContain('@@map("users")');
  });

  it("writes camelCase field names and maps them back to the columns", () => {
    const t = box(0, 0, [
      "notes",
      "id: int pk",
      "created_at: timestamptz default now()",
      "title: text",
    ]);
    const text = model(prismaOf(scene(t)), "Note");
    expect(text).toContain(
      'createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)',
    );
    expect(text).toMatch(/\n {2}title String\n/); // nothing to map, nothing after the type
  });

  it.each([
    ["uuid", "String @db.Uuid"],
    ["text", "String"],
    ["varchar(20)", "String @db.VarChar(20)"],
    ["varchar", "String"],
    ["char(2)", "String @db.Char(2)"],
    ["integer", "Int"],
    ["smallint", "Int @db.SmallInt"],
    ["bigint", "BigInt"],
    ["boolean", "Boolean"],
    ["timestamp", "DateTime @db.Timestamp(6)"],
    ["timestamptz", "DateTime @db.Timestamptz(6)"],
    ["date", "DateTime @db.Date"],
    ["time", "DateTime @db.Time(6)"],
    ["real", "Float @db.Real"],
    ["float", "Float"],
    ["numeric(8,2)", "Decimal @db.Decimal(8, 2)"],
    ["numeric(8)", "Decimal @db.Decimal(8, 0)"],
    ["numeric", "Decimal"],
    ["json", "Json @db.Json"],
    ["jsonb", "Json"],
    ["bytea", "Bytes"],
  ])("turns %s into %s", (type, prisma) => {
    const t = box(0, 0, ["things", "id: int pk", `value: ${type}`]);
    const line = model(prismaOf(scene(t)), "Thing")
      .split("\n")
      .find((l) => l.trim().startsWith("value"))!;
    expect(line.trim().replace(/\s+/g, " ")).toBe(`value ${prisma}`);
  });

  it("makes serial columns count up, and makes optional columns optional", () => {
    const t = box(0, 0, ["things", "a: serial pk", "b: bigserial", "c: text null", "d: int"]);
    const text = model(prismaOf(scene(t)), "Thing");
    expect(text).toMatch(/a +Int +@id @default\(autoincrement\(\)\)/);
    expect(text).toMatch(/b +BigInt +@default\(autoincrement\(\)\)/);
    expect(text).toMatch(/c +String\?/);
    expect(text).toMatch(/d +Int\n/);
  });

  it("writes a list for an array column, which is never optional", () => {
    const t = box(0, 0, ["things", "id: int pk", "tags: text[] default '{}'", "nums: int[] null"]);
    const text = model(prismaOf(scene(t)), "Thing");
    expect(text).toMatch(/tags +String\[\] +@default\(\[\]\)/);
    expect(text).toMatch(/nums +Int\[\]\n/);
  });

  it.each([
    ["timestamptz", "now()", "@default(now())"],
    ["uuid", "gen_random_uuid()", "@default(uuid())"],
    ["integer", "0", "@default(0)"],
    ["numeric", "-1.5", "@default(-1.5)"],
    ["boolean", "true", "@default(true)"],
    ["text", "'active'", '@default("active")'],
    ["text", "'it''s'", `@default("it's")`],
    ["date", "current_date", '@default(dbgenerated("current_date"))'],
  ])("turns a %s default of %s into %s", (type, written, prisma) => {
    const t = box(0, 0, ["things", "id: int pk", `v: ${type} default ${written}`]);
    expect(model(prismaOf(scene(t)), "Thing")).toContain(prisma);
  });

  it("keeps a default that does not fit the type as the database's own", () => {
    const t = box(0, 0, ["things", "id: int pk", "when: timestamptz default '2020-01-01'"]);
    expect(model(prismaOf(scene(t)), "Thing")).toContain(`@default(dbgenerated("'2020-01-01'"))`);
  });

  it("writes a primary key of several columns as @@id, and lists the rows on the other side", () => {
    const users = box(0, 0, ["users", "id: uuid pk"]);
    const roles = box(0, 200, ["roles", "id: uuid pk"]);
    const link = box(400, 0, [
      "user_roles",
      "user_id: uuid pk fk users",
      "role_id: uuid pk fk roles",
    ]);
    const code = prismaOf(
      scene(users, roles, link, arrow(link.rect, users.rect), arrow(link.rect, roles.rect)),
    );
    const text = model(code, "UserRole");
    expect(text).toContain("@@id([userId, roleId])");
    expect(text).toContain("user User @relation(fields: [userId], references: [id])");
    expect(model(code, "User")).toContain("userRoles UserRole[]");
  });

  it("makes the other side of a one to one relation a single optional value", () => {
    const users = box(0, 0, ["users", "id: int pk"]);
    const profiles = box(400, 0, ["profiles", "user_id: int pk fk users", "bio: text null"]);
    const code = prismaOf(scene(users, profiles, arrow(profiles.rect, users.rect)));
    expect(model(code, "User")).toContain("profile Profile?");
    expect(model(code, "Profile")).toMatch(/userId +Int +@id @map\("user_id"\)/);
  });

  it("also makes a relation one to one when the key column is only unique", () => {
    const users = box(0, 0, ["users", "id: int pk"]);
    const accounts = box(400, 0, ["accounts", "id: int pk", "user_id: int fk unique"]);
    const code = prismaOf(scene(users, accounts, arrow(accounts.rect, users.rect)));
    expect(model(code, "User")).toContain("account Account?");
    expect(model(code, "Account")).toMatch(/userId Int @unique @map\("user_id"\)/);
  });

  it("makes a relation optional when its column can be null", () => {
    const users = box(0, 0, ["users", "id: int pk"]);
    const posts = box(400, 0, ["posts", "id: int pk", "author_id: int null fk users"]);
    const code = prismaOf(scene(users, posts, arrow(posts.rect, users.rect)));
    const text = model(code, "Post");
    expect(text).toMatch(/authorId +Int\?/);
    expect(text).toMatch(/author +User\? +@relation\(fields: \[authorId\], references: \[id\]\)/);
    expect(model(code, "User")).toContain("posts Post[]");
  });

  it("names every relation when there are two between the same models", () => {
    const users = box(0, 0, ["users", "id: int pk"]);
    const posts = box(400, 0, [
      "posts",
      "id: int pk",
      "author_id: int fk users",
      "editor_id: int fk users",
    ]);
    const code = prismaOf(
      scene(users, posts, arrow(posts.rect, users.rect), arrow(posts.rect, users.rect)),
    );
    const post = model(code, "Post");
    expect(post).toContain(
      'author User @relation("Post_author", fields: [authorId], references: [id])',
    );
    expect(post).toContain(
      'editor User @relation("Post_editor", fields: [editorId], references: [id])',
    );
    const user = model(code, "User");
    expect(user).toContain('postsByAuthor Post[] @relation("Post_author")');
    expect(user).toContain('postsByEditor Post[] @relation("Post_editor")');
  });

  it("writes a table that points at itself with a name for the relation", () => {
    const c = box(0, 0, ["categories", "id: int pk", "name: text"]);
    const text = model(prismaOf(scene(c, arrow(c.rect, c.rect))), "Category");
    expect(text).toMatch(/parentId +Int\? +@map\("parent_id"\)/);
    expect(text).toContain(
      'parent Category? @relation("Category_parent", fields: [parentId], references: [id])',
    );
    expect(text).toContain('children Category[] @relation("Category_parent")');
  });

  it("does not use a field name twice", () => {
    const users = box(0, 0, ["users", "id: int pk"]);
    const posts = box(400, 0, ["posts", "id: int pk", "user: text"]);
    const text = model(prismaOf(scene(users, posts, arrow(posts.rect, users.rect))), "Post");
    expect(text).toMatch(/\n {2}user String\n/);
    expect(text).toContain("userRel");
  });
});
