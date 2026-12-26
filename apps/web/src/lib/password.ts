export interface PasswordChecks {
  length: boolean;
  lowercase: boolean;
  uppercase: boolean;
  digit: boolean;
  special: boolean;
  byteLimit: boolean;
}

export function checkPassword(password: string): PasswordChecks {
  return {
    length: password.length >= 8,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    digit: /\d/.test(password),
    special: /[^A-Za-z0-9\s]/.test(password),
    byteLimit: new TextEncoder().encode(password).length <= 72,
  };
}

export function isStrongPassword(password: string): boolean {
  const checks = checkPassword(password);
  return (
    checks.length &&
    checks.lowercase &&
    checks.uppercase &&
    checks.digit &&
    checks.special &&
    checks.byteLimit
  );
}
