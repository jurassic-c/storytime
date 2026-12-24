import { describe, expect, it } from "vitest";

import {
  LiveSetDispatchQueue,
  LiveSetFollowPathSlot,
} from "./live-set-dispatch-queue.js";

describe("LiveSetDispatchQueue", () => {
  it("drains events in FIFO order", () => {
    const queue = new LiveSetDispatchQueue();
    queue.enqueue("a");
    queue.enqueue("b");
    const seen: string[] = [];
    queue.drain((item) => seen.push(item.event));
    expect(seen).toEqual(["a", "b"]);
    expect(queue.size).toBe(0);
  });

  it("enqueues nested events while processing without re-entrancy", () => {
    const queue = new LiveSetDispatchQueue();
    queue.enqueue("outer");
    const seen: string[] = [];
    queue.drain((item) => {
      seen.push(item.event);
      if (item.event === "outer") {
        queue.enqueue("inner");
      }
    });
    expect(seen).toEqual(["outer", "inner"]);
  });

  it("clears leftover events when drain processing throws", () => {
    const queue = new LiveSetDispatchQueue();
    queue.enqueue("first");
    queue.enqueue("second");
    expect(() =>
      queue.drain((item) => {
        if (item.event === "first") {
          throw new Error("fail mid-drain");
        }
      }),
    ).toThrow("fail mid-drain");
    expect(queue.size).toBe(0);
  });

  it("clear empties the queue without draining", () => {
    const queue = new LiveSetDispatchQueue();
    queue.enqueue("stale");
    queue.clear();
    expect(queue.size).toBe(0);
  });
});

describe("LiveSetFollowPathSlot", () => {
  it("replaces the pending follow path with the latest", () => {
    const slot = new LiveSetFollowPathSlot();
    slot.setFollowPath("edge_a");
    slot.setFollowPath("edge_b");
    expect(slot.takeFollowPath()).toBe("edge_b");
    expect(slot.takeFollowPath()).toBeNull();
  });

  it("discards queued follow on return", () => {
    const slot = new LiveSetFollowPathSlot();
    slot.setFollowPath("edge_a");
    slot.discard();
    expect(slot.peek()).toBeNull();
  });
});