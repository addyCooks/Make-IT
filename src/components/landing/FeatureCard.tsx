import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import type { Feature } from "./content";
import { liftOnHover } from "./motion";

/**
 * One standout feature as a white rounded card: a coloured tag, the words, and a picture of it working.
 * The cards take turns having the picture on the right and on the left.
 */
export function FeatureCard({ feature, index }: { feature: Feature; index: number }) {
  const flip = index % 2 === 1;
  return (
    <section
      id={feature.id}
      data-testid="feature"
      aria-labelledby={`feature-${feature.picture}`}
      className={`motion-reveal ${liftOnHover} scroll-mt-28 rounded-3xl border border-zinc-200 bg-white p-6 shadow-md md:p-10 dark:border-zinc-800 dark:bg-zinc-900`}
    >
      <div className="grid items-center gap-8 md:grid-cols-2 md:gap-12">
        <div className={`flex flex-col gap-4 ${flip ? "md:order-2" : ""}`}>
          <span
            data-testid="feature-tag"
            className="w-fit rounded-full px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: PASTEL_COLORS[feature.tagColor], color: NOTE_INK }}
          >
            {feature.tag}
          </span>
          <h2
            id={`feature-${feature.picture}`}
            className="text-3xl font-bold tracking-tight text-balance sm:text-4xl"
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
          {/* a plain img on purpose: an animated GIF, which the image optimiser would flatten */}
          <img
            src={`/landing/${feature.picture}.gif`}
            alt={feature.alt}
            width={960}
            height={540}
            loading={index === 0 ? "eager" : "lazy"}
            className="h-auto w-full rounded-2xl border border-zinc-200 shadow-sm dark:border-zinc-700"
          />
        </picture>
      </div>
    </section>
  );
}
