export function formatStoryUpdatedAt(
  isoTimestamp: string,
  now: Date = new Date(),
): string {
  const updatedAt = new Date(isoTimestamp);
  if (Number.isNaN(updatedAt.getTime())) {
    return "Updated recently";
  }
  const diffMs = now.getTime() - updatedAt.getTime();
  if (diffMs < 60_000) {
    return "Updated just now";
  }
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) {
    return `Updated ${diffMinutes} min ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? "Updated 1 hour ago" : `Updated ${diffHours} hours ago`;
  }
  return updatedAt.toLocaleDateString();
}