import { renderHook, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useContainerStackLayout } from "./use-container-stack-layout";

const STACK_QUERY = "(max-width: 1023px)";

function mockMatchMedia(initialMatches: boolean) {
  let matches = initialMatches;
  const listeners = new Set<() => void>();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return query === STACK_QUERY ? matches : false;
      },
      media: query,
      onchange: null,
      addEventListener: (_event: string, listener: () => void) => {
        listeners.add(listener);
      },
      removeEventListener: (_event: string, listener: () => void) => {
        listeners.delete(listener);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  return {
    setMatches(next: boolean) {
      matches = next;
      listeners.forEach((listener) => listener());
    },
  };
}

describe("useContainerStackLayout", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns true when viewport is at most 1023px", () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useContainerStackLayout());
    expect(result.current).toBe(true);
  });

  it("returns false when viewport is at least 1024px", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useContainerStackLayout());
    expect(result.current).toBe(false);
  });

  it("updates when the media query changes", () => {
    const media = mockMatchMedia(true);
    const { result } = renderHook(() => useContainerStackLayout());
    expect(result.current).toBe(true);
    act(() => {
      media.setMatches(false);
    });
    expect(result.current).toBe(false);
  });
});