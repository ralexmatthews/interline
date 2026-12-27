import { useMemo } from "react";
import { renderSVG } from "uqr";
import { INK, PAPER } from "./colors.ts";

export function Qr({ text, label }: { text: string; label: string }) {
  const image = useMemo(() => {
    const svg = renderSVG(text, { blackColor: INK, whiteColor: PAPER });
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }, [text]);
  return <img className="qr" src={image} alt={label} />;
}
