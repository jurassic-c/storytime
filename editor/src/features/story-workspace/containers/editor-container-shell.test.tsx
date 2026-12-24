import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EditorContainerShell } from "./editor-container-shell.js";
import {
  SIDEBAR_KEYBOARD_STEP_PX,
  SIDEBAR_WIDTH_CLAMP,
  SIDEBAR_WIDTH_STORAGE_KEY,
} from "./sidebar-width.js";

const STACK_QUERY = "(max-width: 1023px)";

function mockDesktopViewport() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === STACK_QUERY ? false : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  Object.defineProperty(window, "ResizeObserver", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      disconnect: vi.fn(),
      unobserve: vi.fn(),
    })),
  });
}

function mockShellWidth(width: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width,
    height: 600,
    top: 0,
    left: 0,
    bottom: 600,
    right: width,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
}

describe("EditorContainerShell", () => {
  beforeEach(() => {
    localStorage.clear();
    mockDesktopViewport();
    mockShellWidth(1280);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders three desktop regions with Story workspace mode label at lg+", () => {
    render(
      <EditorContainerShell
        mode="story"
        leftComplementaryLabel="Structure"
        rightComplementaryLabel="Selected scene"
        left={<p>Structure helper</p>}
        center={<p>Center canvas</p>}
        right={<p>Scene fields</p>}
      />,
    );

    expect(screen.getByRole("region", { name: /story workspace/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^structure$/i)).toHaveTextContent(/structure helper/i);
    expect(screen.getByLabelText(/selected scene/i)).toHaveTextContent(/scene fields/i);
    expect(screen.getByText(/center canvas/i)).toBeInTheDocument();
  });

  it("renders scene mode complementary Beat graph and Highlighted beat labels at lg+", () => {
    render(
      <EditorContainerShell
        mode="scene"
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Graph helper</p>}
        center={<p>Beat canvas</p>}
        right={<p>Summary</p>}
      />,
    );

    expect(screen.getByRole("region", { name: /scene workspace/i })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: /beat graph/i })).toHaveTextContent(
      /graph helper/i,
    );
    expect(screen.getByRole("complementary", { name: /highlighted beat/i })).toHaveTextContent(
      /summary/i,
    );
  });

  it("renders beat mode complementary Attachments and Reactions labels at lg+", () => {
    render(
      <EditorContainerShell
        mode="beat"
        leftComplementaryLabel="Attachments"
        rightComplementaryLabel="Reactions"
        left={<p>Timer attachments</p>}
        center={<p>Beat body</p>}
        right={<p>Reaction cards</p>}
      />,
    );

    expect(screen.getByRole("region", { name: /beat editor/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^attachments$/i)).toHaveTextContent(/timer attachments/i);
    expect(screen.getByLabelText(/^reactions$/i)).toHaveTextContent(/reaction cards/i);
  });

  it("renders character mode region label at lg+", () => {
    render(
      <EditorContainerShell
        mode="character"
        leftComplementaryLabel="Character stacks"
        rightComplementaryLabel="Attributes"
        left={<p>Deferred stacks</p>}
        center={<p>Summary</p>}
        right={<p>Identity</p>}
      />,
    );

    expect(screen.getByRole("region", { name: /character editor/i })).toBeInTheDocument();
  });

  it("exposes resize separators with aria values at desktop width", () => {
    render(
      <EditorContainerShell
        mode="scene"
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Left</p>}
        center={<p>Center</p>}
        right={<p>Right</p>}
      />,
    );

    const leftHandle = screen.getByTestId("sidebar-resize-left");
    expect(leftHandle).toHaveAttribute("role", "separator");
    expect(leftHandle).toHaveAttribute("aria-valuenow", String(leftHandle.getAttribute("aria-valuenow")));
    expect(Number(leftHandle.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(
      SIDEBAR_WIDTH_CLAMP.fields.min,
    );
  });

  it("widens the left sidebar when the resize handle is dragged right", async () => {
    const user = userEvent.setup();
    render(
      <EditorContainerShell
        mode="scene"
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Left</p>}
        center={<p>Center</p>}
        right={<p>Right</p>}
      />,
    );

    const leftAside = screen.getByRole("complementary", { name: /beat graph/i });
    const startWidth = Number.parseInt(leftAside.style.width, 10);
    const handle = screen.getByTestId("sidebar-resize-left");

    handle.setPointerCapture = vi.fn();
    handle.releasePointerCapture = vi.fn();
    await user.pointer([
      { keys: "[MouseLeft>]", target: handle, coords: { clientX: 100, clientY: 8 } },
      { coords: { clientX: 140, clientY: 8 } },
      { keys: "[/MouseLeft]", coords: { clientX: 140, clientY: 8 } },
    ]);

    await waitFor(() => {
      expect(Number.parseInt(leftAside.style.width, 10)).toBe(startWidth + 40);
    });
    expect(localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY.left)).toBe(
      String(startWidth + 40),
    );
  });

  it("restores persisted widths from localStorage on remount", async () => {
    localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY.left, "300");
    localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY.right, "290");

    const view = render(
      <EditorContainerShell
        mode="scene"
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Left</p>}
        center={<p>Center</p>}
        right={<p>Right</p>}
      />,
    );

    await waitFor(() => {
      const leftAside = screen.getByRole("complementary", { name: /beat graph/i });
      expect(leftAside.style.width).toBe("300px");
    });

    view.unmount();

    render(
      <EditorContainerShell
        mode="scene"
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Left</p>}
        center={<p>Center</p>}
        right={<p>Right</p>}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("complementary", { name: /beat graph/i }).style.width).toBe(
        "300px",
      );
    });
  });

  it("falls back to defaults when stored widths are corrupt", async () => {
    localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY.left, "garbage");

    render(
      <EditorContainerShell
        mode="scene"
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Left</p>}
        center={<p>Center</p>}
        right={<p>Right</p>}
      />,
    );

    await waitFor(() => {
      const leftAside = screen.getByRole("complementary", { name: /beat graph/i });
      expect(leftAside.style.width).toBe(`${SIDEBAR_WIDTH_CLAMP.fields.default}px`);
    });
  });

  it("steps left handle width with keyboard arrows", async () => {
    const user = userEvent.setup();
    render(
      <EditorContainerShell
        mode="scene"
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Left</p>}
        center={<p>Center</p>}
        right={<p>Right</p>}
      />,
    );

    const handle = screen.getByTestId("sidebar-resize-left");
    const leftAside = screen.getByRole("complementary", { name: /beat graph/i });
    const start = Number.parseInt(leftAside.style.width, 10);
    handle.focus();
    await user.keyboard("{ArrowRight}");

    await waitFor(() => {
      expect(Number.parseInt(leftAside.style.width, 10)).toBe(
        start + SIDEBAR_KEYBOARD_STEP_PX,
      );
    });
  });

  it("does not mount resize handles when stackLayout is true", () => {
    render(
      <EditorContainerShell
        mode="scene"
        stackLayout
        leftComplementaryLabel="Beat graph"
        rightComplementaryLabel="Highlighted beat"
        left={<p>Left</p>}
        center={<p>Center</p>}
        right={<p>Right</p>}
      />,
    );

    expect(screen.queryByTestId("sidebar-resize-left")).not.toBeInTheDocument();
    expect(screen.queryByTestId("sidebar-resize-right")).not.toBeInTheDocument();
  });
});