import type { Chore, ChoreDone, Member } from "./types";

export type Repeat = "none" | "daily" | "weekly";

export function repeatOf(c: Chore): Repeat {
  if (c.recurrence?.includes("FREQ=DAILY")) return "daily";
  if (c.recurrence?.includes("FREQ=WEEKLY")) return "weekly";
  return "none";
}

export const RRULE: Record<Repeat, string | null> = { none: null, daily: "FREQ=DAILY", weekly: "FREQ=WEEKLY" };

/** Start of the chore's current period: today, this week (Monday) or forever for one-offs. */
export function periodStart(r: Repeat, now = new Date()): Date {
  if (r === "none") return new Date(0);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (r === "weekly") d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export interface ChoreStatus {
  chore: Chore;
  repeat: Repeat;
  doneNow: ChoreDone | undefined;   // completion in the current period, if any
  turn: Member | undefined;         // whose turn it is (undefined = anyone)
}

export function choreStatus(chore: Chore, done: ChoreDone[], members: Member[], now = new Date()): ChoreStatus {
  const repeat = repeatOf(chore);
  const start = periodStart(repeat, now).getTime();
  const mine = done.filter((d) => d.chore_id === chore.id);
  const doneNow = mine.find((d) => new Date(d.done_at).getTime() >= start);
  const rotation = chore.rotation.filter((id) => members.some((m) => m.id === id));
  let turn: Member | undefined;
  if (rotation.length > 0) {
    // One turn per completed period before this one; whoever did it last passes it on.
    const before = mine.filter((d) => new Date(d.done_at).getTime() < start).length;
    turn = members.find((m) => m.id === rotation[before % rotation.length]);
  }
  return { chore, repeat, doneNow, turn };
}
