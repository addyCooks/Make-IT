import { describe, expect, it } from "vitest";
import { parseColumn, type Column } from "./columns";

function ok(line: string): Column {
  const result = parseColumn(line);
  if (!result.ok) throw new Error(`"${line}" should parse but gave: ${result.error}`);
  return result.column;
}

function error(line: string): string {
  const result = parseColumn(line);
  if (result.ok) throw new Error(`"${line}" should not parse`);
  return result.error;
}

describe("parseColumn: the examples from the plan", () => {
  it('reads "id: uuid pk"', () => {
    expect(ok("id: uuid pk")).toEqual({
      name: "id",
      type: "uuid",
      baseType: "uuid",
      size: null,
      array: false,
      primaryKey: true,
      unique: false,
      nullable: false,
      default: null,
      foreignKey: false,
      references: null,
    });
  });

  it('reads "email: text unique"', () => {
    const column = ok("email: text unique");
    expect(column).toMatchObject({ name: "email", type: "text", unique: true, primaryKey: false });
    expect(column.nullable).toBe(false); // a column needs a value unless it says null
  });
});

describe("parseColumn: types", () => {
  it("keeps a size and writes the type the way SQL does", () => {
    expect(ok("name: varchar(255)")).toMatchObject({
      type: "varchar(255)",
      baseType: "varchar",
      size: "255",
    });
    expect(ok("price: numeric(10, 2)")).toMatchObject({ type: "numeric(10,2)", size: "10,2" });
  });

  it("reads an array type", () => {
    expect(ok("tags: text[]")).toMatchObject({ type: "text[]", baseType: "text", array: true });
  });

  it("is not fussy about capital letters or spaces", () => {
    expect(ok("ID :  UUID   PK")).toMatchObject({ name: "ID", type: "uuid", primaryKey: true });
  });

  it.each([
    ["a: int", "integer"],
    ["a: int4", "integer"],
    ["a: int8", "bigint"],
    ["a: int2", "smallint"],
    ["a: bool", "boolean"],
    ["a: float", "double precision"],
    ["a: float8", "double precision"],
    ["a: float4", "real"],
    ["a: double", "double precision"],
    ["a: decimal(10,2)", "numeric(10,2)"],
  ])("%s is %s", (line, type) => {
    expect(ok(line).type).toBe(type);
  });

  it("explains an unknown type, with a hint for common mistakes", () => {
    expect(error("name: string")).toContain('Unknown type "string"');
    expect(error("name: string")).toContain('"text"');
    expect(error("when: datetime")).toContain('"timestamptz"');
    expect(error("a: foo")).toContain("uuid");
  });

  it("only allows a size on types that take one", () => {
    expect(error("id: uuid(5)")).toContain("does not take a size");
    expect(error("a: varchar(x)")).toContain("(x)");
  });
});

describe("parseColumn: the words after the type", () => {
  it("null and nullable make the column optional", () => {
    expect(ok("bio: text null").nullable).toBe(true);
    expect(ok("bio: text nullable").nullable).toBe(true);
  });

  it("reads defaults: functions, numbers, words and quoted text", () => {
    expect(ok("created_at: timestamptz default now()").default).toBe("now()");
    expect(ok("qty: int default 0").default).toBe("0");
    expect(ok("temp: real default -1.5").default).toBe("-1.5");
    expect(ok("active: boolean default true").default).toBe("true");
    expect(ok("status: text default 'active'").default).toBe("'active'");
    expect(ok("note: text default 'it''s'").default).toBe("'it''s'");
  });

  it("goes on reading after a default", () => {
    const column = ok("status: text default 'a b' unique");
    expect(column.default).toBe("'a b'");
    expect(column.unique).toBe(true);
  });

  it("fk marks a foreign key, and can say which table it points to", () => {
    expect(ok("user_id: uuid fk")).toMatchObject({ foreignKey: true, references: null });
    expect(ok("author_id: uuid fk users")).toMatchObject({ foreignKey: true, references: "users" });
    const column = ok("author_id: uuid fk unique");
    expect(column).toMatchObject({ foreignKey: true, references: null, unique: true });
  });

  it("is not fussy about capital letters in the words", () => {
    expect(ok("id: uuid PK Unique")).toMatchObject({ primaryKey: true, unique: true });
  });
});

describe("parseColumn: lines that can not be read", () => {
  it("needs a colon", () => {
    expect(error("email text")).toContain('"name: type"');
  });

  it("needs a name that is a plain word", () => {
    expect(error(": uuid")).toContain("name");
    expect(error("first name: text")).toContain('"first name"');
    expect(error("1st: text")).toContain('"1st"');
  });

  it("needs a type", () => {
    expect(error("id:")).toContain("type");
    expect(error("id:   ")).toContain("type");
  });

  it("says which word it does not know", () => {
    const message = error("id: uuid primary");
    expect(message).toContain('"primary"');
    expect(message).toContain("pk");
  });

  it("does not allow a primary key to be optional", () => {
    expect(error("id: uuid pk null")).toContain("primary key");
  });

  it("needs a value after default", () => {
    expect(error("a: text default")).toContain("default");
  });

  it("names the column in the message", () => {
    expect(error("email: nope")).toContain('"email"');
  });
});
