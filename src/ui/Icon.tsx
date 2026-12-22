import type { ReactNode } from "react";

const line = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 3.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const SHAPES = {
  arrow: <path d="M3 12h15M12 5l7 7-7 7" {...line} />,
  hammer: (
    <>
      <path d="M4 20.5 13 11" {...line} />
      <path d="M9.5 6.5 14 2.5l7 7-3.6 4z" fill="currentColor" />
    </>
  ),
  flag: (
    <path
      d="M6 22V3h12l-3.5 4.5L18 12H6"
      {...line}
      strokeWidth={2.4}
      fill="currentColor"
    />
  ),
  wrench: (
    <>
      <path d="M14 9.5 5 18.5" {...line} strokeWidth={4.4} />
      <path d="M20 4.5a5 5 0 1 0 0 7l-3.4-3.5z" fill="currentColor" />
    </>
  ),
  home: <path d="M12 3 2.5 11.5H5V21h14v-9.5h2.5z" fill="currentColor" />,
  train: (
    <path
      d="M3 4h7v5h6V5h3v4a3 3 0 0 1 2 3v5H3zM5 18h4v3H5zm9 0h4v3h-4z"
      fill="currentColor"
    />
  ),
} satisfies Record<string, ReactNode>;

export function Icon({ name }: { name: keyof typeof SHAPES }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  );
}
