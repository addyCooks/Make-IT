import type { Tool } from "@/lib/tools/tools";

/** Simple outline icons, one per tool, drawn with the current text colour. */
const ICONS: Record<Tool, React.ReactNode> = {
  hand: (
    <>
      <path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11" />
      <path d="M11 11V5a1.5 1.5 0 0 1 3 0v6" />
      <path d="M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 3.5-2 6-5.5 6S7 17.5 6.5 15L5.5 12.5" />
    </>
  ),
  select: <path d="M6 4l12 6-5 1.5L11 17z" />,
  rectangle: <rect x="4" y="6" width="16" height="12" rx="2" />,
  diamond: <path d="M12 3l9 9-9 9-9-9z" />,
  ellipse: <ellipse cx="12" cy="12" rx="9" ry="7" />,
  arrow: <path d="M5 19L19 5M10 5h9v9" />,
  line: <path d="M5 19L19 5" />,
  pen: <path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" />,
  text: <path d="M6 6h12M12 6v13M9 19h6" />,
  note: (
    <>
      <path d="M5 5h14v9l-5 5H5z" />
      <path d="M19 14h-5v5" />
      <path d="M8.5 9.5h7M8.5 13h3" />
    </>
  ),
};

export function ToolIcon({ tool }: { tool: Tool }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[tool]}
    </svg>
  );
}
