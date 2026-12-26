export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;

export const PASSWORD_PATTERN =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])[\s\S]{8,}$/;

export const PASSWORD_MESSAGE =
  'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character.';

export const GENERATED_EMAIL_DOMAIN = 'arcivo.app';

export function generatedEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${GENERATED_EMAIL_DOMAIN}`;
}
