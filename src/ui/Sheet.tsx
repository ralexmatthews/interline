import type { ReactNode } from "react";
import { gameStore } from "../app/useGame.ts";

export function Sheet(props: { title: string; children: ReactNode }) {
  return (
    <section className="plate sheet" aria-label={props.title}>
      <header>
        <h2>{props.title}</h2>
        <button
          className="close"
          aria-label="Close"
          onClick={() => gameStore.getState().openSheet(null)}
        >
          ×
        </button>
      </header>
      {props.children}
    </section>
  );
}
