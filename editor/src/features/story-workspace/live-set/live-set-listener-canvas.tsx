type LiveSetListenerCanvasProps = {
  loading?: boolean;
  hasListeners: boolean;
};

export function LiveSetListenerCanvas({
  loading = false,
  hasListeners,
}: LiveSetListenerCanvasProps) {
  if (loading) {
    return (
      <div
        className="flex min-h-[9rem] flex-col items-center justify-center rounded-md border border-dashed border-border bg-muted/20 p-6"
        aria-busy="true"
        aria-label="Listener graph loading"
      >
        <p className="text-sm font-medium text-foreground">Loading listener graph…</p>
        <div className="mt-4 h-2 w-3/4 max-w-xs rounded bg-muted" />
        <div className="mt-2 h-2 w-1/2 max-w-[10rem] rounded bg-muted" />
      </div>
    );
  }

  if (!hasListeners) {
    return (
      <div className="flex min-h-[9rem] items-center justify-center rounded-md border border-dashed border-border bg-muted/10 p-6 text-center text-sm text-muted-foreground">
        <p>
          No listeners yet. Pick an event from <strong>Hearable in this scene</strong> or
          add a listener.
        </p>
      </div>
    );
  }

  return (
    <div
      className="min-h-[9rem] rounded-md border border-border bg-muted/10 p-4 text-sm text-muted-foreground"
      aria-label="Listener graph"
    >
      Listener graph
    </div>
  );
}