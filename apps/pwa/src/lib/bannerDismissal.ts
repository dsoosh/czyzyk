const DISMISS_DAYS = 30;

/** "Nie teraz" on a banner hides it on this device for 30 days; each banner has its own storage key. */
export function isBannerDismissed(key: string, now: Date = new Date()): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    const at = Date.parse(raw);
    return Number.isFinite(at) && now.getTime() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function dismissBanner(key: string, now: Date = new Date()): void {
  try {
    localStorage.setItem(key, now.toISOString());
  } catch {
    // Storage blocked: the banner stays hidden until the next reload.
  }
}
