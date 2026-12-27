import { describe } from "vitest";
import { testRoomStore } from "./contract.ts";
import { createMemoryRoomStore } from "./memory.ts";

describe("rooms in memory", () => {
  testRoomStore(async () => createMemoryRoomStore());
});
