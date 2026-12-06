import type { CalEvent, Chore, ChoreDone, Member } from "./types";
import { occurrences, addDays, startOfDay } from "./events";
import { choreStatus } from "./chores";

/*
 * Which reminders are due for one family member in the window (from, to].
 * Works in the process's local time zone: the server sets TZ to the phone's zone before calling.
 *   - Timed events: 30 minutes before they start.
 *   - All-day events: 7:00 on their first day.
 *   - Chores whose turn it is (or anyone's): daily ones at 17:00, weekly ones on Sunday at 17:00, if not done yet.
 */
export const EVENT_LEAD_MIN = 30;
export const ALL_DAY_HOUR = 7;
export const CHORE_HOUR = 17;

export type ReminderLang = "de" | "en";

export interface Reminder { title: string; body: string; url: string; tag: string }

export interface ReminderInput {
  from: Date;
  to: Date;
  memberId: string;
  lang: ReminderLang;
  events: CalEvent[];
  chores: Chore[];
  done: ChoreDone[];
  members: Member[];
}

const TEXT = {
  de: { soon: (t: string) => `In ${EVENT_LEAD_MIN} Minuten, um ${t} Uhr`, today: "Heute", choreToday: "Heute noch zu erledigen", choreWeek: "Diese Woche noch offen" },
  en: { soon: (t: string) => `In ${EVENT_LEAD_MIN} minutes, at ${t}`, today: "Today", choreToday: "Still to do today", choreWeek: "Still open this week" },
};

const inWindow = (t: Date, from: Date, to: Date) => t > from && t <= to;
const atHour = (day: Date, h: number) => { const d = startOfDay(day); d.setHours(h); return d; };

export function dueReminders(i: ReminderInput): Reminder[] {
  const tx = TEXT[i.lang] ?? TEXT.de;
  const out: Reminder[] = [];
  const forMe = (e: CalEvent) => e.member_ids.length === 0 || e.member_ids.includes(i.memberId);
  const locale = i.lang === "de" ? "de-DE" : "en-GB";

  // Look a little around the window so that events starting soon (or all-day ones today) are found.
  const scanFrom = addDays(startOfDay(i.from), -1);
  const scanTo = addDays(i.to, 1);
  for (const o of occurrences(i.events.filter(forMe), scanFrom, scanTo)) {
    if (o.event.all_day) {
      if (inWindow(atHour(o.start, ALL_DAY_HOUR), i.from, i.to))
        out.push({ title: `📅 ${o.event.title}`, body: tx.today, url: "/calendar", tag: `ev:${o.key}` });
    } else {
      const at = new Date(o.start.getTime() - EVENT_LEAD_MIN * 60_000);
      if (inWindow(at, i.from, i.to)) {
        const time = o.start.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
        const body = tx.soon(time) + (o.event.location ? ` · ${o.event.location}` : "");
        out.push({ title: `📅 ${o.event.title}`, body, url: "/calendar", tag: `ev:${o.key}` });
      }
    }
  }

  // Chore reminders fire at CHORE_HOUR on the day(s) covered by the window.
  for (let day = startOfDay(i.from); day <= i.to; day = addDays(day, 1)) {
    const at = atHour(day, CHORE_HOUR);
    if (!inWindow(at, i.from, i.to)) continue;
    for (const c of i.chores) {
      const s = choreStatus(c, i.done, i.members, at);
      if (s.doneNow || s.repeat === "none") continue;
      if (s.repeat === "weekly" && at.getDay() !== 0) continue;
      if (s.turn && s.turn.id !== i.memberId) continue;
      out.push({ title: `🧹 ${c.title}`, body: s.repeat === "daily" ? tx.choreToday : tx.choreWeek, url: "/chores", tag: `ch:${c.id}` });
    }
  }
  return out;
}

/** Run fn with the process time zone set to tz (falls back to Europe/Berlin for unknown zones). */
export function inTimeZone<T>(tz: string, fn: () => T): T {
  let zone = "Europe/Berlin";
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); zone = tz; } catch {}
  const before = process.env.TZ;
  process.env.TZ = zone;
  try { return fn(); } finally {
    if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
  }
}
