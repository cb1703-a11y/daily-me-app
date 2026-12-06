import { describe, expect, it } from "vitest";
import { occurrences, eventColour, onDay, allDayRange, allDayValue, timeLabel } from "../events";
import { choreStatus, periodStart } from "../chores";
import { FAMILY_COLOUR, type CalEvent, type Chore, type ChoreDone, type Member } from "../types";

const m = (id: string, colour: string): Member => ({ id, family_id: "f", user_id: id, display_name: id, role: "parent", colour, avatar_url: null });
const members = [m("a", "#111111"), m("b", "#222222"), m("c", "#333333")];

const ev = (over: Partial<CalEvent>): CalEvent => ({
  id: "e", family_id: "f", title: "t", starts_at: new Date(2026, 11, 1, 17).toISOString(),
  ends_at: new Date(2026, 11, 1, 18).toISOString(), all_day: false, location: null, notes: null,
  recurrence: null, member_ids: [], created_by: null, created_at: "", ...over,
});

describe("calendar", () => {
  it("expands weekly events into the requested window", () => {
    const o = occurrences([ev({ recurrence: "FREQ=WEEKLY" })], new Date(2026, 11, 7), new Date(2026, 11, 28));
    expect(o.map((x) => x.start.getDate())).toEqual([8, 15, 22]);
    expect(o[0].end!.getHours()).toBe(18);
  });
  it("expands daily events and skips ones before the start", () => {
    const o = occurrences([ev({ recurrence: "FREQ=DAILY", starts_at: new Date(2026, 11, 5, 8).toISOString(), ends_at: null })],
      new Date(2026, 11, 1), new Date(2026, 11, 8));
    expect(o.map((x) => x.start.getDate())).toEqual([5, 6, 7]);
  });
  it("one-off events appear only in their window", () => {
    expect(occurrences([ev({})], new Date(2026, 11, 2), new Date(2026, 11, 9))).toHaveLength(0);
    expect(occurrences([ev({})], new Date(2026, 11, 1), new Date(2026, 11, 2))).toHaveLength(1);
  });
  it("multi-day all-day events cover every day and stay on their dates in any time zone", () => {
    const e = ev({ all_day: true, starts_at: allDayValue("2026-12-20"), ends_at: allDayValue("2026-12-27") });
    const o = occurrences([e], new Date(2026, 11, 22), new Date(2026, 11, 23));
    expect(o).toHaveLength(1);
    expect(onDay(o[0], new Date(2026, 11, 20))).toBe(true);
    expect(onDay(o[0], new Date(2026, 11, 27))).toBe(true);
    expect(onDay(o[0], new Date(2026, 11, 28))).toBe(false);
    expect(allDayRange(e).first.getDate()).toBe(20);
    expect(timeLabel(o[0], "All day", "en-GB")).toContain("27");
  });
  it("understands older all-day events saved as local midnight", () => {
    const e = ev({ all_day: true, starts_at: new Date(2026, 11, 9).toISOString(), ends_at: null });
    expect(allDayRange(e).first.getDate()).toBe(9);
  });
  it("timed events past midnight show on both days", () => {
    const e = ev({ starts_at: new Date(2026, 11, 5, 22).toISOString(), ends_at: new Date(2026, 11, 6, 2).toISOString() });
    const o = occurrences([e], new Date(2026, 11, 6), new Date(2026, 11, 7));
    expect(o).toHaveLength(1);
  });
  it("colours by first person, or family colour when for everyone", () => {
    expect(eventColour(ev({ member_ids: ["b", "a"] }), members)).toBe("#222222");
    expect(eventColour(ev({ member_ids: [] }), members)).toBe(FAMILY_COLOUR);
  });
});

describe("chores", () => {
  const chore: Chore = { id: "c1", family_id: "f", title: "Dishes", recurrence: "FREQ=DAILY", rotation: ["a", "b", "c"], points: 1, active: true, created_at: "" };
  const done = (d: Date, who = "a"): ChoreDone => ({ id: d.toISOString(), chore_id: "c1", family_id: "f", member_id: who, done_at: d.toISOString() });
  const now = new Date(2026, 11, 5, 10); // Saturday

  it("weekly periods start on Monday", () => {
    expect(periodStart("weekly", now).getDate()).toBe(30); // Mon 30 Nov
  });
  it("rotates turns after each completed day", () => {
    expect(choreStatus(chore, [], members, now).turn?.id).toBe("a");
    const s = choreStatus(chore, [done(new Date(2026, 11, 3, 20)), done(new Date(2026, 11, 4, 20))], members, now);
    expect(s.turn?.id).toBe("c");
    expect(s.doneNow).toBeUndefined();
  });
  it("counts today's completion as done", () => {
    const s = choreStatus(chore, [done(new Date(2026, 11, 5, 9), "b")], members, now);
    expect(s.doneNow?.member_id).toBe("b");
  });
  it("skips people who left the family", () => {
    expect(choreStatus({ ...chore, rotation: ["gone", "b"] }, [], members, now).turn?.id).toBe("b");
  });
});

import { exdates, withExdate, withRule, occurrenceId } from "../events";

describe("series exceptions", () => {
  it("skips occurrences listed as removed", () => {
    const base = ev({ recurrence: "FREQ=WEEKLY" });
    const second = new Date(2026, 11, 8, 17);
    const e = { ...base, recurrence: withExdate("FREQ=WEEKLY", occurrenceId(base, second)) };
    expect(exdates(e)).toHaveLength(1);
    const o = occurrences([e], new Date(2026, 11, 1), new Date(2026, 11, 22));
    expect(o.map((x) => x.start.getDate())).toEqual([1, 15]);
  });
  it("keeps removed occurrences when the rule changes, drops them when repeat is turned off", () => {
    const r = withExdate("FREQ=WEEKLY", "2026-12-08");
    expect(withRule(r, "FREQ=DAILY")).toBe("FREQ=DAILY\nEXDATE:2026-12-08");
    expect(withRule(r, null)).toBeNull();
  });
});

import { dueReminders } from "../reminders";
describe("reminders", () => {
  const me = { id: "m1", family_id: "f", user_id: "u", display_name: "Chris", role: "parent" as const, colour: "#000", avatar_url: null };
  const other = { ...me, id: "m2", display_name: "Teen" };
  const ev = (o: Partial<import("../types").CalEvent>) => ({
    id: "e1", family_id: "f", title: "Arzt", starts_at: new Date(2026, 11, 7, 10, 0).toISOString(), ends_at: null, all_day: false,
    location: null, notes: null, recurrence: null, member_ids: [], created_by: null, created_at: "", ...o,
  });
  const base = { memberId: "m1", lang: "de" as const, chores: [], done: [], members: [me, other] };

  it("reminds 30 minutes before a timed event, once", () => {
    const r = dueReminders({ ...base, events: [ev({})], from: new Date(2026, 11, 7, 9, 25), to: new Date(2026, 11, 7, 9, 30) });
    expect(r).toHaveLength(1);
    expect(r[0].body).toContain("10:00");
    expect(dueReminders({ ...base, events: [ev({})], from: new Date(2026, 11, 7, 9, 30), to: new Date(2026, 11, 7, 9, 35) })).toHaveLength(0);
  });

  it("skips events for other people and reminds all-day events at 7:00", () => {
    const w = { from: new Date(2026, 11, 7, 6, 58), to: new Date(2026, 11, 7, 7, 3) };
    expect(dueReminders({ ...base, ...w, events: [ev({ member_ids: ["m2"], starts_at: new Date(2026, 11, 7, 7, 30).toISOString() })] })).toHaveLength(0);
    expect(dueReminders({ ...base, ...w, events: [ev({ all_day: true, starts_at: "2026-12-07T00:00:00.000Z" })] })).toHaveLength(1);
  });

  it("reminds the member whose turn it is about a daily chore at 17:00", () => {
    const chore = { id: "c1", family_id: "f", title: "Spülen", recurrence: "FREQ=DAILY", rotation: ["m2", "m1"], points: 1, active: true, created_at: "" };
    const w = { from: new Date(2026, 11, 7, 16, 58), to: new Date(2026, 11, 7, 17, 3), events: [], chores: [chore] };
    expect(dueReminders({ ...base, ...w, memberId: "m2" })).toHaveLength(1);
    expect(dueReminders({ ...base, ...w, memberId: "m1" })).toHaveLength(0);
  });
});

import { inTimeZone } from "../reminders";
it("switches time zone for reminders", () => {
  const d = new Date("2026-12-07T09:00:00Z");
  expect(inTimeZone("Europe/Berlin", () => d.getHours())).toBe(10);
  expect(inTimeZone("Asia/Saigon", () => d.getHours())).toBe(16);
  expect(d.getHours()).toBe(16);
});
