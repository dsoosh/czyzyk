import type { EventItem } from "../lib/items";
import { repeatLabel } from "../lib/recurrence";

/** 🔁 before the title of a recurring event (recurring-events); nothing for a one-off event. */
export function RepeatIcon({ event }: { event: Pick<EventItem, "repeat_weekdays" | "repeat_until"> }) {
  const label = repeatLabel(event);
  if (!label) return null;
  return (
    <span role="img" aria-label="wydarzenie cykliczne" title={label} className="mr-1">
      🔁
    </span>
  );
}
