import { describe, expect, it } from "vitest";
import { occurrences, eventColour } from "../events";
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
