import type { StoryGraphDocument } from "@/features/story-workspace/story-document-types";
import { beatDisplayName } from "@/features/story-workspace/entity-display-name";
import { Link } from "react-router-dom";

type MigrationMeta = NonNullable<
  StoryGraphDocument["authoringMeta"]
>["liveSetBeatsMigration"];

export function readLiveSetMigrationMeta(
  document: StoryGraphDocument | null,
): MigrationMeta | null {
  if (document?.authoringMeta?.liveSetBeatsMigration == null) {
    return null;
  }
  return document.authoringMeta.liveSetBeatsMigration;
}

export function shouldShowConversionSummaryBanner(
  meta: MigrationMeta | null,
): meta is MigrationMeta {
  if (meta == null) {
    return false;
  }
  if (meta.status === "needs_author") {
    return true;
  }
  if (meta.status !== "complete") {
    return false;
  }
  const summary = meta.summary;
  return (
    summary.moveBeatsCreated > 0 ||
    summary.timerBeatsCreated > 0 ||
    summary.liveSetsCreated > 0 ||
    summary.reactionsMapped > 0
  );
}

type ConversionSummaryBannerProps = {
  storyId: string;
  document: StoryGraphDocument;
};

export function ConversionSummaryBanner({
  storyId,
  document,
}: ConversionSummaryBannerProps) {
  const meta = readLiveSetMigrationMeta(document);
  if (!shouldShowConversionSummaryBanner(meta)) {
    return null;
  }

  const summary = meta.summary;
  const needsAuthor = meta.status === "needs_author";
  const attentionCount = meta.leftovers.length;

  return (
    <>
      <div
        className="border-b bg-muted/40 px-3 py-2 text-sm sm:px-4"
        role="status"
        data-testid="live-set-migration-banner"
      >
        <strong>Story upgraded to Live Set beats</strong>
        <span className="text-muted-foreground">
          {" "}
          Reactions were converted to Move, Timer, and Live Set beats where possible.
        </span>
        <a className="ml-1 text-primary underline" href="#conversion-summary">
          {needsAuthor
            ? `Review conversion summary (${attentionCount} item${
                attentionCount === 1 ? "" : "s"
              } need your attention)`
            : "Review conversion summary"}
        </a>
      </div>
      <section
        id="conversion-summary"
        className="border-b bg-background px-3 py-3 sm:px-4"
        aria-label="Conversion summary"
        data-testid="live-set-conversion-summary"
      >
        <h2 className="text-base font-semibold">Conversion summary</h2>
        <p className="mt-1 text-sm">
          <strong>Created:</strong> {summary.moveBeatsCreated} Move beats ·{" "}
          {summary.timerBeatsCreated} Timer beats · {summary.liveSetsCreated} Live Set
          beats · {summary.skipped} skipped
        </p>
        {needsAuthor ? (
          <>
            <p className="mt-2 text-sm font-medium text-amber-800 dark:text-amber-300">
              Needs attention before Play
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              {meta.leftovers.map((leftover, index) => {
                const beat = leftover.beatId
                  ? document.beats.find((item) => item.id === leftover.beatId)
                  : undefined;
                const beatLabel = beat ? beatDisplayName(beat) : leftover.beatId ?? "Story";
                return (
                  <li key={`${leftover.code}-${index}`}>
                    <strong>{beatLabel}</strong> — {leftover.message}
                    {beat ? (
                      <>
                        {" "}
                        <Link
                          className="text-primary underline"
                          to={`/stories/${storyId}/scenes/${beat.sceneId}/beats/${leftover.beatId}`}
                        >
                          Open beat
                        </Link>
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </>
        ) : null}
      </section>
    </>
  );
}