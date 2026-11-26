"use client";

import type { Option } from "@/lib/style/options";
import { MIXED } from "@/lib/style/properties";

interface OptionRowProps<T extends string | number> {
  label: string;
  /** The setting's name, used in the test ids: option-<property>-<value>. */
  property: string;
  options: readonly Option<T>[];
  /** The value all selected elements share, MIXED when they differ (then no button is pressed). */
  value: T | typeof MIXED;
  onChange: (value: T) => void;
}

/** A row of buttons where one choice is pressed. */
export function OptionRow<T extends string | number>({
  label,
  property,
  options,
  value,
  onChange,
}: OptionRowProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      <div className="flex gap-1">
        {options.map((option) => {
          const pressed = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              data-testid={`option-${property}-${option.value}`}
              aria-pressed={pressed}
              title={option.title ?? option.label}
              onClick={() => onChange(option.value)}
              className={`min-w-0 flex-1 rounded-md border px-1 py-0.5 text-[11px] focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                pressed
                  ? "border-indigo-500 bg-indigo-100 text-indigo-800 dark:bg-indigo-500/25 dark:text-indigo-100"
                  : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The opacity slider, from see-through (0) to solid (100). */
export function OpacitySlider({
  value,
  onChange,
}: {
  value: number | typeof MIXED;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor="opacity-slider"
        className="flex justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400"
      >
        <span>Opacity</span>
        <span className="tabular-nums">{value === MIXED ? "mixed" : `${value}%`}</span>
      </label>
      <input
        id="opacity-slider"
        type="range"
        data-testid="opacity-slider"
        min={0}
        max={100}
        step={1}
        value={value === MIXED ? 100 : value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-indigo-500"
      />
    </div>
  );
}
