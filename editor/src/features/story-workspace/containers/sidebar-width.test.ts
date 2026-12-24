import { describe, expect, it } from "vitest";

import {
  clampLeftSidebarWidth,
  clampRightSidebarWidth,
  CENTER_MIN_PX,
  parseStoredSidebarWidth,
  remToPx,
  SIDEBAR_WIDTH_CLAMP,
  SIDEBAR_WIDTH_STORAGE_KEY,
} from "./sidebar-width.js";

describe("sidebar-width", () => {
  it("defines fields min width at 16rem for Characters-like panels", () => {
    expect(SIDEBAR_WIDTH_CLAMP.fields.min).toBe(remToPx(16));
    expect(SIDEBAR_WIDTH_CLAMP.fields.default).toBeGreaterThanOrEqual(
      remToPx(16),
    );
  });

  it("clamps left drag within variant min/max and center floor at 1280px shell", () => {
    const shell = 1280;
    const right = SIDEBAR_WIDTH_CLAMP.fields.default;
    const handles = 2;
    const min = clampLeftSidebarWidth(
      SIDEBAR_WIDTH_CLAMP.fields.min - 40,
      "fields",
      shell,
      right,
      handles,
    );
    expect(min).toBe(SIDEBAR_WIDTH_CLAMP.fields.min);

    const greedy = clampLeftSidebarWidth(900, "fields", shell, right, handles);
    const centerLeft =
      shell -
      greedy -
      right -
      16 -
      CENTER_MIN_PX;
    expect(centerLeft).toBeGreaterThanOrEqual(0);
    expect(greedy).toBeLessThanOrEqual(remToPx(22));
  });

  it("clamps right side independently", () => {
    const shell = 1280;
    const left = SIDEBAR_WIDTH_CLAMP.fields.default;
    const narrowed = clampRightSidebarWidth(
      SIDEBAR_WIDTH_CLAMP.reactions.min,
      "reactions",
      shell,
      left,
      2,
    );
    expect(narrowed).toBe(SIDEBAR_WIDTH_CLAMP.reactions.min);
  });

  it("parses corrupt localStorage values as null", () => {
    expect(parseStoredSidebarWidth("not-a-number", "fields")).toBeNull();
    expect(parseStoredSidebarWidth("12", "fields")).toBeNull();
    expect(parseStoredSidebarWidth("9999", "fields")).toBeNull();
    expect(parseStoredSidebarWidth(String(SIDEBAR_WIDTH_CLAMP.fields.default), "fields")).toBe(
      SIDEBAR_WIDTH_CLAMP.fields.default,
    );
  });

  it("exposes stable storage keys", () => {
    expect(SIDEBAR_WIDTH_STORAGE_KEY.left).toBe(
      "storytime.editor.sidebar.width.left",
    );
    expect(SIDEBAR_WIDTH_STORAGE_KEY.right).toBe(
      "storytime.editor.sidebar.width.right",
    );
  });
});