import Link from "next/link";

interface Feature {
  /** The name of the picture files in public/landing (an animation and a still one). */
  picture: "interview" | "code" | "branches";
  title: string;
  lead: string;
  points: string[];
  alt: string;
}

const FEATURES: Feature[] = [
  {
    picture: "interview",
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
    picture: "code",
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
    picture: "branches",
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

const ALSO = [
  [
    "Hand-drawn look",
    "Rectangles, diamonds, ellipses, arrows that stay stuck to shapes, pen and text.",
  ],
  [
    "Draw together",
    "Share a link and see everybody's cursor. It works offline and catches up later.",
  ],
  ["Roles", "Sign in, keep saved boards, and make people owners, editors or viewers."],
  ["Fast", "60 frames per second with 5,000 shapes on the board."],
  ["On your phone", "Draw with a finger, pan, and pinch to zoom."],
  ["For everybody", "Keyboard shortcuts (press ?), screen reader names, and a dark theme."],
];

const button =
  "inline-flex items-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-20 px-4 py-12 sm:px-6 sm:py-20">
        <section className="flex flex-col items-center gap-4 text-center">
          {/* the logo is the heading; the picture's own words ("Make IT") are the heading's name, and the matching dark-theme picture is shown instead in the dark theme */}
          <h1 className="flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- an SVG logo: the image optimiser has nothing to do */}
            <img
              src="/brand/make-it-logo.svg"
              alt="Make IT"
              width={312}
              height={104}
              className="h-20 w-auto sm:h-24 dark:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element -- an SVG logo: the image optimiser has nothing to do */}
            <img
              src="/brand/make-it-logo-on-dark.svg"
              alt="Make IT"
              width={312}
              height={104}
              className="hidden h-20 w-auto sm:h-24 dark:block"
            />
          </h1>
          <p className="max-w-xl text-xl text-zinc-700 dark:text-zinc-300">
            A hand-drawn whiteboard for developers.
          </p>
          <p className="max-w-xl text-zinc-600 dark:text-zinc-400">
            Draw a design, practice explaining it to an AI interviewer, turn it into code, and
            branch it like Git. Inspired by Excalidraw.
          </p>
          <Link href="/board" data-testid="open-board" className={`${button} mt-2`}>
            Open the board
          </Link>
        </section>

        {FEATURES.map((feature, index) => (
          <section
            key={feature.picture}
            data-testid="feature"
            aria-labelledby={`feature-${feature.picture}`}
            className="grid items-center gap-8 md:grid-cols-2"
          >
            <div className={`flex flex-col gap-4 ${index % 2 === 1 ? "md:order-2" : ""}`}>
              <h2
                id={`feature-${feature.picture}`}
                className="text-3xl font-semibold tracking-tight"
              >
                {feature.title}
              </h2>
              <p className="text-zinc-700 dark:text-zinc-300">{feature.lead}</p>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-zinc-600 dark:text-zinc-400">
                {feature.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
            {/* someone who asked their device for less motion gets the still picture instead of the animation */}
            <picture>
              <source
                media="(prefers-reduced-motion: reduce)"
                srcSet={`/landing/${feature.picture}-poster.png`}
              />
              <img
                src={`/landing/${feature.picture}.gif`}
                alt={feature.alt}
                width={960}
                height={540}
                loading={index === 0 ? "eager" : "lazy"}
                className="h-auto w-full rounded-xl border border-zinc-300 shadow-sm dark:border-zinc-700"
              />
            </picture>
          </section>
        ))}

        <section aria-labelledby="also" className="flex flex-col gap-6">
          <h2 id="also" className="text-2xl font-semibold tracking-tight">
            And it is a good whiteboard
          </h2>
          <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {ALSO.map(([name, text]) => (
              <div key={name}>
                <dt className="font-medium">{name}</dt>
                <dd className="text-sm text-zinc-600 dark:text-zinc-400">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="flex flex-col items-center gap-3 text-center">
          <p className="text-lg text-zinc-700 dark:text-zinc-300">
            No account needed to start drawing.
          </p>
          <Link href="/board" data-testid="open-board" className={button}>
            Open the board
          </Link>
        </section>
      </main>

      <footer className="border-t border-zinc-200 px-4 py-6 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        Inspired by Excalidraw. Make IT is an independent project with its own code.
      </footer>
    </div>
  );
}
