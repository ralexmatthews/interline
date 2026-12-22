import { useEffect, useState } from "react";

const PAUSE = 600;

/** False for a moment, so a double click cannot also press what comes next. */
export function usePause(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), PAUSE);
    return () => clearTimeout(timer);
  }, []);
  return ready;
}
