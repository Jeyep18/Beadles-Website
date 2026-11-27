export function sanitizeClassCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 7);
}

export function normalizeClassCode(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, "");
}

export interface JoinFieldErrors {
  code?: string | undefined;
  surname?: string | undefined;
  givenName?: string | undefined;
}

function hasControlChars(value: string): boolean {
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

export function validateJoinFields(params: {
  mode: "token" | "code";
  code: string;
  surname: string;
  givenName: string;
}): JoinFieldErrors {
  const errors: JoinFieldErrors = {};

  if (params.mode === "code") {
    const normalized = normalizeClassCode(params.code);
    if (!normalized) {
      errors.code = "Enter the 6-character class code.";
    } else if (!/^[A-Z0-9]{6}$/.test(normalized)) {
      errors.code = "Enter all 6 letters and numbers, such as K7P-3QX.";
    }
  }

  const surname = params.surname.trim();
  const givenName = params.givenName.trim();

  if (!surname) {
    errors.surname = "Enter your surname as shown on the class list.";
  } else if (hasControlChars(surname)) {
    errors.surname = "Remove invalid characters from your surname.";
  }

  if (!givenName) {
    errors.givenName = "Enter your given name as shown on the class list.";
  } else if (hasControlChars(givenName)) {
    errors.givenName = "Remove invalid characters from your given name.";
  }

  if (!errors.surname && !errors.givenName && surname.length + givenName.length + 2 > 120) {
    errors.givenName = "Keep your full name within 120 characters.";
  }

  return errors;
}
