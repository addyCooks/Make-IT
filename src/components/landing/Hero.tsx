import Link from "next/link";
import { DECORATIONS } from "./content";
import { DecorItem } from "./DecorItem";
import { delayed } from "./motion";
import { primaryPill, secondaryPill } from "./styles";

/**
 * The top of the page: a big headline on a dotted page like the board, with coloured shapes and sticky notes
 * floating beside it. On a wide screen all of them float; on a smaller one only a few sit in a row above the headline.
 */
export function Hero() {
  return (
    <section
      data-testid="hero"
      className="relative overflow-hidden px-4 pt-14 pb-20 sm:px-6 sm:pt-20 sm:pb-28"
    >
      {/* the dots are their own layer, so that fading them out at the bottom does not fade the notes too */}
      <div data-testid="hero-dots" aria-hidden="true" className="bg-dots absolute inset-0" />
      <div className="hidden xl:block">
        {DECORATIONS.map((item, index) => (
          <DecorItem key={index} item={item} floating index={index} />
        ))}
      </div>

      <div className="relative mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
        <div className="flex items-center justify-center gap-8 xl:hidden">
          {DECORATIONS.filter((item) => item.phone).map((item, index) => (
            <DecorItem key={index} item={item} floating={false} index={index} />
          ))}
        </div>
        <h1
          style={delayed(100)}
          className="motion-rise text-5xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl lg:text-7xl"
        >
          Draw the design.
          <br />
          <span data-testid="headline-accent" className="text-indigo-600 dark:text-indigo-400">
            Make it real.
          </span>
        </h1>
        <p
          style={delayed(240)}
          className="motion-rise max-w-xl text-lg text-zinc-600 dark:text-zinc-300"
        >
          A hand-drawn whiteboard for developers. Practise system design interviews with an AI, turn
          diagrams into code, branch your board like Git, and let Claude draw on it.
        </p>
        <div
          style={delayed(380)}
          className="motion-rise mt-2 flex flex-wrap items-center justify-center gap-3"
        >
          <Link href="/board" data-testid="open-board" className={primaryPill}>
            Open the board
          </Link>
          <a href="#interview" className={secondaryPill}>
            See what it does
          </a>
        </div>
        <p style={delayed(500)} className="motion-rise text-sm text-zinc-500 dark:text-zinc-400">
          No account needed to start drawing.
        </p>
      </div>
    </section>
  );
}
