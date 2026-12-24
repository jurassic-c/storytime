type LiveSetScopeFootnoteProps = {
  variant?: "desktop" | "stacked";
};

export function LiveSetScopeFootnote({ variant = "desktop" }: LiveSetScopeFootnoteProps) {
  const beatListenersPhrase =
    variant === "stacked" ? (
      <>
        <strong>Beat listeners</strong> below run only on this beat.
      </>
    ) : (
      <>
        <strong>Beat listeners</strong> in the left column run only on this beat.
      </>
    );
  return (
    <p
      className="text-xs leading-relaxed text-muted-foreground"
      data-testid="live-set-hub-return-footnote"
    >
      <strong>Follow path</strong> runs only while play is on this Live Set. {beatListenersPhrase}{" "}
      <strong>Scene rules</strong> (scene graph) run anywhere in the scene.
    </p>
  );
}