const WINDOW = 300;

/**
 * Says whether to ignore a tap. Buttons on the board come and go, so the second
 * half of a double tap could land on something else.
 */
export function doubleTapFilter() {
  let last = -Infinity;
  return (at: number, onButton: boolean): boolean => {
    const ignore = at - last < WINDOW;
    if (onButton || ignore) last = at;
    return ignore;
  };
}
