import { useEffect, useState } from "react";
import { warsawDay } from "./dates";
import { REDUCED_MOTION } from "./useMediaQuery";

/** The bird sits on the logo 1.35 s into start-*.svg; the rest lets the landing settle. */
export const LANDING_MS = 1600;
const STORAGE_KEY = "czyzyk.landing-day";

/** Without storage or matchMedia we cannot tell, so the app never waits. */
function firstStartToday(): boolean {
  try {
    if (typeof window.matchMedia !== "function" || window.matchMedia(REDUCED_MOTION).matches) return false;
    const today = warsawDay(new Date());
    if (window.localStorage.getItem(STORAGE_KEY) === today) return false;
    // Reading may work where writing is blocked; then every start would wait.
    window.localStorage.setItem(`${STORAGE_KEY}.probe`, today);
    window.localStorage.removeItem(`${STORAGE_KEY}.probe`);
    return true;
  } catch {
    return false;
  }
}

/** True while the first app start of the day should let the bird finish landing, even if the app is ready. */
export function useLanding(starting: boolean): boolean {
  const [landing, setLanding] = useState(() => starting && firstStartToday());
  useEffect(() => {
    if (!landing) return;
    const timer = setTimeout(() => {
      window.localStorage.setItem(STORAGE_KEY, warsawDay(new Date()));
      setLanding(false);
    }, LANDING_MS);
    return () => clearTimeout(timer);
  }, [landing]);
  return landing;
}
