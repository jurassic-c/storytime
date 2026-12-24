import { useEffect, useState } from "react";

const MOBILE_QUERY = "(max-width: 767px)";

function readMobileViewport(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  if (window.matchMedia) {
    return window.matchMedia(MOBILE_QUERY).matches;
  }
  return window.innerWidth <= 767;
}

export function useMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(readMobileViewport);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const listener = () => setIsMobile(readMobileViewport());
    listener();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  return isMobile;
}