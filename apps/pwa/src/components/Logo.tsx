import { birdSrc } from "../lib/bird";

/** The simple bird-on-stripes mark: reads well at small sizes (header badge). Dressed up on special days. */
export function Logo({ className = "h-12 w-12" }: { className?: string }) {
  return <img src={birdSrc("mark")} alt="" aria-hidden="true" className={`object-contain ${className}`} />;
}
