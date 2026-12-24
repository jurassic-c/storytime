import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog.js";

describe("Dialog layout primitives", () => {
  it("DialogBody uses the same horizontal padding as header and footer", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Title</DialogTitle>
          </DialogHeader>
          <DialogBody data-testid="dialog-body">Body copy</DialogBody>
          <DialogFooter data-testid="dialog-footer">
            <button type="button">OK</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    const body = screen.getByTestId("dialog-body");
    const footer = screen.getByTestId("dialog-footer");
    expect(body.className).toMatch(/px-4/);
    expect(body.className).toMatch(/sm:px-5/);
    expect(footer.className).toMatch(/px-4/);
    expect(footer.className).toMatch(/sm:px-5/);
    expect(footer.className).toMatch(/\bflex\b/);
  });
});
