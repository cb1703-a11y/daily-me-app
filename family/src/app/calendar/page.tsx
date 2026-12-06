"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "@/lib/family";
import { useLiveRows, useNow, uuid } from "@/lib/live";
import { supabase } from "@/lib/supabase";
import { addDays, allDayRange, allDayValue, dateKey, eventColour, eventRepeat, exdates, fromDateKey, occurrenceId, occurrences, onDay, sameDay, startOfDay, withExdate, withRule, type EventRepeat, type Occurrence } from "@/lib/events";
import { useT } from "@/lib/i18n";
import { FAMILY_COLOUR, type CalEvent } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { EventItem } from "@/components/EventItem";
import { Sheet } from "@/components/Sheet";

function mondayOf(d: Date) {
  return addDays(startOfDay(d), -((d.getDay() + 6) % 7));
}

export default function CalendarPage() {
  const { family, members } = useFamily();
  const events = useLiveRows<CalEvent>("events", family?.id, "starts_at");
  const now = useNow();
  const [selected, setSelected] = useState<Date | null>(null);
  const [filter, setFilter] = useState<string | null>(null); // member id, "family", or null = everyone
  const [editing, setEditing] = useState<{ event: CalEvent | null; day: Date; occ?: Occurrence } | null>(null);
  const { t, locale } = useT();

  const day = selected ?? startOfDay(now);
  const week = mondayOf(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));

  const visible = events.rows.filter((e) =>
    filter === null ? true : filter === "family" ? e.member_ids.length === 0 : e.member_ids.includes(filter) || e.member_ids.length === 0,
  );
  const weekOcc = occurrences(visible, week, addDays(week, 7));
  const dayOcc = weekOcc.filter((o) => onDay(o, day));
  const upcoming = occurrences(visible, addDays(day, 1), addDays(day, 15)).filter((o) => o.start >= addDays(day, 1)).slice(0, 12);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold">{t("calendar")}</h1>
        <button className="btn-primary" onClick={() => setEditing({ event: null, day })}>{t("addEvent")}</button>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4" aria-label={t("everyone")}>
        <Chip active={filter === null} onClick={() => setFilter(null)}>{t("everyone")}</Chip>
        <Chip active={filter === "family"} onClick={() => setFilter("family")} colour={FAMILY_COLOUR}>{t("familyTag")}</Chip>
        {members.map((m) => (
          <Chip key={m.id} active={filter === m.id} onClick={() => setFilter(m.id)} colour={m.colour}>{m.display_name}</Chip>
        ))}
      </div>

      <div className="card p-3">
        <div className="mb-2 flex items-center justify-between">
          <button className="btn-ghost" aria-label={t("prevWeek")} onClick={() => setSelected(addDays(day, -7))}>‹</button>
          <button className="font-bold" onClick={() => setSelected(null)}>
            {day.toLocaleDateString(locale, { month: "long", year: "numeric" })}
          </button>
          <button className="btn-ghost" aria-label={t("nextWeek")} onClick={() => setSelected(addDays(day, 7))}>›</button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const isSel = sameDay(d, day);
            const isToday = sameDay(d, now);
            const occ = weekOcc.filter((o) => onDay(o, d));
            return (
              <button key={d.toISOString()} onClick={() => setSelected(d)} aria-pressed={isSel}
                className={`flex min-h-16 flex-col items-center gap-1 rounded-2xl py-1.5 ${isSel ? "bg-primary text-on-primary" : ""}`}>
                <span className="text-xs font-semibold opacity-75">{d.toLocaleDateString(locale, { weekday: "narrow" })}</span>
                <span className={`text-lg font-bold ${isToday && !isSel ? "text-primary" : ""}`}>{d.getDate()}</span>
                <span className="flex h-2 gap-0.5">
                  {occ.slice(0, 3).map((o) => (
                    <span key={o.key} className="h-1.5 w-1.5 rounded-full" style={{ background: isSel ? "currentColor" : eventColour(o.event, members) }} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <h2 className="px-1 text-lg font-bold">
        {sameDay(day, now) ? t("today") : day.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
      </h2>
      {events.loading ? <p className="text-muted">{t("loading")}</p> : dayOcc.length === 0 ? (
        <button className="card py-6 text-center text-muted" onClick={() => setEditing({ event: null, day })}>{t("nothingPlanned")}</button>
      ) : (
        <ul className="flex flex-col gap-2">
          {dayOcc.map((o) => <li key={o.key}><EventItem o={o} members={members} onClick={() => setEditing({ event: o.event, day, occ: o })} /></li>)}
        </ul>
      )}

      {upcoming.length > 0 && (
        <>
          <h2 className="px-1 text-lg font-bold">{t("comingUp")}</h2>
          <ul className="flex flex-col gap-2">
            {upcoming.map((o, i) => (
              <li key={o.key}>
                {(i === 0 || !sameDay(upcoming[i - 1].start, o.start)) && (
                  <p className="mb-1 mt-2 px-1 text-sm font-semibold text-muted">
                    {o.start.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" })}
                  </p>
                )}
                <EventItem o={o} members={members} onClick={() => setEditing({ event: o.event, day: startOfDay(o.start), occ: o })} />
              </li>
            ))}
          </ul>
        </>
      )}
      {events.error && <p role="alert" className="text-danger">{events.error}</p>}

      {editing && family && (
        <EventSheet familyId={family.id} event={editing.event} day={editing.day} occ={editing.occ} onClose={() => setEditing(null)}
          onSaved={events.patch} onDeleted={events.remove} />
      )}
    </section>
  );
}

function Chip({ active, onClick, colour, children }: { active: boolean; onClick: () => void; colour?: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${active ? "border-text bg-text text-bg" : "border-line bg-surface"}`}>
      {colour && <span className="h-2.5 w-2.5 rounded-full" style={{ background: colour }} />}
      {children}
    </button>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const timeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toDate = (date: string, time: string) => {
  const [h, min] = time.split(":").map(Number);
  const d = fromDateKey(date);
  d.setHours(h || 0, min || 0);
  return d;
};

function EventSheet({ familyId, event, day, occ, onClose, onSaved, onDeleted }: {
  familyId: string; event: CalEvent | null; day: Date; occ?: Occurrence; onClose: () => void;
  onSaved: (e: CalEvent) => void; onDeleted: (id: string) => void;
}) {
  const { me, members } = useFamily();
  const { t } = useT();
  const isSeries = Boolean(event && occ && eventRepeat(event) !== "none");
  const [scope, setScope] = useState<"one" | "all">("one");
  const initial = (() => {
    if (event && occ) {
      // Start from the occurrence that was tapped (for a series that's not the first one).
      if (event.all_day) return { startDate: dateKey(occ.start), endDate: dateKey(addDays(occ.end, -1)), from: "17:00", to: "18:00" };
      const en = occ.end > occ.start ? occ.end : new Date(occ.start.getTime() + 3600_000);
      return { startDate: dateKey(occ.start), endDate: dateKey(en), from: timeValue(occ.start), to: timeValue(en) };
    }
    if (event?.all_day) {
      const { first, last } = allDayRange(event);
      return { startDate: dateKey(first), endDate: dateKey(last), from: "17:00", to: "18:00" };
    }
    const s = event ? new Date(event.starts_at) : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 17, 0);
    const e = event?.ends_at ? new Date(event.ends_at) : new Date(s.getTime() + 3600_000);
    return { startDate: dateKey(s), endDate: dateKey(e), from: timeValue(s), to: timeValue(e) };
  })();
  const [title, setTitle] = useState(event?.title ?? "");
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [allDay, setAllDay] = useState(event?.all_day ?? false);
  const [who, setWho] = useState<string[]>(event?.member_ids ?? []);
  const [repeat, setRepeat] = useState<EventRepeat>(event ? eventRepeat(event) : "none");
  const [location, setLocation] = useState(event?.location ?? "");
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  function changeStart(v: string) {
    // Keep the length when the start moves; never let the end fall before the start.
    if (v && startDate && endDate) {
      const len = fromDateKey(endDate).getTime() - fromDateKey(startDate).getTime();
      setEndDate(dateKey(new Date(fromDateKey(v).getTime() + Math.max(0, len))));
    }
    setStartDate(v);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const end = endDate < startDate ? startDate : endDate;
    let starts: string, ends: string | null;
    if (allDay) {
      starts = allDayValue(startDate);
      ends = allDayValue(end);
    } else {
      const s = toDate(startDate, from);
      let en = toDate(end, to);
      if (en < s) en = addDays(en, 1); // e.g. 22:00 – 01:00 on the same date
      starts = s.toISOString();
      ends = en.toISOString();
    }
    const rule = repeat === "daily" ? "FREQ=DAILY" : repeat === "weekly" ? "FREQ=WEEKLY" : null;
    const fields = {
      family_id: familyId, title: title.trim(), all_day: allDay,
      location: location.trim() || null, notes: notes.trim() || null, member_ids: who,
    };
    const db = supabase().from("events");

    if (event && occ && isSeries && scope === "one") {
      // Take this one occurrence out of the series and save it as its own event.
      const parent: CalEvent = { ...event, recurrence: withExdate(event.recurrence!, occurrenceId(event, occ.start)) };
      const single: CalEvent = {
        ...fields, id: uuid(), starts_at: starts, ends_at: ends, recurrence: null,
        created_by: me?.id ?? null, created_at: new Date().toISOString(),
      };
      const { error } = await db.upsert([parent, single]);
      if (error) return setError(error.message);
      onSaved(parent); onSaved(single); onClose();
      return;
    }

    let recurrence = withRule(event?.recurrence ?? null, rule);
    if (event && occ && isSeries && allDay === event.all_day) {
      // Whole series: apply the same shift (e.g. one hour later) to every occurrence.
      if (allDay) {
        const shift = Math.round((fromDateKey(startDate).getTime() - startOfDay(occ.start).getTime()) / 864e5);
        const len = Math.round((fromDateKey(end).getTime() - fromDateKey(startDate).getTime()) / 864e5);
        const first = addDays(allDayRange(event).first, shift);
        starts = allDayValue(dateKey(first));
        ends = allDayValue(dateKey(addDays(first, len)));
        const ex = exdates(event).map((k) => dateKey(addDays(fromDateKey(k), shift)));
        recurrence = withRule(ex.length ? `x\nEXDATE:${ex.join(",")}` : null, rule);
      } else {
        const delta = new Date(starts).getTime() - occ.start.getTime();
        const dur = new Date(ends!).getTime() - new Date(starts).getTime();
        const s = new Date(new Date(event.starts_at).getTime() + delta);
        starts = s.toISOString();
        ends = new Date(s.getTime() + dur).toISOString();
        const ex = exdates(event).map((k) => new Date(new Date(k).getTime() + delta).toISOString());
        recurrence = withRule(ex.length ? `x\nEXDATE:${ex.join(",")}` : null, rule);
      }
    }
    const row: CalEvent = {
      ...fields, id: event?.id ?? uuid(), starts_at: starts, ends_at: ends, recurrence,
      created_by: event?.created_by ?? me?.id ?? null, created_at: event?.created_at ?? new Date().toISOString(),
    };
    const { error } = await db.upsert(row);
    if (error) return setError(error.message);
    onSaved(row); onClose();
  }

  async function del() {
    if (!event) return;
    if (event && occ && isSeries && scope === "one") {
      if (!window.confirm(t("confirmDeleteOne", { name: event.title }))) return;
      const parent: CalEvent = { ...event, recurrence: withExdate(event.recurrence!, occurrenceId(event, occ.start)) };
      const { error } = await supabase().from("events").update({ recurrence: parent.recurrence }).eq("id", event.id);
      if (error) return setError(error.message);
      onSaved(parent); onClose();
      return;
    }
    const msg = eventRepeat(event) === "none" ? t("confirmDelete", { name: event.title }) : t("confirmDeleteRepeats", { name: event.title });
    if (!window.confirm(msg)) return;
    const { error } = await supabase().from("events").delete().eq("id", event.id);
    if (error) return setError(error.message);
    onDeleted(event.id); onClose();
  }

  const toggle = (id: string) => setWho((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
  const repeatLabel = { none: t("never"), daily: t("everyDay"), weekly: t("everyWeek") };

  return (
    <Sheet title={event ? t("editEvent") : t("newEvent")} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        {isSeries && (
          <div className="grid grid-cols-2 rounded-full bg-surface p-1" role="radiogroup" aria-label={t("repeat")}>
            {(["one", "all"] as const).map((sc) => (
              <button key={sc} type="button" role="radio" aria-checked={scope === sc} onClick={() => setScope(sc)}
                className={`min-h-10 rounded-full text-sm font-semibold ${scope === sc ? "bg-primary text-on-primary" : "text-muted"}`}>
                {sc === "one" ? t("onlyThis") : t("allInSeries")}
              </button>
            ))}
          </div>
        )}
        <input autoFocus className="input text-lg" required maxLength={200} placeholder={t("whatsHappening")} value={title} onChange={(e) => setTitle(e.target.value)} aria-label={t("whatsHappening")} />

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("who")}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setWho([])} aria-pressed={who.length === 0}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-3 font-semibold ${who.length === 0 ? "border-text" : "border-line opacity-60"}`}>
              <span className="h-6 w-6 rounded-full" style={{ background: FAMILY_COLOUR }} />{t("wholeFamily")}
            </button>
            {members.map((m) => (
              <button key={m.id} type="button" onClick={() => toggle(m.id)} aria-pressed={who.includes(m.id)}
                className={`flex min-h-11 items-center gap-2 rounded-full border px-3 font-semibold ${who.includes(m.id) ? "border-text" : "border-line opacity-60"}`}>
                <Avatar member={m} size={24} />{m.display_name}
              </button>
            ))}
          </div>
        </div>

        <label className="flex min-h-11 items-center gap-2 font-semibold">
          <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />{t("allDay")}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1"><span className="text-sm font-semibold">{t("fromTime")}</span>
            <input type="date" className="input" required value={startDate} onChange={(e) => changeStart(e.target.value)} /></label>
          <label className="flex flex-col gap-1"><span className="text-sm font-semibold">{t("toTime")}</span>
            <input type="date" className="input" required min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
          {!allDay && (
            <>
              <input type="time" className="input" required value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("fromTime")} />
              <input type="time" className="input" required value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("toTime")} />
            </>
          )}
        </div>

        {!(isSeries && scope === "one") && <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("repeat")}</span>
          <div className="grid grid-cols-3 gap-2">
            {(["none", "daily", "weekly"] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRepeat(r)} aria-pressed={repeat === r}
                className={`min-h-11 rounded-2xl border font-semibold ${repeat === r ? "border-primary bg-primary text-on-primary" : "border-line bg-surface"}`}>
                {repeatLabel[r]}
              </button>
            ))}
          </div>
        </div>}

        <input className="input" maxLength={200} placeholder={t("where")} value={location} onChange={(e) => setLocation(e.target.value)} aria-label={t("where")} />
        <textarea className="input min-h-20 py-3" maxLength={1000} placeholder={t("notes")} value={notes} onChange={(e) => setNotes(e.target.value)} aria-label={t("notes")} />

        <button className="btn-primary">{event ? t("save") : t("saveEvent")}</button>
        {event && <button type="button" className="btn-ghost text-danger" onClick={del}>{isSeries && scope === "one" ? t("deleteThisOne") : t("deleteEvent")}</button>}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </form>
    </Sheet>
  );
}
