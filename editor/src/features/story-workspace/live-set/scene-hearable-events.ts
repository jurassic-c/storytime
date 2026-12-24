export const SCENE_HEARABLE_EVENTS = [
  {
    label: "Character enters location",
    code: "characterEnteredSetLocation",
  },
  { label: "Character entered set", code: "characterEnteredSet" },
  { label: "Character left set", code: "characterLeftSet" },
  { label: "Timer finished", code: "timer.completed" },
  { label: "Beat enters", code: "beat.entered" },
  { label: "Beat ends", code: "beat.ended" },
] as const;

export const LIVE_SET_EMITTED_EVENTS = [
  { label: "Beat enters", code: "beat.entered" },
  { label: "Beat ends", code: "beat.ended" },
] as const;