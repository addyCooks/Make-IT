import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import { ALSO } from "./content";
import { liftOnHover } from "./motion";

/** The smaller features as six pastel cards, like a wall of sticky notes. */
export function AlsoCards() {
  return (
    <section
      id="more"
      aria-labelledby="also"
      className="mx-auto w-full max-w-6xl scroll-mt-28 px-4 py-16 sm:px-6"
    >
      <h2 id="also" className="text-3xl font-bold tracking-tight sm:text-4xl">
        And it is a good whiteboard
      </h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ALSO.map((card) => (
          <li
            key={card.title}
            data-testid="also-card"
            className={`motion-reveal ${liftOnHover} rounded-2xl p-6 shadow-sm`}
            style={{ backgroundColor: PASTEL_COLORS[card.color], color: NOTE_INK }}
          >
            <h3 className="text-lg font-semibold">{card.title}</h3>
            <p className="mt-1 text-sm">{card.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
