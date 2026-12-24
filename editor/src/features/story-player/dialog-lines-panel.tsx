import { useEffect, useState } from "react";
import type { DialogLineView } from "@storytime/play-runtime";

export type DialogLinesPanelProps = {
  transcript: DialogLineView[];
  currentLine: DialogLineView | null;
};

export function DialogLinesPanel({ transcript, currentLine }: DialogLinesPanelProps) {
  const [liveAnnounceLine, setLiveAnnounceLine] = useState<DialogLineView | null>(null);

  useEffect(() => {
    if (!currentLine) {
      setLiveAnnounceLine(null);
      return;
    }
    setLiveAnnounceLine(null);
    const frame = requestAnimationFrame(() => {
      setLiveAnnounceLine(currentLine);
    });
    return () => cancelAnimationFrame(frame);
  }, [currentLine]);

  if (transcript.length === 0 && !currentLine) {
    return null;
  }

  return (
    <section aria-label="Conversation" className="space-y-3">
      {transcript.length > 0 ? (
        <ol
          aria-label="Conversation so far"
          className="space-y-2 text-sm text-muted-foreground"
        >
          {transcript.map((line, index) => (
            <li key={`${line.speakerLabel}-${index}`} className="space-y-0.5">
              <p className="font-medium text-foreground">{line.speakerLabel}</p>
              <p>{line.text}</p>
            </li>
          ))}
        </ol>
      ) : null}
      <div aria-live="polite" className="space-y-0.5 min-h-[1px]">
        {liveAnnounceLine ? (
          <>
            <p className="text-sm font-medium">{liveAnnounceLine.speakerLabel}</p>
            <p className="text-base leading-relaxed">{liveAnnounceLine.text}</p>
          </>
        ) : null}
      </div>
    </section>
  );
}