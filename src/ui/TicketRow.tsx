import { gameStore } from "../app/useGame.ts";
import type { Ticket } from "../engine/index.ts";
import { money, plural } from "./describe.ts";

export function TicketRow({ ticket }: { ticket: Ticket }) {
  return (
    <button
      className="ticket"
      onClick={() =>
        gameStore.getState().select({ kind: "ticket", ticket: ticket.id })
      }
    >
      <span>
        {ticket.from} → <b>{ticket.to}</b>
      </span>
      <span>
        {plural(ticket.spaces, "space")} <b>{money(ticket.payout)}</b>
      </span>
    </button>
  );
}
