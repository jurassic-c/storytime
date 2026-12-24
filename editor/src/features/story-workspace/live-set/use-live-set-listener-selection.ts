import type { LiveSetListener } from "@storytime/schema";
import { useEffect, useState } from "react";

export function useLiveSetListenerSelection(listeners: LiveSetListener[]) {
  const [selectedListenerId, setSelectedListenerId] = useState<string | null>(null);
  const [graphLoading, setGraphLoading] = useState(false);

  useEffect(() => {
    if (listeners.length === 0) {
      setSelectedListenerId(null);
      return;
    }
    setSelectedListenerId((current) =>
      current && listeners.some((item) => item.id === current)
        ? current
        : listeners[0]!.id,
    );
  }, [listeners]);

  useEffect(() => {
    if (!selectedListenerId) {
      return;
    }
    setGraphLoading(true);
    const handle = window.requestAnimationFrame(() => {
      setGraphLoading(false);
    });
    return () => window.cancelAnimationFrame(handle);
  }, [selectedListenerId, listeners]);

  const selectedListener = listeners.find((item) => item.id === selectedListenerId);

  return {
    selectedListenerId,
    setSelectedListenerId,
    graphLoading,
    selectedListener,
  };
}