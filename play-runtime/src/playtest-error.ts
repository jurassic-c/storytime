export const PLAYTEST_UNSUPPORTED_BEAT_MESSAGE =
  "This beat type isn't supported in playtest yet.";

export const PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE =
  "No conversation yet. Add dialog lines in the editor, then try Play again.";

export const PLAYTEST_UNSUPPORTED_DIALOG_PLAYER_CHOICE_MESSAGE =
  "Terminal player choice isn't supported in playtest yet.";

export const PLAYTEST_NO_OPTIONS_MESSAGE = "No options available here.";

export const PLAYTEST_NO_AVAILABLE_CHOICE_OPTION_MESSAGE =
  "No choice options are available with the current story state.";

export function PLAYTEST_NO_OUTGOING_PATH_MESSAGE(beatTitle: string): string {
  return `Playtest stopped: “${beatTitle}” finished with no outgoing path. Add an edge from this beat on the scene graph.`;
}

export const PLAYTEST_AMBIGUOUS_TRAVERSAL_MESSAGE =
  "Playtest stopped: more than one outgoing path is available from this beat. Remove or gate extra edges on the scene graph.";

export function playtestStoppedMessage(reason: string): string {
  return `Playtest stopped: ${reason} Fix the story in the editor, save, and try Play again.`;
}

export function PLAYTEST_LIVE_SET_MULTI_FOLLOW_CONFLICT_MESSAGE(
  eventLabel: string,
  liveSetBeatTitles: string[],
): string {
  const quotedNames = liveSetBeatTitles.map((title) => `“${title}”`).join(" and ");
  return playtestStoppedMessage(
    `Two Live Sets ${quotedNames} would both follow a path on ${eventLabel}. Add conditionals or change follow paths.`,
  );
}

export class PlaytestError extends Error {
  readonly code: string;

  constructor(message: string, code = "playtest_error") {
    super(message);
    this.name = "PlaytestError";
    this.code = code;
  }
}