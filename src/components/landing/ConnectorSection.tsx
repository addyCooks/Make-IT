import { NOTE_INK, PASTEL_COLORS, PASTEL_NAMES } from "@/lib/style/palette";
import { CONNECTOR } from "./connectorContent";
import { ConnectorAddress } from "./ConnectorAddress";
import { liftOnHover } from "./motion";

/** The colours of the three numbered circles. */
const STEP_COLORS = ["yellow", "blue", "green"] as const;

/**
 * The AI connector as a big white card like the three standout features, but with steps instead of a picture: the address
 * to paste, how to start in three steps, the ten tools, and what the connector can never do.
 */
export function ConnectorSection() {
  return (
    <section
      id={CONNECTOR.id}
      data-testid="connector"
      aria-labelledby="connector-title"
      className={`motion-reveal ${liftOnHover} scroll-mt-28 rounded-3xl border border-zinc-200 bg-white p-6 shadow-md md:p-10 dark:border-zinc-800 dark:bg-zinc-900`}
    >
      <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="flex min-w-0 flex-col gap-4">
          <span
            className="w-fit rounded-full px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: PASTEL_COLORS[CONNECTOR.tagColor], color: NOTE_INK }}
          >
            {CONNECTOR.tag}
          </span>
          <h2
            id="connector-title"
            className="text-3xl font-bold tracking-tight text-balance sm:text-4xl"
          >
            {CONNECTOR.title}
          </h2>
          <p className="text-zinc-700 dark:text-zinc-300">{CONNECTOR.lead}</p>
          <ConnectorAddress path={CONNECTOR.path} />
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{CONNECTOR.local}</p>
        </div>

        <ol className="flex min-w-0 flex-col gap-3">
          {CONNECTOR.steps.map((step, index) => (
            <li
              key={step.title}
              data-testid="connector-step"
              className="flex gap-4 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-700"
            >
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                style={{ backgroundColor: PASTEL_COLORS[STEP_COLORS[index]], color: NOTE_INK }}
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-8 border-t border-zinc-200 pt-6 dark:border-zinc-700">
        <h3 className="font-semibold">{CONNECTOR.toolsTitle}</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {CONNECTOR.tools.map((tool, index) => (
            <li
              key={tool.name}
              data-testid="connector-tool"
              className="rounded-full px-3 py-1.5 text-sm font-medium"
              style={{
                backgroundColor: PASTEL_COLORS[PASTEL_NAMES[index % PASTEL_NAMES.length]],
                color: NOTE_INK,
              }}
            >
              {tool.label}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">{CONNECTOR.limits}</p>
      </div>
    </section>
  );
}
