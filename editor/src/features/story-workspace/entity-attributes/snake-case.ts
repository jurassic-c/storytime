export function snakeCaseFromLabel(label: string): string {
  const ascii = label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
  if (!ascii.length || !/^[a-z]/.test(ascii)) {
    return "";
  }
  return ascii;
}