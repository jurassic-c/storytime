import { useEffect, useState } from "react";

export const CONTAINER_STACK_LAYOUT_QUERY = "(max-width: 1023px)";

function readContainerStackLayout(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  if (window.matchMedia) {
    return window.matchMedia(CONTAINER_STACK_LAYOUT_QUERY).matches;
  }
  return window.innerWidth <= 1023;
}

export function useContainerStackLayout(): boolean {
  const [stackLayout, setStackLayout] = useState(readContainerStackLayout);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia(CONTAINER_STACK_LAYOUT_QUERY);
    const listener = () => setStackLayout(readContainerStackLayout());
    listener();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  return stackLayout;
}