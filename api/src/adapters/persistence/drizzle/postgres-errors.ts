export function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as { code?: string; cause?: unknown };
  if (candidate.code === "23505") {
    return true;
  }
  if (candidate.cause !== undefined) {
    return isUniqueViolation(candidate.cause);
  }
  return false;
}