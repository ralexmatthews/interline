const NAME_KEY = "interline.name";

/** The name someone last started a game with, or "". */
export function readName(storage: Storage): string {
  try {
    return storage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Not worth a word when the browser will not store it. */
export function writeName(storage: Storage, name: string): void {
  try {
    storage.setItem(NAME_KEY, name);
  } catch {
    // The next game starts with an empty name.
  }
}
