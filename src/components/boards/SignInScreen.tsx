"use client";

import { delayed } from "@/components/landing/motion";
import { smallOutlinePill } from "@/components/landing/styles";
import { NOTE_INK, PASTEL_COLORS, type PastelName } from "@/lib/style/palette";
import { AuthBar } from "./AuthBar";
import { FloatingShape } from "./FloatingShape";
import { SignInPanel } from "./SignInPanel";

/** What an account gives, as small pastel tags (the same ones the landing page uses for its features). */
const PERKS: { label: string; color: PastelName }[] = [
  { label: "Saved boards", color: "yellow" },
  { label: "Share with roles", color: "pink" },
  { label: "Saved interviews", color: "purple" },
  { label: "AI connector", color: "blue" },
];

/** The title's last word gets the indigo accent, like "boards" on the dashboard. */
function splitTitle(title: string): [string, string] {
  const at = title.lastIndexOf(" ");
  return at < 0 ? ["", title] : [title.slice(0, at), title.slice(at + 1)];
}

/**
 * The page somebody sees when a page needs an account and they are not signed in: the landing page's look (dots, floating bar,
 * a big heading with an accent, pastel tags) with the sign-in card beside it. `title` says what they are signing in for.
 */
export function SignInScreen({ next, title }: { next: string; title: string }) {
  const [lead, accent] = splitTitle(title);
  return (
    <main className="relative min-h-screen overflow-x-clip text-zinc-900 dark:text-zinc-50">
      <div
        data-testid="auth-dots"
        aria-hidden="true"
        className="bg-dots pointer-events-none absolute inset-x-0 top-0 h-[34rem]"
      />
      <div className="relative">
        <AuthBar
          action={
            <a href="/board" className={smallOutlinePill}>
              Back to the board
            </a>
          }
        />
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 pt-12 pb-20 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:pt-20">
          <section className="relative min-w-0">
            <span
              className="motion-pop inline-block rounded-full px-4 py-1.5 text-sm font-semibold"
              style={{ backgroundColor: PASTEL_COLORS.green, color: NOTE_INK }}
            >
              Your Make IT account
            </span>
            <h1
              style={delayed(60)}
              className="motion-rise mt-5 text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl"
            >
              {lead} <span className="text-indigo-600 dark:text-indigo-400">{accent}</span>
            </h1>
            <p
              style={delayed(180)}
              className="motion-rise mt-5 max-w-lg text-lg text-zinc-600 dark:text-zinc-300"
            >
              Your boards are saved to your account, and you can share them with other people.
            </p>
            <ul data-testid="sign-in-perks" className="mt-8 flex flex-wrap gap-3">
              {PERKS.map((perk, index) => (
                <li
                  key={perk.label}
                  data-testid="sign-in-perk"
                  style={{
                    ...delayed(300 + index * 80),
                    backgroundColor: PASTEL_COLORS[perk.color],
                    color: NOTE_INK,
                  }}
                  className="motion-pop rounded-full px-4 py-2 text-sm font-semibold shadow-sm"
                >
                  {perk.label}
                </li>
              ))}
            </ul>
            <FloatingShape
              color="pink"
              className="right-2 -bottom-10 size-14 rotate-12 rounded-2xl"
            />
            <FloatingShape
              color="blue"
              className="right-24 -bottom-14 size-10 rounded-full"
              style={delayed(-2500)}
            />
          </section>
          <SignInPanel next={next} />
        </div>
      </div>
    </main>
  );
}
