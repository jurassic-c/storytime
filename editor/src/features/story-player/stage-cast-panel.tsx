import type { StageCastMember } from "@storytime/play-runtime";

export type StageCastPanelProps = {
  activeSetName: string | null;
  members: StageCastMember[];
};

export function StageCastPanel({ activeSetName, members }: StageCastPanelProps) {
  if (!activeSetName) {
    return null;
  }

  return (
    <section
      className="rounded-md border border-border bg-muted/30 px-3 py-3"
      aria-label="On stage"
    >
      <h3 className="text-sm font-medium text-foreground">
        On stage
        <span className="font-normal text-muted-foreground"> · {activeSetName}</span>
      </h3>
      {members.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground" role="status">
          No characters are present on this set at play start.
        </p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm text-foreground">
          {members.map((member) => (
            <li key={member.characterId}>
              <strong className="font-medium">{member.characterName}</strong>
              {member.locationName ? (
                <span className="text-muted-foreground">
                  {" "}
                  · {member.locationName}
                </span>
              ) : (
                <span className="text-muted-foreground">
                  {" "}
                  · On stage without a specific location
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}