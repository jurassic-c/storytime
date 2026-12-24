import { MessageCircle } from "lucide-react";
import { type CSSProperties } from "react";
import { type NodeProps } from "@xyflow/react";

import { dialogLineCountLabel } from "./beat-kind-label.js";
import { type BeatPathAnchor } from "./editor-layout.js";
import { BeatHandleRing } from "./beat-handle-ring.js";

const beatNodeShellStyle = {
  "--beat-anchor-hit": "28px",
  "--beat-anchor-hit-coarse": "44px",
} as CSSProperties;

type BeatFlowNodeData = {
  label: string;
  kind: "narration" | "choice";
  isEntryBeat?: boolean;
  optionCount?: number;
  narrationPacingBadge?: "Auto" | "Continue";
  visibleEndpointAnchors?: BeatPathAnchor[];
};

type ChangeActiveSetBeatFlowNodeData = {
  label: string;
  targetSetLabel?: string;
  isEntryBeat?: boolean;
  visibleEndpointAnchors?: BeatPathAnchor[];
};

export function ChangeActiveSetBeatFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as ChangeActiveSetBeatFlowNodeData;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Change active set beat ${nodeData.label}`}
      style={beatNodeShellStyle}
      className={`group relative min-w-[10rem] max-w-[14rem] rounded-md border border-dashed border-primary/60 bg-primary/5 px-3 py-2 shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <BeatHandleRing
        selected={selected}
        visibleEndpointAnchors={nodeData.visibleEndpointAnchors}
      />
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-primary">
        Change active set
      </p>
      <p className="font-medium">{nodeData.label}</p>
      {nodeData.targetSetLabel ? (
        <p className="mt-1 text-xs text-muted-foreground">{nodeData.targetSetLabel}</p>
      ) : null}
      {nodeData.isEntryBeat ? (
        <p className="mt-1 text-xs text-primary">Entry beat</p>
      ) : null}
    </div>
  );
}

export function BeatFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as BeatFlowNodeData;
  const kindLabel = nodeData.kind === "choice" ? "Choice" : "Narration";
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${kindLabel} beat ${nodeData.label}`}
      style={beatNodeShellStyle}
      className={`group relative min-w-[10rem] max-w-[14rem] rounded-md border bg-card px-3 py-2 shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <BeatHandleRing
        selected={selected}
        visibleEndpointAnchors={nodeData.visibleEndpointAnchors}
      />
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
        {kindLabel}
      </p>
      <p className="font-medium">{nodeData.label}</p>
      {nodeData.isEntryBeat ? (
        <p className="mt-1 text-xs text-primary">Entry beat</p>
      ) : null}
      {nodeData.kind === "choice" && nodeData.optionCount != null ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {nodeData.optionCount} option{nodeData.optionCount === 1 ? "" : "s"}
        </p>
      ) : null}
      {nodeData.kind === "narration" && nodeData.narrationPacingBadge != null ? (
        <p className="mt-1 text-xs text-muted-foreground">{nodeData.narrationPacingBadge}</p>
      ) : null}
    </div>
  );
}

type RemoteEntryFlowNodeData = {
  label: string;
  sceneTitle: string;
  visibleEndpointAnchors?: BeatPathAnchor[];
};

export function RemoteEntryFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as RemoteEntryFlowNodeData;
  return (
    <div
      style={beatNodeShellStyle}
      className={`group relative min-w-[10rem] max-w-[16rem] rounded-md border border-dashed bg-muted/50 px-3 py-2 text-muted-foreground shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <BeatHandleRing
        selected={selected}
        targetOnly
        dotClassName="!bg-muted-foreground"
        visibleEndpointAnchors={nodeData.visibleEndpointAnchors}
      />
      <p className="text-[0.65rem] font-medium uppercase tracking-wide">Goes to</p>
      <p className="text-sm font-medium text-foreground">{nodeData.label}</p>
      <p className="mt-1 text-xs">{nodeData.sceneTitle}</p>
    </div>
  );
}

type MoveCharacterBeatFlowNodeData = {
  label: string;
  stepCount?: number;
  isEntryBeat?: boolean;
  visibleEndpointAnchors?: BeatPathAnchor[];
};

export function MoveCharacterBeatFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as MoveCharacterBeatFlowNodeData;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Move character(s) beat ${nodeData.label}`}
      style={beatNodeShellStyle}
      className={`group relative min-w-[10rem] max-w-[14rem] rounded-md border border-border bg-card px-3 py-2 shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <BeatHandleRing
        selected={selected}
        visibleEndpointAnchors={nodeData.visibleEndpointAnchors}
      />
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
        Move
      </p>
      <p className="font-medium">{nodeData.label}</p>
      {nodeData.stepCount != null ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {nodeData.stepCount} step{nodeData.stepCount === 1 ? "" : "s"}
        </p>
      ) : null}
      {nodeData.isEntryBeat ? (
        <p className="mt-1 text-xs text-primary">Entry beat</p>
      ) : null}
    </div>
  );
}

type TimerBeatFlowNodeData = {
  label: string;
  durationSeconds?: number | null;
  isEntryBeat?: boolean;
  visibleEndpointAnchors?: BeatPathAnchor[];
};

export function TimerBeatFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as TimerBeatFlowNodeData;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Timer beat ${nodeData.label}`}
      style={beatNodeShellStyle}
      className={`group relative min-w-[10rem] max-w-[14rem] rounded-md border border-border bg-card px-3 py-2 shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <BeatHandleRing
        selected={selected}
        visibleEndpointAnchors={nodeData.visibleEndpointAnchors}
      />
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
        Timer
      </p>
      <p className="font-medium">{nodeData.label}</p>
      {nodeData.durationSeconds != null ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {nodeData.durationSeconds}s
        </p>
      ) : null}
      {nodeData.isEntryBeat ? (
        <p className="mt-1 text-xs text-primary">Entry beat</p>
      ) : null}
    </div>
  );
}

type LiveSetBeatFlowNodeData = {
  label: string;
  listenerCount?: number;
  isEntryBeat?: boolean;
  visibleEndpointAnchors?: BeatPathAnchor[];
};

export function LiveSetBeatFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as LiveSetBeatFlowNodeData;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Live Set beat ${nodeData.label}`}
      style={beatNodeShellStyle}
      className={`group relative min-w-[10rem] max-w-[14rem] rounded-md border border-secondary/60 bg-secondary/10 px-3 py-2 shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <BeatHandleRing
        selected={selected}
        visibleEndpointAnchors={nodeData.visibleEndpointAnchors}
      />
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-secondary-foreground">
        Live Set
      </p>
      <p className="font-medium">{nodeData.label}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {nodeData.listenerCount ?? 0} listener
        {(nodeData.listenerCount ?? 0) === 1 ? "" : "s"}
      </p>
      {nodeData.isEntryBeat ? (
        <p className="mt-1 text-xs text-primary">Entry beat</p>
      ) : null}
    </div>
  );
}

type DialogBeatFlowNodeData = {
  label: string;
  lineCount?: number;
  isEntryBeat?: boolean;
  visibleEndpointAnchors?: BeatPathAnchor[];
};

export function DialogBeatFlowNode({ data, selected }: NodeProps) {
  const nodeData = data as DialogBeatFlowNodeData;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Dialog beat ${nodeData.label}`}
      style={beatNodeShellStyle}
      className={`group relative min-w-[10rem] max-w-[14rem] rounded-md border bg-card px-3 py-2 shadow-sm ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <BeatHandleRing
        selected={selected}
        visibleEndpointAnchors={nodeData.visibleEndpointAnchors}
      />
      <p className="flex items-center gap-1 text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
        <MessageCircle className="size-3" aria-hidden />
        Dialog
      </p>
      <p className="font-medium">{nodeData.label}</p>
      {nodeData.lineCount != null && nodeData.lineCount > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {dialogLineCountLabel(nodeData.lineCount)}
        </p>
      ) : null}
      {nodeData.isEntryBeat ? (
        <p className="mt-1 text-xs text-primary">Entry beat</p>
      ) : null}
    </div>
  );
}

export const beatNodeTypes = {
  beat: BeatFlowNode,
  changeActiveSet: ChangeActiveSetBeatFlowNode,
  moveCharacter: MoveCharacterBeatFlowNode,
  timer: TimerBeatFlowNode,
  liveSet: LiveSetBeatFlowNode,
  dialog: DialogBeatFlowNode,
  remoteEntry: RemoteEntryFlowNode,
};