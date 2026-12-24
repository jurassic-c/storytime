import { describe, expect, it } from "vitest";

import {
  StoryPlaySession,
  bootstrapLiveState,
  resolvePlayPosition,
} from "./index.js";

describe("play-runtime public API", () => {
  it("exports StoryPlaySession, bootstrapLiveState, and resolvePlayPosition", () => {
    expect(StoryPlaySession).toBeTypeOf("function");
    expect(bootstrapLiveState).toBeTypeOf("function");
    expect(resolvePlayPosition).toBeTypeOf("function");
  });
});