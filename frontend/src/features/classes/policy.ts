export function reviewRoster(text: string): {
  names: string[];
  duplicates: string[];
  error: string | null;
} {
  const names = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const name of names) {
    const normalized = name.normalize("NFC").toLocaleLowerCase();
    if (seen.has(normalized)) duplicates.add(name);
    seen.add(normalized);
  }
  return {
    names,
    duplicates: [...duplicates],
    error:
      names.length === 0
        ? "Enter at least one roster name."
        : names.length > 100
          ? "Review at most 100 names at a time."
          : names.some(
                (name) =>
                  name.length > 120 ||
                  Array.from(name).some(
                    (character) =>
                      character.charCodeAt(0) < 32 ||
                      character.charCodeAt(0) === 127,
                  ),
              )
            ? "Each name must be at most 120 characters with no control characters."
            : null,
  };
}
export function createInviteToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
