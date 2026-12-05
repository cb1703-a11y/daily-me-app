import { FAMILY_COLOUR, type CalEvent, type Member } from "./types";

export type EventRepeat = "none" | "daily" | "weekly";

export function eventRepeat(e: CalEvent): EventRepeat {
  if (e.recurrence?.includes("FREQ=DAILY")) return "daily";
  if (e.recurrence?.includes("FREQ=WEEKLY")) return "weekly";
  return "none";
}

export interface Occurrence {
  event: CalEvent;
  start: Date;
  end: Date | null;
  key: string;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** All occurrences that start within [from, to), with repeating events expanded. */
export function occurrences(events: CalEvent[], from: Date, to: Date): Occurrence[] {
  const out: Occurrence[] = [];
  for (const e of events) {
    const first = new Date(e.starts_at);
    const dur = e.ends_at ? new Date(e.ends_at).getTime() - first.getTime() : null;
    const repeat = eventRepeat(e);
    const step = repeat === "daily" ? 1 : repeat === "weekly" ? 7 : 0;
    const push = (start: Date) => {
      if (start >= from && start < to) {
        out.push({ event: e, start, end: dur === null ? null : new Date(start.getTime() + dur), key: `${e.id}:${start.toISOString()}` });
      }
    };
    if (!step) { push(first); continue; }
    // Jump close to `from` (keeps local wall-clock time across daylight-saving changes).
    let i = first < from ? Math.floor((startOfDay(from).getTime() - startOfDay(first).getTime()) / 864e5 / step) : 0;
    for (let cur = addDays(first, i * step); cur < to; cur = addDays(first, ++i * step)) push(cur);
  }
  return out.sort((a, b) => Number(b.event.all_day) - Number(a.event.all_day) || a.start.getTime() - b.start.getTime());
}

/** Colour of an event: the person's colour, or the family colour when it's for everyone. */
export function eventColour(e: CalEvent, members: Member[]): string {
  if (e.member_ids.length === 0) return FAMILY_COLOUR;
  return members.find((m) => m.id === e.member_ids[0])?.colour ?? FAMILY_COLOUR;
}

export function timeLabel(o: Occurrence): string {
  if (o.event.all_day) return "All day";
  const f = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return o.end ? `${f(o.start)} – ${f(o.end)}` : f(o.start);
}
