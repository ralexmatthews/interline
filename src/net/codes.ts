/** Without I and O, so codes are easy to read off a TV. */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const ROOM_CODE_LENGTH = 4;

export const normalizeRoomCode = (input: string): string =>
  input.toUpperCase().replace(/[^A-Z]/g, "");

export const isRoomCode = (code: string): boolean =>
  code.length === ROOM_CODE_LENGTH &&
  [...code].every((letter) => LETTERS.includes(letter));

export const normalizeDigits = (input: string): string =>
  input.replace(/\D/g, "");

/** 0 <= value < 1. */
type Random = () => number;

const draw = (from: string, count: number, random: Random): string =>
  Array.from(
    { length: count },
    () => from[Math.floor(random() * from.length)],
  ).join("");

export const randomRoomCode = (random: Random): string =>
  draw(LETTERS, ROOM_CODE_LENGTH, random);

export const randomDigits = (count: number, random: Random): string =>
  draw("0123456789", count, random);
