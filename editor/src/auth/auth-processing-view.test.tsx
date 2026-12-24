import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AuthProcessingView } from "@/auth/auth-processing-view";

describe("AuthProcessingView", () => {
  it("renders processing copy and a spinner without accessible name", () => {
    render(<AuthProcessingView title="Signing you in…" />);
    expect(screen.getByText("Signing you in…")).toBeInTheDocument();
    expect(document.querySelector(".auth-spinner")).toBeTruthy();
  });

  it("styles spinner for prefers-reduced-motion in global CSS", () => {
    const styleText = readFileSync(resolve(import.meta.dirname, "../index.css"), "utf8");
    expect(styleText).toContain("@media (prefers-reduced-motion: reduce)");
    expect(styleText).toContain(".auth-spinner");
    expect(styleText).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation:\s*none/);
  });
});