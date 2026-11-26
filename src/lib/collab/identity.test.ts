import { describe, expect, it } from "vitest";
import {
  COLLAB_COLORS,
  IDENTITY_KEY,
  createIdentity,
  loadIdentity,
  saveIdentity,
  sanitizeName,
} from "./identity";

/** A storage that remembers in a map (what localStorage does). */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

/** A pretend random number generator that gives these numbers one after the other. */
const sequence = (...numbers: number[]) => {
  let i = 0;
  return () => numbers[i++ % numbers.length];
};

describe("createIdentity", () => {
  it("is a two-word name and a colour from the list", () => {
    const identity = createIdentity(sequence(0.1, 0.9, 0.5));
    expect(identity.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(COLLAB_COLORS).toContain(identity.color);
  });

  it("is the same for the same random numbers and different for different ones", () => {
    expect(createIdentity(sequence(0.2, 0.3, 0.4))).toEqual(
      createIdentity(sequence(0.2, 0.3, 0.4)),
    );
    expect(createIdentity(sequence(0.2, 0.3, 0.4))).not.toEqual(
      createIdentity(sequence(0.8, 0.6, 0.1)),
    );
  });

  it("copes with random numbers at the edges (0 and just under 1)", () => {
    expect(() => createIdentity(() => 0)).not.toThrow();
    expect(() => createIdentity(() => 0.9999999)).not.toThrow();
  });
});

describe("COLLAB_COLORS", () => {
  it("are plain hex colours, all different", () => {
    expect(COLLAB_COLORS.every((c) => /^#[0-9a-f]{6}$/i.test(c))).toBe(true);
    expect(new Set(COLLAB_COLORS).size).toBe(COLLAB_COLORS.length);
  });
});

describe("sanitizeName", () => {
  it("trims, squeezes spaces and keeps it short", () => {
    expect(sanitizeName("  Ada   Lovelace ")).toBe("Ada Lovelace");
    expect(sanitizeName("x".repeat(100))).toHaveLength(24);
  });

  it("gives null for a name with nothing in it", () => {
    expect(sanitizeName("   ")).toBeNull();
    expect(sanitizeName("")).toBeNull();
    expect(sanitizeName(42)).toBeNull();
    expect(sanitizeName(undefined)).toBeNull();
  });

  it("removes control characters", () => {
    expect(sanitizeName("Ada\u0000\u0007 L\nove")).toBe("Ada Love");
  });
});

describe("loadIdentity and saveIdentity", () => {
  it("makes an identity the first time and remembers it", () => {
    const storage = memoryStorage();
    const first = loadIdentity(storage, sequence(0.3, 0.3, 0.3));
    expect(storage.data.has(IDENTITY_KEY)).toBe(true);
    const second = loadIdentity(storage, sequence(0.9, 0.9, 0.9));
    expect(second).toEqual(first);
  });

  it("keeps a name the person chose", () => {
    const storage = memoryStorage();
    const mine = { name: "Grace", color: COLLAB_COLORS[2] };
    saveIdentity(storage, mine);
    expect(loadIdentity(storage)).toEqual(mine);
  });

  it("starts again when what was saved is broken", () => {
    for (const broken of [
      "not json",
      "42",
      '{"name":5,"color":"red"}',
      '{"name":"A","color":"nope"}',
      "null",
    ]) {
      const storage = memoryStorage({ [IDENTITY_KEY]: broken });
      const identity = loadIdentity(storage, sequence(0.5, 0.5, 0.5));
      expect(identity.name).toMatch(/\S/);
      expect(COLLAB_COLORS).toContain(identity.color);
    }
  });

  it("still works when the browser will not let it save (private windows)", () => {
    const storage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => loadIdentity(storage, sequence(0.5, 0.5, 0.5))).not.toThrow();
    expect(() => saveIdentity(storage, { name: "A", color: COLLAB_COLORS[0] })).not.toThrow();
  });
});
