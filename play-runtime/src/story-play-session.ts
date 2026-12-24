import {
  dialogBeatHasTerminalPlayerChoice,
  isLiveSetConverted,
  parseDialogBeatBody,
  readMoveCharacterBody,
  readNarrationShowContinue,
  readTimerBeatBody,
  type StoryDocument,
  type StoryEffect,
  type TimerAttachment,
} from "@storytime/schema";

import type { Clock } from "./clock.js";
import { SystemClock } from "./clock.js";
import { applyEffects } from "./effect-applier.js";
import {
  evaluateEdgeAvailable,
  evaluateEnterGates,
} from "./gate-evaluator.js";
import {
  listOutgoingChoiceOptions,
  readNarrationText,
  resolvePlayPosition,
  selectAutoAdvanceBeatEdge,
  type PlayPosition,
  positionForBeatId,
} from "./graph-navigation.js";
import {
  applyChangeActiveSetSilent,
  applyEnterSet,
  applyLeaveSet,
  applyMoveCharacterToLocation,
  applyPlayStartForScene,
  createCharacterSetStageState,
  resetCharacterSetStageState,
  listOnStageCast,
  readRuntimeActiveSetName,
  type CharacterSetStageState,
  type StageCastMember,
} from "./character-set-stage.js";
import { bootstrapLiveState, type LiveState } from "./live-state-bootstrap.js";
import {
  PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE,
  PLAYTEST_NO_AVAILABLE_CHOICE_OPTION_MESSAGE,
  PLAYTEST_UNSUPPORTED_BEAT_MESSAGE,
  PLAYTEST_UNSUPPORTED_DIALOG_PLAYER_CHOICE_MESSAGE,
  PlaytestError,
  playtestStoppedMessage,
} from "./playtest-error.js";
import {
  runReactionsForEvent,
  type DispatchEventContext,
  type ReactionRunnerContext,
} from "./reaction-runner.js";
import { finishNonLiveSetBeat } from "./beat-traversal.js";
import { runMoveCharacterSteps } from "./move-character-beat.js";
import { TimerScheduler } from "./timer-scheduler.js";
import { createArmedLiveSetSet } from "./live-set-arming.js";
import {
  BeatActiveWindow,
  LiveSetDispatchQueue,
  LiveSetFollowPathSlot,
} from "./live-set-dispatch-queue.js";
import { dispatchLiveSetSceneEvent } from "./live-set-listener-dispatcher.js";
import {
  decodeStageActionValue,
  listStageActionCharacterRows,
  readBeatAttributesForPlaytest,
  type StageActionCharacterRow,
  type StageActionCommand,
} from "./stage-action-options.js";

export type StoryPlaySessionOptions = {
  presentationAck?: "ui" | "immediate";
};

export type PlayContextTitles = {
  actTitle: string;
  sceneTitle: string;
  beatTitle: string;
};

export type PlayTimerView = {
  attachmentId?: string;
  timerBeatId?: string;
  remainingMs: number;
};

export type PlayChoiceView = {
  edgeId: string;
  label: string;
  disabled: boolean;
  reason?: string;
};

export type DialogLineView = {
  speakerLabel: string;
  text: string;
};

export type StoryPlayViewModel = {
  phase: "running" | "terminal" | "error";
  storyTitle: string;
  position: PlayPosition;
  contextTitles: PlayContextTitles;
  beatKind: string;
  narrationText: string | null;
  dialogTranscript: DialogLineView[];
  dialogCurrentLine: DialogLineView | null;
  timers: PlayTimerView[];
  awaitingContinue: boolean;
  choices: PlayChoiceView[];
  stageCast: StageCastMember[];
  stageActiveSetName: string | null;
  stageActionsEnabled: boolean;
  stageActionCharacters: StageActionCharacterRow[];
  beatAttributesReadOnly: Array<{ key: string; value: string }>;
  errorMessage?: string;
};

export type { StageActionCommand, StageActionCharacterRow } from "./stage-action-options.js";

type DialogLineNode = {
  kind: "line";
  id: string;
  text: string;
  speakerId?: string | null;
};

function resolveDialogSpeakerLabel(
  document: StoryDocument,
  speakerId: string | null | undefined,
): string {
  if (speakerId == null || speakerId === "") {
    return "Narrator";
  }
  const character = document.libraries.characters?.find((item) => item?.id === speakerId);
  if (!character) {
    throw new PlaytestError(
      playtestStoppedMessage("a dialog line references a speaker that isn't in your story."),
      "dialog_unknown_speaker",
    );
  }
  return character.name ?? character.title ?? speakerId;
}

function assertDialogLinePlayable(text: string): void {
  if (text.trim().length === 0) {
    throw new PlaytestError(
      playtestStoppedMessage("a dialog line has no text."),
      "empty_dialog_line",
    );
  }
}

function readTimerAttachments(beat: StoryDocument["beats"][number]): TimerAttachment[] {
  if (beat.kind !== "narration" || beat.body == null || typeof beat.body !== "object") {
    return [];
  }
  const attachments = (beat.body as { attachments?: unknown }).attachments;
  if (!Array.isArray(attachments)) {
    return [];
  }
  return attachments.filter(
    (item): item is TimerAttachment =>
      item != null &&
      typeof item === "object" &&
      (item as TimerAttachment).kind === "timer" &&
      typeof (item as TimerAttachment).id === "string",
  );
}

export type { StageCastMember } from "./character-set-stage.js";

export class StoryPlaySession {
  private readonly document: StoryDocument;
  private liveState: LiveState;
  private readonly characterSetStage: CharacterSetStageState;
  private readonly clock: Clock;
  private readonly presentationAck: "ui" | "immediate";
  private readonly timerScheduler: TimerScheduler;
  private position: PlayPosition;
  private awaitingContinue = false;
  private continueHandler: (() => void) | null = null;
  private pendingPresentationAck = false;
  private fatalError: PlaytestError | null = null;
  private readonly liveSetDispatchQueue = new LiveSetDispatchQueue();
  private readonly liveSetFollowPathSlot = new LiveSetFollowPathSlot();
  private readonly beatActiveWindow = new BeatActiveWindow();
  private armedLiveSetBeatIds = new Set<string>();
  private dialogLineQueue: DialogLineNode[] = [];
  private dialogLineCursor = 0;
  private dialogTranscript: DialogLineView[] = [];
  private dialogCurrentLine: DialogLineView | null = null;

  constructor(
    document: StoryDocument,
    clock: Clock = new SystemClock(),
    options: StoryPlaySessionOptions = {},
  ) {
    this.document = document;
    this.presentationAck = options.presentationAck ?? "immediate";
    this.liveState = bootstrapLiveState(document);
    this.characterSetStage = createCharacterSetStageState();
    this.clock = clock;
    // Unlanded sentinel so the first enterBeat emits scene.start for the entry scene (TRD §3.4).
    this.position = { actId: "", sceneId: "", beatId: "" };
    this.timerScheduler = new TimerScheduler({
      onTimerCompleted: (timerId) => {
        this.onSchedulerTimerCompleted(timerId);
      },
    });

    this.enterBeat(document.entry.beatId);
  }

  getLiveState(): LiveState {
    return this.liveState;
  }

  /** Test hook for dispatch queue depth (T-26). */
  getDispatchQueueDepth(): number {
    return this.liveSetDispatchQueue.size;
  }

  tick(): void {
    this.timerScheduler.tick(this.clock.now());
  }

  continue(): void {
    if (!this.awaitingContinue || !this.continueHandler) {
      return;
    }
    const handler = this.continueHandler;
    this.awaitingContinue = false;
    this.continueHandler = null;
    handler();
  }

  restart(): void {
    this.timerScheduler.reset();
    this.awaitingContinue = false;
    this.continueHandler = null;
    this.fatalError = null;
    this.pendingPresentationAck = false;
    this.liveState = bootstrapLiveState(this.document);
    resetCharacterSetStageState(this.characterSetStage);
    this.position = { actId: "", sceneId: "", beatId: "" };
    this.armedLiveSetBeatIds = new Set();
    this.liveSetFollowPathSlot.discard();
    this.liveSetDispatchQueue.clear();
    this.beatActiveWindow.clear();
    this.clearDialogPlayState();
    this.enterBeat(this.document.entry.beatId);
    this.deferLegacyNarrationPresentationAfterRestart();
  }

  executeStageAction(characterId: string, action: StageActionCommand): void {
    if (this.fatalError) {
      return;
    }
    const { beat } = resolvePlayPosition(this.document, this.position);
    if (beat.kind !== "liveSet") {
      throw new PlaytestError(
        playtestStoppedMessage("stage actions are only available on a Live Set beat."),
        "stage_action_not_on_live_set",
      );
    }

    const scene = this.sceneForCurrentPosition();
    const activeSetId = this.characterSetStage.runtimeActiveSetId;
    if (!scene || !activeSetId) {
      return;
    }

    if (!scene.attachedCharacterIds?.includes(characterId)) {
      return;
    }

    switch (action.kind) {
      case "enterSet":
        this.executeEnterSet(characterId, activeSetId);
        return;
      case "leaveSet":
        this.executeLeaveSet(characterId, activeSetId);
        return;
      case "moveToLocation":
        this.executeMoveCharacterToLocation(characterId, activeSetId, action.locationId);
        return;
      default:
        return;
    }
  }

  executeStageActionSelection(characterId: string, encodedValue: string): void {
    const action = decodeStageActionValue(encodedValue);
    if (!action) {
      return;
    }
    this.executeStageAction(characterId, action);
  }

  selectPath(edgeId: string): void {
    if (this.fatalError || this.awaitingContinue) {
      return;
    }
    const edge = this.document.edges.beat.find((item) => item.id === edgeId);
    if (!edge?.toBeatId) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction follows a path that isn't available from the current beat.",
          ),
          "missing_edge_target",
        ),
      );
    }
    if (edge.fromBeatId !== this.position.beatId) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction follows a path that isn't available from the current beat.",
          ),
          "edge_not_from_current_beat",
        ),
      );
    }
    const availability = evaluateEdgeAvailable(edge, this.liveState);
    if (!availability.available) {
      return;
    }
    if (isLiveSetConverted(this.document)) {
      const { beat } = resolvePlayPosition(this.document, this.position);
      if (beat.kind === "choice") {
        this.dispatchEvent("beat.ended", { beatId: this.position.beatId });
      }
    }
    this.enterBeat(edge.toBeatId, edge.effects);
  }

  getViewModel(): StoryPlayViewModel {
    if (this.fatalError) {
      return this.buildViewModel("error", { errorMessage: this.fatalError.message });
    }
    const { act, scene, beat } = resolvePlayPosition(this.document, this.position);
    const now = this.clock.now();
    const timers: PlayTimerView[] = [];
    if (isLiveSetConverted(this.document) && beat.kind === "timer") {
      const remainingMs = this.timerScheduler.getRemainingMs(beat.id, now);
      if (remainingMs !== null) {
        timers.push({ timerBeatId: beat.id, remainingMs });
      }
    } else {
      for (const attachment of readTimerAttachments(beat)) {
        const remainingMs = this.timerScheduler.getRemainingMs(attachment.id, now);
        if (remainingMs !== null) {
          timers.push({ attachmentId: attachment.id, remainingMs });
        }
      }
    }

    const showChoices =
      beat.kind === "choice" &&
      !this.awaitingContinue &&
      timers.length === 0;

    const choices: PlayChoiceView[] = showChoices
      ? listOutgoingChoiceOptions(this.document, beat.id)
          .map((option) => {
            const edge = this.document.edges.beat.find((item) => item.id === option.edgeId);
            const availability = evaluateEdgeAvailable(edge ?? {}, this.liveState);
            return {
              ...option,
              disabled: !availability.available,
              reason: availability.reason,
            };
          })
          .filter((choice) => !choice.disabled)
      : [];

    if (showChoices && choices.length === 0) {
      const hasGatedOptions = listOutgoingChoiceOptions(this.document, beat.id).length > 0;
      if (hasGatedOptions) {
        this.fatalError = new PlaytestError(
          PLAYTEST_NO_AVAILABLE_CHOICE_OPTION_MESSAGE,
          "no_available_choice_option",
        );
        return this.buildViewModel("error", { errorMessage: this.fatalError.message });
      }
    }

    const isTerminal =
      !this.awaitingContinue &&
      !this.pendingPresentationAck &&
      timers.length === 0 &&
      beat.kind !== "choice" &&
      beat.kind !== "dialog" &&
      beat.kind !== "liveSet" &&
      this.isNarrationDeadEnd(beat);

    const dialogFields =
      beat.kind === "dialog"
        ? {
            dialogTranscript: [...this.dialogTranscript],
            dialogCurrentLine: this.dialogCurrentLine,
          }
        : { dialogTranscript: [], dialogCurrentLine: null };

    return this.buildViewModel(isTerminal ? "terminal" : "running", {
      narrationText: beat.kind === "dialog" ? null : readNarrationText(beat),
      timers,
      choices,
      ...dialogFields,
    });
  }

  private buildViewModel(
    phase: StoryPlayViewModel["phase"],
    partial: Partial<
      Pick<
        StoryPlayViewModel,
        | "narrationText"
        | "dialogTranscript"
        | "dialogCurrentLine"
        | "timers"
        | "choices"
        | "errorMessage"
      >
    > = {},
  ): StoryPlayViewModel {
    const { act, scene, beat } = resolvePlayPosition(this.document, this.position);
    return {
      phase,
      storyTitle: this.document.title,
      position: { ...this.position },
      contextTitles: {
        actTitle: act.name ?? act.title ?? "—",
        sceneTitle: scene.name ?? scene.title ?? "—",
        beatTitle: beat.name ?? beat.title ?? "—",
      },
      beatKind: beat.kind,
      narrationText: partial.narrationText ?? readNarrationText(beat),
      dialogTranscript: partial.dialogTranscript ?? [],
      dialogCurrentLine: partial.dialogCurrentLine ?? null,
      timers: partial.timers ?? [],
      awaitingContinue: this.awaitingContinue,
      choices: partial.choices ?? [],
      stageCast: listOnStageCast(this.document, scene, this.characterSetStage),
      stageActiveSetName: readRuntimeActiveSetName(this.document, this.characterSetStage),
      stageActionsEnabled: beat.kind === "liveSet",
      stageActionCharacters:
        beat.kind === "liveSet"
          ? listStageActionCharacterRows(this.document, scene, this.characterSetStage)
          : [],
      beatAttributesReadOnly: readBeatAttributesForPlaytest(beat),
      errorMessage: partial.errorMessage,
    };
  }

  private raise(error: PlaytestError): never {
    this.fatalError = error;
    throw error;
  }

  private isNarrationDeadEnd(beat: StoryDocument["beats"][number]): boolean {
    if (isLiveSetConverted(this.document)) {
      return false;
    }
    return beat.kind === "narration";
  }

  private deferLegacyNarrationPresentationAfterRestart(): void {
    if (this.presentationAck !== "ui" || isLiveSetConverted(this.document)) {
      return;
    }
    const beat = this.document.beats.find((item) => item.id === this.position.beatId);
    if (!beat || !this.isNarrationDeadEnd(beat)) {
      return;
    }
    this.pendingPresentationAck = true;
  }

  acknowledgeBeatPresented(): void {
    if (!this.pendingPresentationAck || this.fatalError) {
      return;
    }
    this.pendingPresentationAck = false;
    this.completeConvertedNarration(this.position.beatId);
  }

  private beginConvertedNarrationPacing(beat: StoryDocument["beats"][number]): void {
    if (readNarrationShowContinue(beat)) {
      this.awaitingContinue = true;
      this.continueHandler = () => this.completeConvertedNarration(beat.id);
      return;
    }
    this.pendingPresentationAck = true;
    if (this.presentationAck === "immediate") {
      this.acknowledgeBeatPresented();
    }
  }

  private clearDialogPlayState(): void {
    this.dialogLineQueue = [];
    this.dialogLineCursor = 0;
    this.dialogTranscript = [];
    this.dialogCurrentLine = null;
  }

  private beginConvertedDialogPacing(beat: StoryDocument["beats"][number]): void {
    const body = parseDialogBeatBody(beat);
    if (!body || body.nodes.length === 0) {
      this.raise(
        new PlaytestError(PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE, "empty_dialog_beat"),
      );
    }
    const lineNodes = body.nodes.filter(
      (node): node is DialogLineNode => node.kind === "line",
    );
    if (lineNodes.length === 0) {
      this.raise(
        new PlaytestError(PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE, "empty_dialog_beat"),
      );
    }
    this.dialogLineQueue = lineNodes;
    this.dialogLineCursor = 0;
    this.dialogTranscript = [];
    this.presentDialogLine(beat.id);
  }

  private presentDialogLine(beatId: string): void {
    const line = this.dialogLineQueue[this.dialogLineCursor];
    if (!line) {
      this.raise(
        new PlaytestError(PLAYTEST_EMPTY_DIALOG_BEAT_MESSAGE, "empty_dialog_beat"),
      );
    }
    assertDialogLinePlayable(line.text);
    this.dialogCurrentLine = {
      speakerLabel: resolveDialogSpeakerLabel(this.document, line.speakerId),
      text: line.text,
    };
    this.awaitingContinue = true;
    this.continueHandler = () => this.onDialogContinue(beatId);
  }

  private onDialogContinue(beatId: string): void {
    if (this.dialogCurrentLine) {
      this.dialogTranscript.push(this.dialogCurrentLine);
      this.dialogCurrentLine = null;
    }
    this.dialogLineCursor += 1;
    if (this.dialogLineCursor < this.dialogLineQueue.length) {
      this.presentDialogLine(beatId);
      return;
    }
    const beat = this.document.beats.find((item) => item.id === beatId);
    if (beat && dialogBeatHasTerminalPlayerChoice(beat)) {
      this.raise(
        new PlaytestError(
          PLAYTEST_UNSUPPORTED_DIALOG_PLAYER_CHOICE_MESSAGE,
          "unsupported_dialog_player_choice",
        ),
      );
    }
    this.completeConvertedNonLiveSetBeat(beatId, "dialog");
  }

  private completeConvertedNarration(beatId: string): void {
    this.completeConvertedNonLiveSetBeat(beatId, "narration");
  }

  private completeConvertedNonLiveSetBeat(
    beatId: string,
    expectedKind: "dialog" | "narration",
  ): void {
    const beat = this.document.beats.find((item) => item.id === beatId);
    if (!beat || beat.kind !== expectedKind || !isLiveSetConverted(this.document)) {
      return;
    }
    try {
      this.dispatchEvent("beat.ended", { beatId });
      const { scene } = resolvePlayPosition(this.document, this.position);
      finishNonLiveSetBeat(
        this.document,
        beatId,
        scene.id,
        beat.name ?? beat.title ?? "—",
        {
          liveState: this.liveState,
          enterBeat: (nextBeatId, effects) => this.enterBeat(nextBeatId, effects),
        },
      );
    } catch (error) {
      if (error instanceof PlaytestError) {
        this.fatalError = error;
        return;
      }
      throw error;
    }
  }

  private reactionContext(): ReactionRunnerContext {
    return {
      document: this.document,
      getCurrentBeatId: () => this.position.beatId,
      followBeatEdge: (edgeId) => this.followBeatEdge(edgeId),
      dispatchEvent: (event, context) => this.dispatchEvent(event, context),
      executeEnterSet: (characterId, setId) => this.executeEnterSet(characterId, setId),
      executeLeaveSet: (characterId, setId) => this.executeLeaveSet(characterId, setId),
      executeMoveCharacterToLocation: (characterId, setId, locationId) =>
        this.executeMoveCharacterToLocation(characterId, setId, locationId),
      timerScheduler: this.timerScheduler,
      nowMs: () => this.clock.now(),
      onAwaitingContinue: (resume) => {
        this.awaitingContinue = true;
        this.continueHandler = resume;
      },
    };
  }

  private onSchedulerTimerCompleted(timerId: string): void {
    const timerBeat = this.document.beats.find(
      (item) => item.id === timerId && item.kind === "timer",
    );
    if (timerBeat) {
      this.handleTimerBeatSchedulerCompleted(timerId);
      return;
    }
    this.dispatchEvent("timer.completed", { attachmentId: timerId });
  }

  private dispatchEvent(event: string, context?: DispatchEventContext | string): void {
    if (!isLiveSetConverted(this.document)) {
      try {
        runReactionsForEvent(this.reactionContext(), event, context);
      } catch (error) {
        if (error instanceof PlaytestError) {
          this.raise(error);
        }
        throw error;
      }
      return;
    }

    this.liveSetDispatchQueue.enqueue(event, context);
    this.liveSetDispatchQueue.drain((item) => {
      try {
        dispatchLiveSetSceneEvent(
          {
            document: this.document,
            armedLiveSetBeatIds: this.armedLiveSetBeatIds,
            currentBeatId: this.position.beatId,
            followPathSlot: this.liveSetFollowPathSlot,
            beatActiveWindow: this.beatActiveWindow,
            liveState: this.liveState,
          },
          item.event,
          item.context,
        );
        this.consumeQueuedListenerFollowPath();
      } catch (error) {
        if (error instanceof PlaytestError) {
          this.liveSetDispatchQueue.clear();
          this.liveSetFollowPathSlot.discard();
          this.raise(error);
        }
        throw error;
      }
    });
  }

  private consumeQueuedListenerFollowPath(): void {
    const edgeId = this.liveSetFollowPathSlot.takeFollowPath();
    if (!edgeId) {
      return;
    }
    this.followListenerPath(edgeId);
  }

  private followListenerPath(edgeId: string): void {
    const edge = this.document.edges.beat.find((item) => item.id === edgeId);
    if (!edge?.toBeatId) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction follows a path that isn't available from the current beat.",
          ),
          "missing_edge_target",
        ),
      );
    }
    if (edge.fromBeatId !== this.position.beatId) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction follows a path that isn't available from the current beat.",
          ),
          "edge_not_from_current_beat",
        ),
      );
    }
    const availability = evaluateEdgeAvailable(edge, this.liveState);
    if (!availability.available) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage("a listener follow path is blocked by its edge gates."),
          "edge_gates_failed",
        ),
      );
    }
    this.enterBeat(edge.toBeatId, edge.effects);
  }

  private sceneForCurrentPosition(): StoryDocument["scenes"][number] | undefined {
    return this.document.scenes.find((item) => item.id === this.position.sceneId);
  }

  private assertEnterLeaveTargets(
    characterId: string,
    setId: string,
    errorCode: "invalid_enter_set" | "invalid_leave_set",
  ): void {
    const scene = this.sceneForCurrentPosition();
    if (!scene?.attachedSetIds?.includes(setId)) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction references a set that isn't attached to this scene.",
          ),
          errorCode,
        ),
      );
    }

    const characterExists = (this.document.libraries.characters ?? []).some(
      (item) => item?.id === characterId,
    );
    if (!characterExists) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction references a character that doesn't exist in your story.",
          ),
          errorCode,
        ),
      );
    }
  }

  private executeEnterSet(characterId: string, setId: string): void {
    this.assertEnterLeaveTargets(characterId, setId, "invalid_enter_set");
    const changed = applyEnterSet(this.characterSetStage, characterId, setId);
    if (!changed) {
      return;
    }
    this.dispatchEvent("characterEnteredSet", {
      payload: { character: characterId, set: setId },
    });
  }

  private executeLeaveSet(characterId: string, setId: string): void {
    this.assertEnterLeaveTargets(characterId, setId, "invalid_leave_set");
    const changed = applyLeaveSet(this.characterSetStage, characterId, setId);
    if (!changed) {
      return;
    }
    this.dispatchEvent("characterLeftSet", {
      payload: { character: characterId, set: setId },
    });
  }

  private assertMoveTargets(
    characterId: string,
    setId: string,
    locationId: string,
  ): void {
    this.assertEnterLeaveTargets(characterId, setId, "invalid_move_target");

    const set = (this.document.libraries.sets ?? []).find((item) => item?.id === setId);
    const locationExists = (set?.locations ?? []).some((item) => item?.id === locationId);
    if (!locationExists) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a move reaction references a location that isn't on that set.",
          ),
          "invalid_move_target",
        ),
      );
    }
  }

  private executeMoveCharacterToLocation(
    characterId: string,
    setId: string,
    locationId: string,
  ): void {
    this.assertMoveTargets(characterId, setId, locationId);
    const result = applyMoveCharacterToLocation(
      this.characterSetStage,
      characterId,
      setId,
      locationId,
    );

    const batch: Array<{ event: string; context: DispatchEventContext }> = [];
    if (result.autoEntered) {
      batch.push({
        event: "characterEnteredSet",
        context: { payload: { character: characterId, set: setId } },
      });
    }
    if (result.locationSlotChanged) {
      batch.push({
        event: "characterEnteredSetLocation",
        context: {
          payload: { character: characterId, set: setId, location: locationId },
        },
      });
    }

    for (const item of batch) {
      this.dispatchEvent(item.event, item.context);
    }
  }

  private followBeatEdge(edgeId: string): void {
    const edge = this.document.edges.beat.find((item) => item.id === edgeId);
    if (!edge?.toBeatId) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction follows a path that isn't available from the current beat.",
          ),
          "missing_edge_target",
        ),
      );
    }
    this.enterBeat(edge.toBeatId, edge.effects);
  }

  private enterBeat(beatId: string, pathEffects?: StoryEffect[]): void {
    this.clearDialogPlayState();
    const leavingBeatId = this.position.beatId;
    if (leavingBeatId && leavingBeatId !== beatId) {
      this.timerScheduler.cancel(leavingBeatId);
      this.pendingPresentationAck = false;
      if (isLiveSetConverted(this.document)) {
        const leavingBeat = this.document.beats.find((item) => item.id === leavingBeatId);
        if (leavingBeat?.kind === "liveSet") {
          this.dispatchEvent("beat.ended", { beatId: leavingBeatId });
        }
      }
    }

    const targetBeat = this.document.beats.find((item) => item.id === beatId);
    if (!targetBeat) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a reaction tries to Go to a beat that doesn't exist in your saved story.",
          ),
          "missing_beat",
        ),
      );
    }

    if (
      targetBeat.kind !== "narration" &&
      targetBeat.kind !== "choice" &&
      targetBeat.kind !== "changeActiveSet" &&
      targetBeat.kind !== "moveCharacter" &&
      targetBeat.kind !== "timer" &&
      targetBeat.kind !== "liveSet" &&
      targetBeat.kind !== "dialog"
    ) {
      this.raise(
        new PlaytestError(PLAYTEST_UNSUPPORTED_BEAT_MESSAGE, "unsupported_beat_kind"),
      );
    }

    applyEffects(pathEffects, this.liveState);

    if (!evaluateEnterGates(targetBeat.enterGates, this.liveState)) {
      this.raise(
        new PlaytestError("Beat entry blocked by enterGates", "enter_gates_failed"),
      );
    }

    const next = positionForBeatId(this.document, beatId);
    const sceneChanged = next.sceneId !== this.position.sceneId;
    this.position = next;

    applyEffects(targetBeat.onEnter, this.liveState);

    if (targetBeat.kind === "moveCharacter") {
      if (sceneChanged) {
        this.armedLiveSetBeatIds = createArmedLiveSetSet(this.document, next.sceneId);
        applyPlayStartForScene(this.document, next.sceneId, this.characterSetStage);
        this.dispatchEvent("scene.start");
      }
      this.dispatchEvent("beat.entered", { beatId });
      this.runMoveCharacterBeat(targetBeat, beatId, next.sceneId);
      return;
    }

    if (targetBeat.kind === "timer") {
      if (sceneChanged) {
        this.armedLiveSetBeatIds = createArmedLiveSetSet(this.document, next.sceneId);
        applyPlayStartForScene(this.document, next.sceneId, this.characterSetStage);
        this.dispatchEvent("scene.start");
      }
      this.dispatchEvent("beat.entered", { beatId });
      this.runTimerBeat(targetBeat, beatId);
      return;
    }

    if (targetBeat.kind === "liveSet") {
      this.liveSetFollowPathSlot.discard();
      if (sceneChanged) {
        this.armedLiveSetBeatIds = createArmedLiveSetSet(this.document, next.sceneId);
        applyPlayStartForScene(this.document, next.sceneId, this.characterSetStage);
        this.dispatchEvent("scene.start");
      }
      this.dispatchEvent("beat.entered", { beatId });
      return;
    }

    if (targetBeat.kind === "changeActiveSet") {
      if (sceneChanged) {
        this.armedLiveSetBeatIds = createArmedLiveSetSet(this.document, next.sceneId);
        applyPlayStartForScene(this.document, next.sceneId, this.characterSetStage);
        this.dispatchEvent("scene.start");
      }
      this.applyChangeActiveSetBeat(targetBeat, next.sceneId, beatId);
      return;
    }

    if (sceneChanged) {
      this.armedLiveSetBeatIds = createArmedLiveSetSet(this.document, next.sceneId);
      applyPlayStartForScene(this.document, next.sceneId, this.characterSetStage);
      this.dispatchEvent("scene.start");
    }
    this.dispatchEvent("beat.entered", { beatId });
    if (isLiveSetConverted(this.document) && targetBeat.kind === "narration") {
      this.beginConvertedNarrationPacing(targetBeat);
    }
    if (isLiveSetConverted(this.document) && targetBeat.kind === "dialog") {
      this.beginConvertedDialogPacing(targetBeat);
    }
  }

  private runTimerBeat(
    beat: StoryDocument["beats"][number],
    fromBeatId: string,
  ): void {
    const body = readTimerBeatBody(beat);
    if (!body) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage("a timer beat has no valid duration in your saved story."),
          "timer_invalid_duration",
        ),
      );
    }

    this.timerScheduler.start(fromBeatId, body.durationMs, this.clock.now());
  }

  private handleTimerBeatSchedulerCompleted(beatId: string): void {
    if (this.position.beatId !== beatId) {
      return;
    }
    this.dispatchEvent("timer.completed", { timerBeatId: beatId });

    const beat = this.document.beats.find((item) => item.id === beatId);
    if (!beat || beat.kind !== "timer") {
      return;
    }

    this.timerScheduler.cancel(beatId);

    if (isLiveSetConverted(this.document)) {
      try {
        this.dispatchEvent("beat.ended", { beatId });
        const scene = this.document.scenes.find((item) => item.id === this.position.sceneId);
        if (!scene) {
          return;
        }
        finishNonLiveSetBeat(
          this.document,
          beatId,
          scene.id,
          beat.name ?? beat.title ?? "—",
          {
            liveState: this.liveState,
            enterBeat: (nextBeatId, effects) => this.enterBeat(nextBeatId, effects),
          },
        );
      } catch (error) {
        if (error instanceof PlaytestError) {
          this.fatalError = error;
        } else {
          throw error;
        }
      }
      return;
    }

    const nextEdge = selectAutoAdvanceBeatEdge(this.document, beatId, this.position.sceneId);
    if (!nextEdge) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a timer beat has no next beat to continue to. Add an outgoing edge from this beat.",
          ),
          "timer_beat_dead_end",
        ),
      );
      return;
    }
    this.enterBeat(nextEdge.toBeatId!, nextEdge.effects);
  }

  private runMoveCharacterBeat(
    beat: StoryDocument["beats"][number],
    fromBeatId: string,
    sceneId: string,
  ): void {
    const { steps } = readMoveCharacterBody(beat);
    runMoveCharacterSteps(steps, {
      enterSet: (characterId, setId) => this.executeEnterSet(characterId, setId),
      leaveSet: (characterId, setId) => this.executeLeaveSet(characterId, setId),
      moveCharacterToLocation: (characterId, setId, locationId) =>
        this.executeMoveCharacterToLocation(characterId, setId, locationId),
    });

    if (isLiveSetConverted(this.document)) {
      try {
        this.dispatchEvent("beat.ended", { beatId: fromBeatId });
        const scene = this.document.scenes.find((item) => item.id === sceneId);
        if (!scene) {
          return;
        }
        finishNonLiveSetBeat(
          this.document,
          fromBeatId,
          sceneId,
          beat.name ?? beat.title ?? "—",
          {
            liveState: this.liveState,
            enterBeat: (nextBeatId, effects) => this.enterBeat(nextBeatId, effects),
          },
        );
      } catch (error) {
        if (error instanceof PlaytestError) {
          this.fatalError = error;
          return;
        }
        throw error;
      }
      return;
    }

    const nextEdge = selectAutoAdvanceBeatEdge(this.document, fromBeatId, sceneId);
    if (!nextEdge) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a move character(s) beat has no next beat to continue to. Add an outgoing edge from this beat.",
          ),
          "move_character_dead_end",
        ),
      );
      return;
    }

    this.enterBeat(nextEdge.toBeatId!, nextEdge.effects);
  }

  private applyChangeActiveSetBeat(
    beat: StoryDocument["beats"][number],
    sceneId: string,
    fromBeatId: string,
  ): void {
    const scene = this.document.scenes.find((item) => item.id === sceneId);
    const body = beat.body as {
      setId?: string;
      characterLocationOverrides?: Record<string, string | null>;
    } | undefined;
    const setId = typeof body?.setId === "string" ? body.setId : "";
    if (!scene || !setId || !(scene.attachedSetIds ?? []).includes(setId)) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a change active set beat targets a set that is not attached to this scene.",
          ),
          "change_active_set_invalid_set",
        ),
      );
    }
    if (isLiveSetConverted(this.document)) {
      this.dispatchEvent("beat.entered", { beatId: fromBeatId });
    }

    applyChangeActiveSetSilent(this.characterSetStage, setId, {
      castCharacterIds: scene.attachedCharacterIds ?? [],
      locationOverrides: body?.characterLocationOverrides,
    });

    if (isLiveSetConverted(this.document)) {
      try {
        this.dispatchEvent("beat.ended", { beatId: fromBeatId });
        finishNonLiveSetBeat(
          this.document,
          fromBeatId,
          sceneId,
          beat.name ?? beat.title ?? "—",
          {
            liveState: this.liveState,
            enterBeat: (nextBeatId, effects) => this.enterBeat(nextBeatId, effects),
          },
        );
      } catch (error) {
        if (error instanceof PlaytestError) {
          this.fatalError = error;
        } else {
          throw error;
        }
      }
      return;
    }

    const nextEdge = selectAutoAdvanceBeatEdge(this.document, fromBeatId, sceneId);
    if (!nextEdge) {
      this.raise(
        new PlaytestError(
          playtestStoppedMessage(
            "a change active set beat has no next beat to continue to. Add an outgoing edge from this cut.",
          ),
          "change_active_set_dead_end",
        ),
      );
      return;
    }

    this.enterBeat(nextEdge.toBeatId!, nextEdge.effects);
  }
}