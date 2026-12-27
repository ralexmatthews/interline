// Checks what the app sends. Only the server loads this.
import * as v from "valibot";
import { UPGRADES, type Action } from "../engine/index.ts";
import { MAX_NAME_LENGTH, MAX_ROUTE, type ClientMsg } from "./protocol.ts";

/** Postgres cannot store everything a string can hold. */
const storable = (text: string): boolean =>
  text.isWellFormed() && !/\p{Cc}/u.test(text);
const shortText = v.pipe(v.string(), v.maxLength(64), v.check(storable));
const int = v.pipe(v.number(), v.integer());
const seat = v.pipe(int, v.minValue(0));
const name = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(1),
  v.maxLength(MAX_NAME_LENGTH),
  v.check(storable),
);

const player = shortText;
const bare = <T extends Action["type"]>(type: T) =>
  v.strictObject({ type: v.literal(type), player });

const ActionSchema = v.variant("type", [
  v.strictObject({ type: v.literal("chooseStart"), player, city: shortText }),
  v.strictObject({ type: v.literal("drive"), player, to: shortText }),
  bare("pickUp"),
  v.strictObject({
    type: v.literal("buyHighway"),
    player,
    highway: shortText,
  }),
  v.strictObject({
    type: v.literal("buyUpgrade"),
    player,
    upgrade: v.picklist(UPGRADES),
  }),
  bare("startRun"),
  v.strictObject({ type: v.literal("endDay"), player, highway: shortText }),
]);

const StepsSchema = v.pipe(
  v.array(
    v.strictObject({
      spot: shortText,
      sleep: v.optional(v.boolean()),
      leg: v.optional(v.boolean()),
      buy: v.optional(shortText),
    }),
  ),
  v.maxLength(MAX_ROUTE),
);

const auth = v.variant("kind", [
  v.strictObject({ kind: v.literal("host"), token: shortText }),
  v.strictObject({ kind: v.literal("seat"), token: shortText }),
  v.strictObject({ kind: v.literal("view") }),
]);

const ClientMsgSchema = v.variant("t", [
  v.strictObject({
    t: v.literal("hello"),
    proto: int,
    buildId: shortText,
    code: shortText,
    auth,
  }),
  v.strictObject({ t: v.literal("join"), name }),
  v.strictObject({ t: v.literal("rename"), name }),
  v.strictObject({ t: v.literal("leaveSeat") }),
  v.strictObject({ t: v.literal("reclaimSeat"), rejoinCode: shortText }),
  v.strictObject({ t: v.literal("reclaimHost"), rejoinCode: shortText }),
  v.strictObject({ t: v.literal("addBot") }),
  v.strictObject({ t: v.literal("removeSeat"), seat, rev: int }),
  v.strictObject({ t: v.literal("start") }),
  v.strictObject({
    t: v.literal("action"),
    id: shortText,
    action: ActionSchema,
  }),
  v.strictObject({
    t: v.literal("route"),
    id: shortText,
    plan: v.optional(v.strictObject({ from: shortText, steps: StepsSchema })),
    auto: v.optional(v.boolean()),
    going: v.optional(v.boolean()),
  }),
  v.strictObject({ t: v.literal("standIn"), seat, on: v.boolean() }),
  v.strictObject({ t: v.literal("revealCodes") }),
  v.strictObject({ t: v.literal("ping"), n: int }),
]);

/** Merges intersections, which would count as different from plain types. */
type Flat<T> = T extends object ? { [K in keyof T]: Flat<T[K]> } : T;
type Same<A, B> =
  (<T>() => T extends Flat<A> ? 1 : 2) extends <T>() => T extends Flat<B>
    ? 1
    : 2
    ? true
    : false;
// The build fails if what is checked and what is typed ever differ.
true satisfies Same<v.InferOutput<typeof ClientMsgSchema>, ClientMsg>;

export type ParseResult =
  { ok: true; msg: ClientMsg } | { ok: false; error: string };

export function parseClientMsg(raw: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Not JSON" };
  }
  const result = v.safeParse(ClientMsgSchema, data);
  if (result.success) return { ok: true, msg: result.output };
  return { ok: false, error: result.issues[0]?.message ?? "Invalid message" };
}
