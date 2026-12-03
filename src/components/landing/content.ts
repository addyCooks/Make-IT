import type { PastelName } from "@/lib/style/palette";

/** The words, links and decorations of the landing page. They live here, away from the markup, so they can be tested. */

export interface Feature {
  /** The anchor the top bar jumps to (the page address ends in #interview, for example). */
  id: "interview" | "code" | "branches";
  /** The name of the picture files in public/landing (an animation and a still one). */
  picture: "interview" | "code" | "branches";
  /** The small coloured label above the title. */
  tag: string;
  tagColor: PastelName;
  title: string;
  lead: string;
  points: string[];
  alt: string;
}

export const FEATURES: Feature[] = [
  {
    id: "interview",
    picture: "interview",
    tag: "AI interviewer",
    tagColor: "purple",
    title: "Practice a system design interview",
    lead: "Pick a topic like “Design WhatsApp”, start the clock and draw your design. An AI interviewer looks at what is on your board and asks about it, one question at a time.",
    points: [
      "Answer in the chat while you keep drawing.",
      "Finish and get a score for scalability, reliability, data design and communication, with what went well and what to fix.",
      "Past interviews are saved to your account.",
    ],
    alt: "The board with two boxes, a phone app and a chat server joined by an arrow. A panel on the right shows the interview topic, a running clock, the interviewer's question about the drawing, the reply, and at the end a score card.",
  },
  {
    id: "code",
    picture: "code",
    tag: "Diagram to code",
    tagColor: "blue",
    title: "Turn a diagram into code",
    lead: "Draw a table as a rectangle: its name on the first line, one column on each line after it. An arrow between two tables is a foreign key. The code appears next to your drawing as you draw.",
    points: [
      "An ER diagram becomes SQL and a Prisma schema.",
      "A component tree becomes folders and files, which you can download as a zip.",
      "When something cannot be converted, it says what and where.",
    ],
    alt: "Two boxes on the board, users and orders, joined by an arrow. A panel on the right shows the generated SQL with a CREATE TABLE for each, and then the same drawing as a Prisma schema with a model for each.",
  },
  {
    id: "branches",
    picture: "branches",
    tag: "Git-style branches",
    tagColor: "green",
    title: "Branch your board like code",
    lead: "Fork the board to try an idea without losing the original. Look at the two versions side by side, and merge the branch back when you like it.",
    points: [
      "Compare shows what was added, moved, changed and removed, shape by shape.",
      "Merge asks you to choose when both sides changed the same thing.",
      "Snapshots let you go back to how the board looked earlier.",
    ],
    alt: "A board with a monolith box and a database box. The branch menu creates a new branch called split into services, two more boxes are drawn on it, then a compare window lists what changed and a merge window offers to bring the branch back.",
  },
];

/** The links in the middle of the top bar: one jump to each feature. */
export const NAV_LINKS = [
  { label: "Practice interviews", href: "#interview" },
  { label: "Diagram to code", href: "#code" },
  { label: "Branches", href: "#branches" },
  { label: "AI connector", href: "#connector" },
];

export interface AlsoCard {
  title: string;
  text: string;
  color: PastelName;
}

/** The smaller features, one pastel card each (the colours come in the palette's order). */
export const ALSO: AlsoCard[] = [
  {
    title: "Hand-drawn look",
    text: "Rectangles, diamonds, ellipses, arrows that stay stuck to shapes, pen and text.",
    color: "yellow",
  },
  {
    title: "Draw together",
    text: "Share a link and see everybody's cursor. It works offline and catches up later.",
    color: "pink",
  },
  {
    title: "Roles",
    text: "Sign in, keep saved boards, and make people owners, editors or viewers.",
    color: "blue",
  },
  {
    title: "Fast",
    text: "60 frames per second with 5,000 shapes on the board.",
    color: "green",
  },
  {
    title: "On your phone",
    text: "Draw with a finger, pan, and pinch to zoom.",
    color: "purple",
  },
  {
    title: "For everybody",
    text: "Keyboard shortcuts (press ?), screen reader names, and a dark theme.",
    color: "orange",
  },
  {
    title: "Sticky notes",
    text: "Coloured, slightly tilted notes whose words shrink to fit, for the ideas that are not shapes.",
    color: "yellow",
  },
  {
    title: "Export and open",
    text: "Save a drawing as a PNG, an SVG or a .makeit file, and open a .makeit file again later.",
    color: "pink",
  },
  {
    title: "Saved boards",
    text: "My boards keeps every board in your account, to open again from anywhere you sign in.",
    color: "blue",
  },
  {
    title: "Practice history",
    text: "My practice interviews lists each one you finished, with its score, the chat and the board as the AI saw it.",
    color: "green",
  },
  {
    title: "Edit like a pro",
    text: "Select, move, resize, rotate and group shapes, work in layers, copy and paste, undo and redo.",
    color: "purple",
  },
  {
    title: "Files in a folder",
    text: "A local MCP server lets an AI agent draw on .makeit files on your computer: no account, no network.",
    color: "orange",
  },
];

export type DecorationKind = "square" | "circle" | "diamond" | "note" | "tag" | "squiggle";

export interface Decoration {
  kind: DecorationKind;
  color: PastelName;
  /** Which side of the headline it floats on, and how far in from that edge of the page (percent of the width). */
  side: "left" | "right";
  offset: number;
  /** How far down the top section it sits (percent of its height). */
  top: number;
  /** Its width in pixels. */
  size: number;
  /** The tilt in degrees. */
  rotate: number;
  /** The words on a note or a tag. */
  text?: string;
  /** Drawn with the blue handles of a selected shape, like on the board. */
  selected?: boolean;
  /** Also shown on a phone (a few only: there is little room). */
  phone: boolean;
}

/** The shapes and notes that float beside the headline: a bit of the board, spilling onto the page. */
export const DECORATIONS: Decoration[] = [
  {
    kind: "square",
    color: "purple",
    side: "left",
    offset: 6,
    top: 10,
    size: 84,
    rotate: 14,
    phone: true,
  },
  {
    kind: "note",
    color: "yellow",
    side: "left",
    offset: 3,
    top: 56,
    size: 148,
    rotate: -6,
    text: "Design WhatsApp",
    phone: false,
  },
  {
    kind: "diamond",
    color: "pink",
    side: "left",
    offset: 11,
    top: 36,
    size: 62,
    rotate: 8,
    phone: false,
  },
  {
    kind: "circle",
    color: "orange",
    side: "right",
    offset: 8,
    top: 30,
    size: 88,
    rotate: 0,
    selected: true,
    phone: true,
  },
  {
    kind: "note",
    color: "blue",
    side: "right",
    offset: 4,
    top: 64,
    size: 148,
    rotate: 5,
    text: "Add a cache?",
    phone: false,
  },
  {
    kind: "tag",
    color: "green",
    side: "right",
    offset: 7,
    top: 8,
    size: 128,
    rotate: -4,
    text: "AI interviewer",
    phone: false,
  },
  {
    kind: "squiggle",
    color: "purple",
    side: "left",
    offset: 14,
    top: 76,
    size: 92,
    rotate: -8,
    phone: false,
  },
];
