const SAFE_MESSAGES = [
  "quantity must be a whole number or empty",
  "quantity is too large",
  "part number and name are required",
  "part does not belong to this supplier",
  "update time must be HH:MM",
  "remark is too long",
  "inspector name is too long",
  "lines must be an array",
  "too many lines",
  "supplier and date are required",
  "username cannot change",
  "invalid username",
  "invalid role",
];

export class DataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DataError";
  }
}

export function translateDbError(error: { message?: string; code?: string }): string {
  const message = error.message ?? "";
  if (message.includes("@") || message.toLowerCase().includes("dailystock.local")) {
    return "The request could not be completed.";
  }
  if (error.code === "42501" || /row-level security|not authorized/i.test(message)) {
    return "You do not have permission to do that.";
  }
  if (error.code === "23505") {
    if (/suppliers/i.test(message)) {
      return "A supplier with that name already exists. Restore them if they were deleted.";
    }
    if (/inspectors/i.test(message)) {
      return "That inspector is already on the list. Activate them under Inspectors if they are inactive.";
    }
    if (/profiles|username/i.test(message)) return "That username is already taken.";
    return "That value is already in use.";
  }
  const safe = SAFE_MESSAGES.find((item) => message.toLowerCase().includes(item));
  if (safe) {
    if (safe === "not authorized") return "You do not have permission to do that.";
    return safe.charAt(0).toUpperCase() + safe.slice(1) + (safe.endsWith(".") ? "" : ".");
  }
  return "The request could not be completed.";
}
