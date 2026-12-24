/** Max JSON body size for story document PUT (TRD §4.2 UpdateStory). */
export const MAX_STORY_PUT_BODY_BYTES = 5 * 1024 * 1024;

export function isStoryPutBodyTooLarge(contentLengthHeader: string | undefined): boolean {
  if (contentLengthHeader == null || contentLengthHeader.trim().length === 0) {
    return false;
  }
  const bytes = Number.parseInt(contentLengthHeader, 10);
  if (!Number.isFinite(bytes)) {
    return false;
  }
  return bytes > MAX_STORY_PUT_BODY_BYTES;
}