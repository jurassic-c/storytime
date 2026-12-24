import type { LiveSetListenerMatchContext } from "@storytime/schema";

import type { DispatchEventContext } from "./reaction-runner.js";

export type QueuedDispatchEvent = {
  event: string;
  context?: DispatchEventContext | string;
};

export type DispatchProcessor = (item: QueuedDispatchEvent) => void;

/**
 * Single-threaded FIFO dispatch queue (TRD T-26).
 * Nested dispatches enqueue while a top-level event is processing.
 */
export class LiveSetDispatchQueue {
  private readonly queue: QueuedDispatchEvent[] = [];
  private processing = false;

  get size(): number {
    return this.queue.length;
  }

  get isProcessing(): boolean {
    return this.processing;
  }

  enqueue(event: string, context?: DispatchEventContext | string): void {
    this.queue.push({ event, context });
  }

  clear(): void {
    this.queue.length = 0;
  }

  drain(processor: DispatchProcessor): void {
    if (this.processing) {
      return;
    }
    this.processing = true;
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift()!;
        processor(item);
      }
    } catch (error) {
      this.clear();
      throw error;
    } finally {
      this.processing = false;
    }
  }
}

/** Beat-local listener scope: open from beat.entered through beat.ended (TRD D2). */
export class BeatActiveWindow {
  private activeBeatWindowId: string | null = null;

  get activeBeatId(): string | null {
    return this.activeBeatWindowId;
  }

  clear(): void {
    this.activeBeatWindowId = null;
  }

  /** Call before snapshot matching for this dequeued event. */
  beforeDispatch(event: string, context?: LiveSetListenerMatchContext): void {
    if (event === "beat.entered" && context?.beatId) {
      this.activeBeatWindowId = context.beatId;
    }
  }

  /** Call after apply/follow for this dequeued event. */
  afterDispatch(event: string, context?: LiveSetListenerMatchContext): void {
    if (event !== "beat.ended") {
      return;
    }
    const beatId = context?.beatId;
    if (beatId && this.activeBeatWindowId === beatId) {
      this.activeBeatWindowId = null;
    }
  }
}

/** Latest follow-path wins within one dispatch turn (T-26). */
export class LiveSetFollowPathSlot {
  private edgeId: string | null = null;

  setFollowPath(edgeId: string): void {
    this.edgeId = edgeId;
  }

  takeFollowPath(): string | null {
    const next = this.edgeId;
    this.edgeId = null;
    return next;
  }

  discard(): void {
    this.edgeId = null;
  }

  peek(): string | null {
    return this.edgeId;
  }
}