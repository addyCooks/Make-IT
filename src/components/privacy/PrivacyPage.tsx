import Link from "next/link";
import { AuthBar } from "@/components/boards/AuthBar";
import { LandingFooter } from "@/components/landing/LandingEnd";
import { delayed } from "@/components/landing/motion";
import { smallOutlinePill } from "@/components/landing/styles";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import { PRIVACY } from "./privacyContent";
import { PrivacyContents, PrivacySections } from "./PrivacySections";

/**
 * The privacy page: the landing page's look (dots, floating bar, a big heading with an accent), the date it was last changed,
 * a short version in a card, a list of the sections to jump to, and then every section (the words are in privacyContent.ts).
 */
export function PrivacyPage() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="relative flex-1 overflow-x-clip text-zinc-900 dark:text-zinc-50">
        <div
          aria-hidden="true"
          className="bg-dots pointer-events-none absolute inset-x-0 top-0 h-[28rem]"
        />
        <div className="relative">
          <AuthBar
            action={
              <Link href="/board" data-testid="privacy-back" className={smallOutlinePill}>
                Back to the board
              </Link>
            }
          />
          <div className="mx-auto max-w-3xl px-4 pt-12 pb-20 sm:px-6 lg:pt-16">
            <span
              className="motion-pop inline-block rounded-full px-4 py-1.5 text-sm font-semibold"
              style={{ backgroundColor: PASTEL_COLORS.green, color: NOTE_INK }}
            >
              Last updated{" "}
              <time data-testid="privacy-updated" dateTime={PRIVACY.updatedIso}>
                {PRIVACY.updated}
              </time>
            </span>
            <h1
              data-testid="privacy-title"
              style={delayed(60)}
              className="motion-rise mt-5 text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl"
            >
              Your <span className="text-indigo-600 dark:text-indigo-400">privacy</span> at Make IT
            </h1>
            <p
              style={delayed(180)}
              className="motion-rise mt-5 max-w-xl text-lg text-zinc-600 dark:text-zinc-300"
            >
              {PRIVACY.lead}
            </p>

            <section
              data-testid="privacy-short"
              aria-labelledby="privacy-short-title"
              className="motion-reveal mt-8 rounded-3xl border border-indigo-200 bg-indigo-50 p-6 shadow-sm sm:p-8 dark:border-indigo-500/30 dark:bg-indigo-950/40"
            >
              <h2 id="privacy-short-title" className="text-xl font-bold tracking-tight sm:text-2xl">
                The short version
              </h2>
              <ul className="mt-4 flex flex-col gap-3 text-base leading-relaxed break-words text-zinc-800 dark:text-zinc-200">
                {PRIVACY.short.map((text) => (
                  <li key={text} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-2.5 size-2 shrink-0 rounded-full bg-indigo-500"
                    />
                    <span className="min-w-0">{text}</span>
                  </li>
                ))}
              </ul>
            </section>

            <PrivacyContents />
            <PrivacySections />
          </div>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
