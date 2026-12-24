export const PATH_ROOT_KIND: Record<
  string,
  "story" | "act" | "scene" | "beat" | "character" | "location"
> = {
  story: "story",
  acts: "act",
  scenes: "scene",
  beats: "beat",
  characters: "character",
  locations: "location",
};

export function isPathShaped(key: string): boolean {
  const root = key.split(".")[0];
  return root != null && root in PATH_ROOT_KIND;
}

/** Terminal custom field segment for a dot-shaped attribute path (not `name` / `id`). */
export function fieldFromAttributePath(key: string): string | null {
  const segments = key.split(".").filter(Boolean);
  if (segments.length === 0) {
    return null;
  }
  const root = segments[0]!;
  if (root === "story" && segments.length >= 2) {
    return segments[1] ?? null;
  }
  if (segments.length >= 3) {
    return segments[2] ?? null;
  }
  return null;
}