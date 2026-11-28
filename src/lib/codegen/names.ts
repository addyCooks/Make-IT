/**
 * Small helpers for turning the names written on a diagram into the spellings code needs. The rules for
 * singular words are deliberately simple (no dictionary): a name they get wrong can be fixed in the diagram.
 */

/** The lower-case words in a name: "UserProfile", "user_profile" and "user profile" are all user + profile. */
export function words(text: string): string[] {
  const found = text.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g) ?? [];
  return found.map((word) => word.toLowerCase());
}

export const snakeCase = (text: string) => words(text).join("_");

export function camelCase(text: string): string {
  return words(text)
    .map((word, index) => (index === 0 ? word : word[0].toUpperCase() + word.slice(1)))
    .join("");
}

export function pascalCase(text: string): string {
  return words(text)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join("");
}

const IRREGULAR: Record<string, string> = {
  people: "person",
  children: "child",
  men: "man",
  women: "woman",
};

/** Words that end in -ies but are not -y words. */
const IE_WORDS = /(movie|cookie|zombie)s$/;

function singularWord(word: string): string {
  const lower = word.toLowerCase();
  const irregular = IRREGULAR[lower];
  if (irregular)
    return word[0] === word[0].toUpperCase()
      ? irregular[0].toUpperCase() + irregular.slice(1)
      : irregular;
  if (IE_WORDS.test(lower)) return word.slice(0, -1);
  if (lower.length <= 2) return word;
  if (lower.endsWith("ies") && lower.length > 3) return `${word.slice(0, -3)}y`;
  if (lower.endsWith("statuses")) return word.slice(0, -2);
  if (/(ss|x|z|ch|sh)es$/.test(lower)) return word.slice(0, -2);
  if (/(ss|us|is)$/.test(lower)) return word;
  if (lower.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** The singular of a name's last word: "users" -> "user", "order_items" -> "order_item", "categories" -> "category". */
export function singular(name: string): string {
  const match = /^(.*?)([A-Za-z]+)$/.exec(name);
  if (!match) return name;
  return match[1] + singularWord(match[2]);
}

/** A name that is safe to use as a SQL, Prisma or JavaScript word: letters, digits and underscores, not starting with a digit. */
export function isIdentifier(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
}
