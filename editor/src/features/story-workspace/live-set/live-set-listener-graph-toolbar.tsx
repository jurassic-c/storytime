type LiveSetListenerGraphToolbarProps = {
  mode: "beatListeners" | "followPathListeners";
};

export function LiveSetListenerGraphToolbar({ mode }: LiveSetListenerGraphToolbarProps) {
  const label =
    mode === "followPathListeners"
      ? "Follow-path list selected — no Apply effects here. Select Beat listeners for Apply effects + State condition."
      : "Beat listeners selected — Apply effects + State condition. Select Follow-path listeners for Follow path.";

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm"
      aria-label={
        mode === "followPathListeners"
          ? "Listener tools (Follow-path list selected)"
          : "Listener tools (Beat listeners selected)"
      }
      data-testid="live-set-listener-graph-toolbar"
      data-toolbar-mode={mode}
    >
      <span className="text-xs font-medium text-muted-foreground">Graph nodes:</span>
      <span className="rounded-md border border-input bg-background px-2 py-1 text-xs">
        State condition
      </span>
      {mode === "followPathListeners" ? (
        <span className="rounded-md border border-input bg-background px-2 py-1 text-xs">
          Follow path
        </span>
      ) : (
        <span className="rounded-md border border-input bg-background px-2 py-1 text-xs">
          Apply effects
        </span>
      )}
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}