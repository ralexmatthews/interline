/** Drawn on a square of 24 by 24, as lines in the color of the text. */
const LINES = {
  drive: [
    "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0",
    "M9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0",
    "M3.4 10.5L9.6 11.4M20.6 10.5L14.4 11.4M12 14.5V21",
  ],
  route: [
    "M3.5 19a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0",
    "M15.5 5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0",
    "M8.5 19H17a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8.5",
  ],
  jobs: ["M4 8l8-4.5L20 8v8.5L12 21l-8-4.5z", "M4 8l8 4.5L20 8M12 12.5V21"],
  buy: [
    "M12 2.5v19",
    "M17 8c-.7-1.9-2.6-2.8-5-2.8c-2.8 0-4.8 1.2-4.8 3.3c0 4.7 10 2.2 10 7c0 2.2-2.2 3.3-5.2 3.3c-2.7 0-4.7-1-5.3-3",
  ],
  sleep: [
    "M3 5v14M3 16h18M21 19v-5.5a3 3 0 0 0-3-3h-7V16",
    "M5.3 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0",
  ],
  undo: ["M9 14L4 9l5-5", "M4 9h10a5.5 5.5 0 0 1 0 11h-4"],
  clear: ["M6 6l12 12M18 6L6 18"],
  auto: [
    "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0",
    "M8.5 16L12 7.5L15.5 16M9.7 13.2h4.6",
  ],
  done: ["M5 12.5l4.5 4.5L19 7.5"],
  back: ["M15 5l-7 7l7 7"],
  stop: ["M6.5 6.5h11v11h-11z"],
  skip: ["M5 5.5l6.5 6.5L5 18.5M12.5 5.5L19 12l-6.5 6.5"],
  road: ["M8 4L4 20M16 4l4 16M12 4.5v2.5M12 11v2.5M12 17.5V20"],
} as const;
export type IconName = keyof typeof LINES;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {LINES[name].map((line) => (
        <path key={line} d={line} />
      ))}
    </svg>
  );
}
