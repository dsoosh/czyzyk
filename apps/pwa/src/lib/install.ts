import { useSyncExternalStore } from "react";

/** Chromium's install offer; not in the DOM typings. */
interface InstallOffer extends Event {
  prompt(): Promise<unknown>;
}

let offer: InstallOffer | null = null;
const subscribers = new Set<() => void>();

function setOffer(next: InstallOffer | null) {
  offer = next;
  for (const notify of subscribers) notify();
}

function onOffer(event: Event) {
  // Our button replaces the browser's own install bar.
  event.preventDefault();
  setOffer(event as InstallOffer);
}

function onInstalled() {
  setOffer(null);
}

/** Starts listening before React renders: the browser makes the offer early and only once. */
export function listenForInstallOffer(): void {
  window.addEventListener("beforeinstallprompt", onOffer);
  window.addEventListener("appinstalled", onInstalled);
}

/** Opens the system install dialog. An offer works once; after a refusal the browser may make a new one. */
export async function promptInstall(): Promise<void> {
  const current = offer;
  if (!current) return;
  setOffer(null);
  try {
    await current.prompt();
  } catch {
    // The browser withdrew the offer; the button is already gone.
  }
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => subscribers.delete(notify);
}

/** Whether the browser currently offers to install the app. */
export function useInstallOffer(): boolean {
  return useSyncExternalStore(subscribe, () => offer !== null);
}
