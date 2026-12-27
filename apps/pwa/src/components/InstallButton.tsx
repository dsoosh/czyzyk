import { useState } from "react";
import { androidBridge } from "../lib/androidApp";
import { promptInstall, useInstallOffer } from "../lib/install";
import { isIos, isStandalone } from "../lib/push";
import { IosInstructions } from "./IosInstructions";

/** "Zainstaluj aplikację": the system dialog where the browser offers it, steps on iPhone, otherwise nothing. */
export function InstallButton() {
  const offered = useInstallOffer();
  const [showSteps, setShowSteps] = useState(false);
  if (androidBridge() || isStandalone(navigator, window)) return null;
  const ios = isIos(navigator);
  if (!offered && !ios) return null;
  return (
    <div className="space-y-3 text-left">
      <button
        type="button"
        aria-expanded={ios ? showSteps : undefined}
        onClick={() => (ios ? setShowSteps((shown) => !shown) : void promptInstall())}
        className="min-h-11 w-full rounded-full border border-brand-700 px-5 py-2.5 font-semibold text-brand-700 hover:bg-brand-100"
      >
        Zainstaluj aplikację
      </button>
      {ios && showSteps && <IosInstructions purpose="install" />}
    </div>
  );
}
