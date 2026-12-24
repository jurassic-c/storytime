import type { GateExpression } from "@storytime/schema";
import { describe, expect, it } from "vitest";

import { createTestMinimalStoryDocument } from "@/features/story-workspace/story-document-types";

import {
  coerceGateValueInput,
  editableRowsFromGates,
  resolveGateValueType,
  serializeEditableGateRows,
} from "./gate-condition-codec.js";

describe("gate-condition-codec", () => {
  it("preserves unsupported gate expressions when serializing edits", () => {
    const advanced: GateExpression = { op: "gt", key: "score", value: 3 };
    const simple: GateExpression = {
      op: "eq",
      source: "flag",
      key: "ready",
      value: true,
    };
    const { rows, passthrough } = editableRowsFromGates([advanced, simple]);
    expect(passthrough).toEqual([advanced]);
    const merged = serializeEditableGateRows(
      rows.map((row) => ({ ...row, value: "false", operator: "equals" as const })),
      undefined,
      passthrough,
    );
    expect(merged?.[0]).toEqual(advanced);
    expect(merged?.[1]).toEqual({
      op: "eq",
      source: "flag",
      key: "ready",
      value: false,
    });
  });

  it("keeps string attribute values as strings when valueType is string", () => {
    const document = createTestMinimalStoryDocument();
    document.entityAttributeDefinitions = {
      story: [],
      act: [],
      scene: [{ machineName: "code", label: "Code", valueType: "string" }],
      beat: [],
      character: [],
    };
    const rows = editableRowsFromGates(
      [
        {
          op: "eq",
          source: "attribute",
          key: `scenes.${document.entry.sceneId}.code`,
          value: "1",
        },
      ],
    ).rows;
    const serialized = serializeEditableGateRows(rows, document);
    expect(serialized?.[0]).toEqual({
      op: "eq",
      source: "attribute",
      key: `scenes.${document.entry.sceneId}.code`,
      value: "1",
    });
    expect(coerceGateValueInput("true", "string")).toBe("true");
  });

  it("follows the declared valueType for two-segment story.<name> gate keys", () => {
    const document = createTestMinimalStoryDocument();
    document.entityAttributeDefinitions = {
      story: [
        { machineName: "code", label: "Code", valueType: "string" },
        { machineName: "score", label: "Score", valueType: "integer" },
      ],
      act: [],
      scene: [],
      beat: [],
      character: [],
    };
    const row = (key: string, value: string) => ({
      id: "r",
      path: "attribute" as const,
      key,
      operator: "equals" as const,
      value,
    });
    expect(serializeEditableGateRows([row("story.code", "1")], document)?.[0]).toMatchObject({
      value: "1",
    });
    expect(serializeEditableGateRows([row("story.score", "3")], document)?.[0]).toMatchObject({
      value: 3,
    });
  });

  it("does not borrow story definitions for unknown scopes", () => {
    const document = createTestMinimalStoryDocument();
    document.entityAttributeDefinitions = {
      story: [{ machineName: "code", label: "Code", valueType: "string" }],
      act: [],
      scene: [],
      beat: [],
      character: [],
    };
    expect(resolveGateValueType(document, "attribute", "locations.x.code")).toBeUndefined();
  });
});