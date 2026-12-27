import { birdSrc } from "../lib/bird";
import { REDUCED_MOTION, useMediaQuery } from "../lib/useMediaQuery";
import { NEW_ACCOUNT_HINT } from "../pages/LoginPage";

/**
 * App start: the bird lands on the "Cztery Żywioły" logo. Laid out like LoginPage (invisible button and hint),
 * so the logo stays in place when sign-in follows.
 */
export function StartScreen() {
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 overflow-hidden px-6 text-center">
      <div>
        <div className="relative mx-auto aspect-[440/460] w-64">
          {reducedMotion ? (
            <img src={birdSrc("logo")} alt="" className="h-full w-full" />
          ) : (
            // The animated canvas is 1.5x the logo around the same centre: room for the bird to fly in.
            <img src={birdSrc("start")} alt="" className="absolute -top-1/4 -left-1/4 h-[150%] w-[150%] max-w-none" />
          )}
        </div>
        <p className="relative mt-2 text-slate-600">
          Wczytywanie…
        </p>
      </div>
      <div aria-hidden="true" className="h-12" />
      <p aria-hidden="true" className="invisible text-sm">
        {NEW_ACCOUNT_HINT}
      </p>
    </main>
  );
}
