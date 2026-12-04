import { NOTE_INK, PASTEL_COLORS, PASTEL_NAMES } from "@/lib/style/palette";
import { primaryPill } from "@/components/landing/styles";
import { PRIVACY, type PrivacySection } from "./privacyContent";

/** The coloured number in front of a section's title; the colours go round the palette like the landing page's cards. */
function Badge({ index }: { index: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold"
      style={{
        backgroundColor: PASTEL_COLORS[PASTEL_NAMES[index % PASTEL_NAMES.length]],
        color: NOTE_INK,
      }}
    >
      {index + 1}
    </span>
  );
}

function Section({ section, index }: { section: PrivacySection; index: number }) {
  return (
    <section
      id={section.id}
      data-testid="privacy-section"
      aria-labelledby={`${section.id}-title`}
      className="motion-reveal scroll-mt-28 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-center gap-3">
        <Badge index={index} />
        <h2
          id={`${section.id}-title`}
          className="min-w-0 text-xl font-bold tracking-tight text-balance sm:text-2xl"
        >
          {section.title}
        </h2>
      </div>
      <div className="mt-4 flex flex-col gap-3 text-base leading-relaxed break-words text-zinc-700 dark:text-zinc-300">
        {section.paragraphs?.map((text) => (
          <p key={text}>{text}</p>
        ))}
        {section.items && (
          <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-indigo-500">
            {section.items.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}
        {section.id === "contact" && (
          <a
            href={PRIVACY.contact.href}
            data-testid="privacy-contact"
            rel="noopener noreferrer"
            className={`${primaryPill} mt-2 w-fit`}
          >
            {PRIVACY.contact.label}
          </a>
        )}
      </div>
    </section>
  );
}

/** The list of sections as small pills, each one jumping to its section. */
export function PrivacyContents() {
  return (
    <nav aria-label="On this page" data-testid="privacy-toc" className="mt-8">
      <ul className="flex flex-wrap gap-2">
        {PRIVACY.sections.map((section) => (
          <li key={section.id}>
            <a
              href={`#${section.id}`}
              className="inline-flex rounded-full border border-zinc-300 bg-white/80 px-3.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {section.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Every section of the page, one card each. */
export function PrivacySections() {
  return (
    <div className="mt-10 flex flex-col gap-5">
      {PRIVACY.sections.map((section, index) => (
        <Section key={section.id} section={section} index={index} />
      ))}
    </div>
  );
}
