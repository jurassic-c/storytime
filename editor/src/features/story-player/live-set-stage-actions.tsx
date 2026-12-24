import type { StageActionCharacterRow } from "@storytime/play-runtime";

import { Label } from "@/components/ui/label";

export type LiveSetStageActionsProps = {
  activeSetName: string | null;
  characters: StageActionCharacterRow[];
  onSelectAction: (characterId: string, encodedValue: string) => void;
};

export function LiveSetStageActions({
  activeSetName,
  characters,
  onSelectAction,
}: LiveSetStageActionsProps) {
  if (!activeSetName) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div
        className="rounded-md border border-border bg-muted/20 px-3 py-3"
        role="status"
      >
        <p className="text-sm font-medium text-foreground">Live on stage</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Play stays on this Live Set until a listener follows a path. Use stage actions to
          fire the same events a game client would.
        </p>
      </div>

      <section className="rounded-md border border-border bg-muted/30 px-3 py-3" aria-label="On stage">
        <h3 className="text-sm font-medium text-foreground">
          On stage
          <span className="font-normal text-muted-foreground"> · {activeSetName}</span>
        </h3>
        <ul className="mt-3 space-y-4">
          {characters.map((row) => {
            const selectId = `stage-action-${row.characterId}`;
            return (
              <li key={row.characterId} className="space-y-2">
                <p className="text-sm text-foreground">
                  <strong className="font-medium">{row.characterName}</strong>
                  <span className="text-muted-foreground"> · {row.statusLabel}</span>
                </p>
                <div className="stage-action-row space-y-1">
                  <Label htmlFor={selectId}>{row.characterName} — stage action</Label>
                  <select
                    id={selectId}
                    className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    defaultValue=""
                    onChange={(event) => {
                      const value = event.target.value;
                      if (!value) {
                        return;
                      }
                      onSelectAction(row.characterId, value);
                      event.target.value = "";
                    }}
                  >
                    <option value="">Choose action…</option>
                    {row.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {row.helperText ? (
                    <p className="text-xs text-muted-foreground">{row.helperText}</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}