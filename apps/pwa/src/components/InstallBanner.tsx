import { useState } from "react";
import { useLocation } from "react-router";
import { androidBridge } from "../lib/androidApp";
import { dismissBanner, isBannerDismissed } from "../lib/bannerDismissal";
import { promptInstall, useInstallOffer } from "../lib/install";
import { isStandalone } from "../lib/push";

const DISMISSED_KEY = "czyzyk.installBanner.dismissedAt";

/**
 * Install offer on the home page. Only where the browser can open its dialog: on iPhone
 * the push banner already leads to the home screen steps.
 */
export function InstallBanner() {
  const { pathname } = useLocation();
  const offered = useInstallOffer();
  const [dismissed, setDismissed] = useState(() => isBannerDismissed(DISMISSED_KEY));
  if (pathname !== "/" || !offered || dismissed || androidBridge() || isStandalone(navigator, window)) return null;

  const later = () => {
    dismissBanner(DISMISSED_KEY);
    setDismissed(true);
  };

  return (
    <section aria-label="Zainstaluj aplikację" className="mb-4 space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-700">
        <strong className="text-ink">Zainstaluj aplikację</strong>, żeby otwierać Czyżyka z ikony na ekranie.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void promptInstall()} className="rounded-lg bg-brand-700 px-4 py-2 font-semibold text-white">
          Zainstaluj
        </button>
        <button type="button" onClick={later} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
          Nie teraz
        </button>
      </div>
    </section>
  );
}
