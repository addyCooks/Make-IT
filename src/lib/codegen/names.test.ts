import { describe, expect, it } from "vitest";
import { camelCase, isIdentifier, pascalCase, singular, snakeCase, words } from "./names";

describe("words", () => {
  it("splits on spaces, dashes, underscores and capital letters", () => {
    expect(words("user_profile")).toEqual(["user", "profile"]);
    expect(words("UserProfile")).toEqual(["user", "profile"]);
    expect(words("user profile")).toEqual(["user", "profile"]);
    expect(words("user-profile")).toEqual(["user", "profile"]);
    expect(words("userProfile")).toEqual(["user", "profile"]);
  });

  it("keeps a run of capitals and digits together", () => {
    expect(words("HTTPServer")).toEqual(["http", "server"]);
    expect(words("order2items")).toEqual(["order", "2", "items"]);
  });

  it("is empty for text with no letters or digits", () => {
    expect(words("  --  ")).toEqual([]);
    expect(words("")).toEqual([]);
  });
});

describe("the three spellings", () => {
  it("snake_case", () => {
    expect(snakeCase("OrderItem")).toBe("order_item");
    expect(snakeCase("order items")).toBe("order_items");
  });
  it("camelCase", () => {
    expect(camelCase("user_id")).toBe("userId");
    expect(camelCase("Users")).toBe("users");
    expect(camelCase("created_at")).toBe("createdAt");
  });
  it("PascalCase", () => {
    expect(pascalCase("order_items")).toBe("OrderItems");
    expect(pascalCase("user card")).toBe("UserCard");
    expect(pascalCase("app")).toBe("App");
  });
  it("give an empty string for nothing", () => {
    expect(snakeCase("!!")).toBe("");
    expect(camelCase("!!")).toBe("");
    expect(pascalCase("!!")).toBe("");
  });
});

describe("singular", () => {
  it.each([
    ["users", "user"],
    ["orders", "order"],
    ["categories", "category"],
    ["addresses", "address"],
    ["boxes", "box"],
    ["churches", "church"],
    ["statuses", "status"],
    ["people", "person"],
    ["children", "child"],
    ["movies", "movie"],
    ["OrderStatuses", "OrderStatus"],
  ])("%s -> %s", (plural, one) => {
    expect(singular(plural)).toBe(one);
  });

  it.each(["user", "status", "class", "address", "analysis", "data", "bus"])(
    "leaves %s as it is",
    (word) => {
      expect(singular(word)).toBe(word);
    },
  );

  it("only changes the last word of a longer name", () => {
    expect(singular("order_items")).toBe("order_item");
    expect(singular("OrderItems")).toBe("OrderItem");
    expect(singular("user_categories")).toBe("user_category");
  });

  it("keeps capital letters where they were", () => {
    expect(singular("Users")).toBe("User");
    expect(singular("Categories")).toBe("Category");
  });

  it("does not turn a short word into nothing", () => {
    expect(singular("s")).toBe("s");
    expect(singular("")).toBe("");
  });
});

describe("isIdentifier", () => {
  it("accepts letters, digits and underscores that do not start with a digit", () => {
    expect(isIdentifier("users")).toBe(true);
    expect(isIdentifier("_private")).toBe(true);
    expect(isIdentifier("User2")).toBe(true);
  });
  it("rejects anything else", () => {
    expect(isIdentifier("2fast")).toBe(false);
    expect(isIdentifier("my table")).toBe(false);
    expect(isIdentifier("a-b")).toBe(false);
    expect(isIdentifier("")).toBe(false);
  });
});
