import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The motion rules live in the page's stylesheet, so this reads that file as text.
const css = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");
const flat = css.replace(/\s+/g, " ");

/** The text between the braces of the first block that starts with `header`. */
function blockOf(header: string): string {
  const start = flat.indexOf(header);
  if (start < 0) return "";
  let depth = 0;
  for (let i = flat.indexOf("{", start); i < flat.length; i++) {
    if (flat[i] === "{") depth++;
    if (flat[i] === "}" && --depth === 0) return flat.slice(flat.indexOf("{", start) + 1, i);
  }
  return "";
}

describe("motion tokens", () => {
  it("has three speeds and an easing curve on :root", () => {
    const root = blockOf(":root {");
    for (const name of ["--motion-fast", "--motion-base", "--motion-slow", "--ease-out"]) {
      expect(root, name).toContain(`${name}:`);
    }
  });
});

describe("keyframes and the classes that use them", () => {
  const names = ["fade", "pop", "slide-down", "slide-in", "rise", "float", "canvas-fade"];

  it.each(names)("motion-%s has its keyframes", (name) => {
    expect(flat).toContain(`@keyframes motion-${name} {`);
  });

  it.each(["fade", "pop", "slide-down", "slide-in", "rise", "float"])(
    ".motion-%s plays its keyframes",
    (name) => {
      expect(blockOf(`.motion-${name} {`)).toContain(`animation: motion-${name}`);
    },
  );

  it("rises one after another with --motion-delay", () => {
    expect(blockOf(".motion-rise {")).toContain("var(--motion-delay");
  });

  it("the pop and slide keyframes use transform and opacity only, so they cannot fight Tailwind's translate", () => {
    for (const name of ["pop", "slide-down", "slide-in", "rise"]) {
      const body = blockOf(`@keyframes motion-${name} {`);
      expect(body, name).toContain("transform:");
      expect(body, name).not.toMatch(/(^|[ ;{])(translate|scale|rotate):/);
    }
  });
});

describe("buttons and links", () => {
  it("fade between colours and press down a little", () => {
    const base = blockOf("@layer base {");
    expect(base).toContain("transition-property:");
    expect(base).toContain("var(--motion-fast)");
    expect(base).toContain(":active");
    expect(base).toMatch(/scale: 0\.9\d/);
  });
});

describe("changing theme", () => {
  it("fades colours everywhere while the page has the fading class", () => {
    const fading = blockOf(".theme-fading,");
    expect(fading).toContain("transition-property:");
    expect(fading).toContain("!important");
  });

  it("fades the board's picture too", () => {
    expect(blockOf(".theme-fading canvas {")).toContain("animation: motion-canvas-fade");
  });
});

describe("less motion", () => {
  const reduced = blockOf("@media (prefers-reduced-motion: reduce) {");

  it("has a block for it", () => {
    expect(reduced).not.toBe("");
  });

  it("switches every animation and transition off", () => {
    expect(reduced).toContain("animation: none !important");
    expect(reduced).toContain("transition: none !important");
  });

  it("covers everything, including before and after pieces", () => {
    expect(reduced).toMatch(/\*, \*::before, \*::after/);
  });

  it("stops smooth scrolling", () => {
    expect(reduced).toContain("scroll-behavior: auto !important");
  });
});

describe("the landing page", () => {
  it("lets cards reveal as they scroll into view, only where the browser can and only with motion", () => {
    const supports = blockOf("@supports (animation-timeline: view()) {");
    expect(supports).toContain(".motion-reveal");
    expect(supports).toContain("animation-timeline: view()");
  });
});
