/** Later than this the family is already using the app, and a reload would interrupt them. */
export const RELOAD_WINDOW_MS = 15_000;

/**
 * After a deployment the service worker still serves the previous version once, while it installs the new one.
 * Reload as soon as the new one takes over, but only right after opening, before anything was touched or typed.
 */
export function reloadIntoNewVersion(reload: () => void = () => window.location.reload()): void {
  const workers = navigator.serviceWorker;
  // No controller: the very first visit, already the newest version.
  if (!workers?.controller) return;
  // Returning from Google: the one-time sign-in code in the address must not be interrupted.
  if (window.location.search || window.location.hash) return;

  let touched = false;
  const touch = () => (touched = true);
  window.addEventListener("pointerdown", touch, { once: true, capture: true });
  window.addEventListener("keydown", touch, { once: true, capture: true });

  const openedAt = Date.now();
  workers.addEventListener(
    "controllerchange",
    () => {
      if (!touched && Date.now() - openedAt < RELOAD_WINDOW_MS) reload();
    },
    { once: true },
  );
}
