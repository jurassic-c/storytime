import type { LiveSetListener } from "./live-set-listeners.js";

export {
  liveSetListenerSchema as storyListenerSchema,
  type LiveSetListener as StoryListener,
  listenerGraphSchema,
  listenerPayloadWhenSchema,
  listenerStateConditionSchema,
  readListenerApplyEffects,
  readListenerFollowPathEdgeId,
  readListenerStateCondition,
  matchesLiveSetListenerEvent as matchesStoryListenerEvent,
} from "./live-set-listeners.js";

export function readSceneRules(scene: {
  sceneRules?: LiveSetListener[];
}): LiveSetListener[] {
  return scene.sceneRules ?? [];
}

export function readBeatListeners(beat: {
  beatListeners?: LiveSetListener[];
}): LiveSetListener[] {
  return beat.beatListeners ?? [];
}
