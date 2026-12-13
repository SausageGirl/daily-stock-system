/** Synthetic auth mailbox. Never render this domain. */
export const AUTH_EMAIL_DOMAIN = "users.dailystock.local";

const USERNAME = /^[a-z0-9][a-z0-9._-]{1,31}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string): boolean {
  return USERNAME.test(normalizeUsername(value));
}

export function loginFormError(username: string, password: string): string | null {
  if (!username.trim() || !password) return "Enter your username and password.";
  if (!isValidUsername(username)) {
    return "Use 2–32 characters: letters, numbers, dots, underscores, or hyphens.";
  }
  return null;
}

export function usernameToEmail(value: string): string {
  const username = normalizeUsername(value);
  if (!isValidUsername(username)) {
    throw new Error("Invalid username");
  }
  return `${username}@${AUTH_EMAIL_DOMAIN}`;
}

/** Sign-in failures stay generic so the synthetic mailbox never reaches the screen. */
export function safeLoginMessage(message: string): string {
  if (/failed to fetch|network/i.test(message)) {
    return "Could not reach the sign-in service.";
  }
  return "Username or password is wrong.";
}
