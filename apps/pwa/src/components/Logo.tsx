import { birdSrc } from "../lib/bird";
import { REDUCED_MOTION, useMediaQuery } from "../lib/useMediaQuery";

/** The simple bird-on-stripes mark: reads well at small sizes (header badge). Dressed up and moving with the occasion. */
export function Logo({ className = "h-12 w-12" }: { className?: string }) {
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  return <img src={birdSrc(reducedMotion ? "mark" : "mark-moving")} alt="" aria-hidden="true" className={`object-contain ${className}`} />;
}
