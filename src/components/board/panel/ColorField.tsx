"use client";

import { useState } from "react";
import { normalizeHex } from "@/lib/style/color";
import { PASTEL_COLORS, PASTEL_NAMES } from "@/lib/style/palette";
import { MIXED } from "@/lib/style/properties";
import { themeColor, themeFill } from "@/lib/style/theme";
import { useThemeStore } from "@/store/themeStore";

/** The Random button's face: the six pastels, one after the other round a circle. */
const RAINBOW = `conic-gradient(${PASTEL_NAMES.map((name, index) => {
  const start = Math.round((index / PASTEL_NAMES.length) * 100);
  const end = Math.round(((index + 1) / PASTEL_NAMES.length) * 100);
  return `${PASTEL_COLORS[name]} ${start}% ${end}%`;
}).join(", ")})`;

interface ColorFieldProps {
  label: string;
  /** Prefix for the test ids: "stroke" gives stroke-swatch-#e03131 and stroke-hex. */
  testPrefix: string;
  colors: readonly string[];
  /** The colour all selected elements share, MIXED when they differ. */
  value: string | typeof MIXED;
  onChange: (color: string) => void;
  /** An extra "Random" button after the colours: it is pressed while the random choice is on. */
  randomSwatch?: { pressed: boolean; onChoose: () => void };
  /** The colours are drawn as they are in both themes (sticky notes keep their paper colour), so the swatches are not darkened either. */
  plain?: boolean;
}

/** The hex code box. It is remounted (see `key`) whenever the colour changes from outside. */
function HexInput({
  value,
  testId,
  label,
  onCommit,
}: {
  value: string;
  testId: string;
  label: string;
  onCommit: (color: string) => void;
}) {
  const shown = value === MIXED || value === "transparent" ? "" : value;
  const [text, setText] = useState(shown);

  const commit = () => {
    const hex = normalizeHex(text);
    if (hex === null)
      setText(shown); // not a colour: put back what was there
    else if (hex !== value) onCommit(hex);
    else setText(hex);
  };

  return (
    <input
      type="text"
      data-testid={testId}
      aria-label={`${label} hex code`}
      placeholder={value === "transparent" ? "none" : "#rrggbb"}
      spellCheck={false}
      maxLength={9}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
        else if (event.key === "Escape") {
          setText(shown);
          event.currentTarget.blur();
        }
      }}
      className="w-[5.5rem] rounded-md border border-zinc-300 bg-white px-1.5 py-0.5 font-mono text-xs text-zinc-800 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
    />
  );
}

/** A row of colour swatches and a box for typing any colour code. */
export function ColorField({
  label,
  testPrefix,
  colors,
  value,
  onChange,
  randomSwatch,
  plain = false,
}: ColorFieldProps) {
  // a swatch shows the colour as it will look on the board in the current theme (a background is drawn differently from ink)
  const theme = useThemeStore((state) => state.theme);
  const fillSwatch = testPrefix === "background";
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
        <HexInput
          key={String(value)}
          value={value}
          testId={`${testPrefix}-hex`}
          label={label}
          onCommit={onChange}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {colors.map((color) => {
          const pressed = value === color;
          const none = color === "transparent";
          return (
            <button
              key={color}
              type="button"
              data-testid={`${testPrefix}-swatch-${color}`}
              aria-pressed={pressed}
              aria-label={none ? `${label}: none` : `${label} ${color}`}
              title={none ? "No fill" : color}
              onClick={() => onChange(color)}
              style={
                none
                  ? {
                      backgroundImage:
                        "linear-gradient(135deg, transparent 45%, #e03131 45%, #e03131 55%, transparent 55%)",
                    }
                  : {
                      backgroundColor: plain
                        ? color
                        : fillSwatch
                          ? themeFill(color, theme)
                          : themeColor(color, theme),
                    }
              }
              className={`size-[22px] rounded-md border focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                pressed
                  ? "border-indigo-500 ring-2 ring-indigo-400"
                  : "border-zinc-300 dark:border-zinc-600"
              }`}
            />
          );
        })}
        {randomSwatch && (
          <button
            type="button"
            data-testid={`${testPrefix}-swatch-random`}
            aria-pressed={randomSwatch.pressed}
            aria-label={`${label}: random pastel colours`}
            title="Random pastel colours"
            onClick={randomSwatch.onChoose}
            style={{ backgroundImage: RAINBOW }}
            className={`size-[22px] rounded-md border focus-visible:outline-2 focus-visible:outline-indigo-500 ${
              randomSwatch.pressed
                ? "border-indigo-500 ring-2 ring-indigo-400"
                : "border-zinc-300 dark:border-zinc-600"
            }`}
          />
        )}
      </div>
    </div>
  );
}
