import { FAMILY_COLOUR, type CalEvent, type Member } from "./types";

export type EventRepeat = "none" | "daily" | "weekly";

export function eventRepeat(e: CalEvent): EventRepeat {
  if (e.recurrence?.includes("FREQ=DAILY")) return "daily";
  if (e.recurrence?.includes("FREQ=WEEKLY")) return "weekly";
  return "none";
}

/*
 * Repeats are stored in `recurrence` as an RRULE line, optionally followed by an EXDATE line listing
 * occurrences that were removed from the series (moved or deleted on their own), e.g.
 *   FREQ=WEEKLY
 *   EXDATE:2026-12-09T12:00:00.000Z,2026-12-16T12:00:00.000Z
 * Timed occurrences are identified by their exact start time, all-day ones by their date (YYYY-MM-DD).
 */
export function exdates(e: Pick<CalEvent, "recurrence">): string[] {
  const line = e.recurrence?.split("\n").find((l) => l.startsWith("EXDATE:"));
  return line ? line.slice(7).split(",").filter(Boolean) : [];
}

export function withExdate(recurrence: string, id: string): string {
  const rule = recurrence.split("\n").filter((l) => !l.startsWith("EXDATE:")).join("\n");
  const list = Array.from(new Set([...exdates({ recurrence }), id]));
  return `${rule}\nEXDATE:${list.join(",")}`;
}

/** Replace the repeat rule but keep the removed occurrences. */
export function withRule(old: string | null, rule: string | null): string | null {
  if (!rule) return null;
  const ex = old ? exdates({ recurrence: old }) : [];
  return ex.length ? `${rule}\nEXDATE:${ex.join(",")}` : rule;
}

export interface Occurrence {
  event: CalEvent;
  start: Date;
  /** Exclusive end. All-day events end at midnight after their last day; timed events without an end have end = start. */
  end: Date;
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

const pad = (n: number) => String(n).padStart(2, "0");
/** "YYYY-MM-DD" of a local date. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Local midnight of a "YYYY-MM-DD" string. */
export const fromDateKey = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/**
 * All-day events are stored as calendar dates (UTC midnight of the first and last day), so they stay
 * on the same days in every time zone. Older all-day events saved as local midnight are still understood.
 */
export function allDayRange(e: Pick<CalEvent, "starts_at" | "ends_at">): { first: Date; last: Date } {
  const s = new Date(e.starts_at);
  const asDate = (d: Date) =>
    d.getUTCHours() === 0 && d.getUTCMinutes() === 0
      ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
      : startOfDay(d);
  const first = asDate(s);
  let last = e.ends_at ? asDate(new Date(e.ends_at)) : first;
  if (last < first) last = first;
  return { first, last };
}

/** Stored value for an all-day date ("YYYY-MM-DD" → UTC midnight). */
export const allDayValue = (key: string) => `${key}T00:00:00.000Z`;

function baseSpan(e: CalEvent): { start: Date; end: Date } {
  if (e.all_day) {
    const { first, last } = allDayRange(e);
    return { start: first, end: addDays(last, 1) };
  }
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : start;
  return { start, end: end < start ? start : end };
}

/** Every occurrence that overlaps [from, to), with repeating events expanded. Multi-day events appear once. */
export function occurrences(events: CalEvent[], from: Date, to: Date): Occurrence[] {
  const out: Occurrence[] = [];
  for (const e of events) {
    const { start, end } = baseSpan(e);
    const dur = end.getTime() - start.getTime();
    const repeat = eventRepeat(e);
    const step = repeat === "daily" ? 1 : repeat === "weekly" ? 7 : 0;
    const skip = new Set(exdates(e));
    const push = (s: Date, i: number) => {
      if (skip.size && skip.has(occurrenceId(e, s))) return;
      // Keep the same wall-clock length for all-day events across daylight-saving changes.
      const en = e.all_day ? addDays(s, Math.round(dur / 864e5)) : new Date(s.getTime() + dur);
      const overlaps = s < to && (en > from || (en.getTime() === s.getTime() && s >= from));
      if (overlaps) out.push({ event: e, start: s, end: en, key: `${e.id}:${i}` });
    };
    if (!step) { push(start, 0); continue; }
    const earliest = new Date(from.getTime() - dur);
    let i = start < earliest ? Math.floor((startOfDay(earliest).getTime() - startOfDay(start).getTime()) / 864e5 / step) : 0;
    for (let cur = addDays(start, i * step); cur < to; cur = addDays(start, ++i * step)) push(cur, i);
  }
  return out.sort((a, b) => Number(b.event.all_day) - Number(a.event.all_day) || a.start.getTime() - b.start.getTime());
}

/** Identifier of one occurrence of a series, as stored in EXDATE. */
export function occurrenceId(e: Pick<CalEvent, "all_day">, start: Date): string {
  return e.all_day ? dateKey(start) : start.toISOString();
}

/** True if the occurrence covers any part of the given local day. */
export function onDay(o: Occurrence, day: Date): boolean {
  const s = startOfDay(day), e = addDays(s, 1);
  return o.start < e && (o.end > s || (o.end.getTime() === o.start.getTime() && o.start >= s));
}

/** Colour of an event: the person's colour, or the family colour when it's for everyone. */
export function eventColour(e: CalEvent, members: Member[]): string {
  if (e.member_ids.length === 0) return FAMILY_COLOUR;
  return members.find((m) => m.id === e.member_ids[0])?.colour ?? FAMILY_COLOUR;
}

export function isMultiDay(o: Occurrence): boolean {
  if (o.event.all_day) return o.end.getTime() - o.start.getTime() > 864e5 * 1.5;
  return !sameDay(o.start, new Date(o.end.getTime() - 1)) && o.end > o.start;
}

export function timeLabel(o: Occurrence, allDay: string, locale?: string): string {
  const day = (d: Date) => d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  const time = (d: Date) => d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  if (o.event.all_day) {
    return isMultiDay(o) ? `${day(o.start)} – ${day(addDays(o.end, -1))}` : allDay;
  }
  if (isMultiDay(o)) return `${day(o.start)} ${time(o.start)} – ${day(o.end)} ${time(o.end)}`;
  return o.end > o.start ? `${time(o.start)} – ${time(o.end)}` : time(o.start);
}
