import { createElement, type NewElementProps } from "./create";
import type { ElementType, SceneElement } from "./types";

export type ValidationResult = { ok: true; element: SceneElement } | { ok: false; reason: string };

export type Json = Record<string, unknown>;

const ELEMENT_TYPES = new Set<string>([
  "rectangle",
  "diamond",
  "ellipse",
  "line",
  "arrow",
  "pen",
  "text",
  "sticky",
]);

/** Fields that, when present, must be one of a few words. Anything else could break drawing. */
export const CHOICES: Record<string, readonly unknown[]> = {
  fillStyle: ["hachure", "cross-hatch", "solid"],
  strokeStyle: ["solid", "dashed", "dotted"],
  edges: ["sharp", "round"],
  fontFamily: ["hand", "sans", "mono"],
  textAlign: ["left", "center", "right"],
  startArrowhead: [null, "arrow"],
  endArrowhead: [null, "arrow"],
};

const NUMBER_FIELDS = [
  "angle",
  "strokeWidth",
  "roughness",
  "opacity",
  "seed",
  "version",
  "fontSize",
  "lineHeight",
];
const STRING_FIELDS = ["strokeColor", "backgroundColor", "text"];

/** Is this a plain object (not null, not a list)? */
export const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isPoint = (value: unknown): boolean =>
  isRecord(value) && isNumber(value.x) && isNumber(value.y);
const isBinding = (value: unknown): boolean =>
  value === null || (isRecord(value) && typeof value.elementId === "string");

/**
 * Checks something that is supposed to be an element (read from a file or the clipboard, so it could
 * be anything) field by field. If it is fine, gives back a proper element with any missing style
 * settings filled in; if not, says what is wrong, for example "x must be a number".
 * A wrong value for a choice (like a fill style) is refused rather than guessed, because drawing
 * with it could break. `isDeleted` is kept as it is; what to do with deleted elements is up to the caller.
 */
export function validateElement(value: unknown): ValidationResult {
  const fail = (reason: string): ValidationResult => ({ ok: false, reason });
  if (!isRecord(value)) return fail("it is not an element (an object was expected)");

  if (typeof value.id !== "string" || value.id === "") return fail("it has no id");
  if (typeof value.type !== "string") return fail("its type is missing");
  if (!ELEMENT_TYPES.has(value.type))
    return fail(`"${value.type}" is not a kind of element Make IT knows`);

  for (const key of ["x", "y", "width", "height"]) {
    if (!isNumber(value[key])) return fail(`${key} must be a number`);
  }
  for (const key of NUMBER_FIELDS) {
    if (key in value && !isNumber(value[key])) return fail(`${key} must be a number`);
  }
  for (const key of STRING_FIELDS) {
    if (key in value && typeof value[key] !== "string") return fail(`${key} must be text`);
  }
  if ("isDeleted" in value && typeof value.isDeleted !== "boolean") {
    return fail("isDeleted must be true or false");
  }
  for (const [key, allowed] of Object.entries(CHOICES)) {
    if (key in value && !allowed.includes(value[key])) {
      return fail(`${key} has a value Make IT does not know`);
    }
  }
  if ("groupIds" in value) {
    if (!Array.isArray(value.groupIds) || !value.groupIds.every((g) => typeof g === "string")) {
      return fail("groupIds must be a list of ids");
    }
  }
  if ("points" in value) {
    if (!Array.isArray(value.points) || !value.points.every(isPoint)) {
      return fail("points must be a list of x and y numbers");
    }
  }
  for (const key of ["startBinding", "endBinding"]) {
    if (key in value && !isBinding(value[key])) return fail(`${key} must be empty or name a shape`);
  }

  // createElement fills in whatever is missing
  const element = createElement(
    value.type as ElementType,
    value as unknown as NewElementProps<ElementType>,
  );
  return { ok: true, element: element as SceneElement };
}
