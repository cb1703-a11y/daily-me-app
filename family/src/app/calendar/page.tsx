"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "@/lib/family";
import { useLiveRows, useNow, uuid } from "@/lib/live";
import { supabase } from "@/lib/supabase";
import { addDays, eventColour, eventRepeat, occurrences, sameDay, startOfDay, type EventRepeat } from "@/lib/events";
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
  const [editing, setEditing] = useState<{ event: CalEvent | null; day: Date } | null>(null);

  const day = selected ?? startOfDay(now);
  const week = mondayOf(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));

  const visible = events.rows.filter((e) =>
    filter === null ? true : filter === "family" ? e.member_ids.length === 0 : e.member_ids.includes(filter) || e.member_ids.length === 0,
  );
  const weekOcc = occurrences(visible, week, addDays(week, 7));
  const dayOcc = weekOcc.filter((o) => sameDay(o.start, day));
  const upcoming = occurrences(visible, addDays(day, 1), addDays(day, 15)).slice(0, 12);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold">Calendar</h1>
        <button className="btn-primary" onClick={() => setEditing({ event: null, day })}>+ Event</button>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4" aria-label="Show events for">
        <Chip active={filter === null} onClick={() => setFilter(null)}>Everyone</Chip>
        <Chip active={filter === "family"} onClick={() => setFilter("family")} colour={FAMILY_COLOUR}>Family</Chip>
        {members.map((m) => (
          <Chip key={m.id} active={filter === m.id} onClick={() => setFilter(m.id)} colour={m.colour}>{m.display_name}</Chip>
        ))}
      </div>

      <div className="card p-3">
        <div className="mb-2 flex items-center justify-between">
          <button className="btn-ghost" aria-label="Previous week" onClick={() => setSelected(addDays(day, -7))}>‹</button>
          <button className="font-bold" onClick={() => setSelected(null)}>
            {day.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </button>
          <button className="btn-ghost" aria-label="Next week" onClick={() => setSelected(addDays(day, 7))}>›</button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const isSel = sameDay(d, day);
            const isToday = sameDay(d, now);
            const occ = weekOcc.filter((o) => sameDay(o.start, d));
            return (
              <button key={d.toISOString()} onClick={() => setSelected(d)} aria-pressed={isSel}
                className={`flex min-h-16 flex-col items-center gap-1 rounded-2xl py-1.5 ${isSel ? "bg-primary text-on-primary" : ""}`}>
                <span className="text-xs font-semibold opacity-75">{d.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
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
        {sameDay(day, now) ? "Today" : day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
      </h2>
      {events.loading ? <p className="text-muted">Loading…</p> : dayOcc.length === 0 ? (
        <button className="card py-6 text-center text-muted" onClick={() => setEditing({ event: null, day })}>Nothing planned. Tap to add something.</button>
      ) : (
        <ul className="flex flex-col gap-2">
          {dayOcc.map((o) => <li key={o.key}><EventItem o={o} members={members} onClick={() => setEditing({ event: o.event, day })} /></li>)}
        </ul>
      )}

      {upcoming.length > 0 && (
        <>
          <h2 className="px-1 text-lg font-bold">Coming up</h2>
          <ul className="flex flex-col gap-2">
            {upcoming.map((o, i) => (
              <li key={o.key}>
                {(i === 0 || !sameDay(upcoming[i - 1].start, o.start)) && (
                  <p className="mb-1 mt-2 px-1 text-sm font-semibold text-muted">
                    {o.start.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}
                  </p>
                )}
                <EventItem o={o} members={members} onClick={() => setEditing({ event: o.event, day: startOfDay(o.start) })} />
              </li>
            ))}
          </ul>
        </>
      )}
      {events.error && <p role="alert" className="text-danger">{events.error}</p>}

      {editing && family && (
        <EventSheet familyId={family.id} event={editing.event} day={editing.day} onClose={() => setEditing(null)}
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
const dateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const timeValue = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toDate = (date: string, time: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h || 0, min || 0);
};

function EventSheet({ familyId, event, day, onClose, onSaved, onDeleted }: {
  familyId: string; event: CalEvent | null; day: Date; onClose: () => void;
  onSaved: (e: CalEvent) => void; onDeleted: (id: string) => void;
}) {
  const { me, members } = useFamily();
  const start = event ? new Date(event.starts_at) : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 17, 0);
  const end = event?.ends_at ? new Date(event.ends_at) : new Date(start.getTime() + 3600_000);
  const [title, setTitle] = useState(event?.title ?? "");
  const [date, setDate] = useState(dateValue(start));
  const [from, setFrom] = useState(timeValue(start));
  const [to, setTo] = useState(timeValue(end));
  const [allDay, setAllDay] = useState(event?.all_day ?? false);
  const [who, setWho] = useState<string[]>(event?.member_ids ?? []);
  const [repeat, setRepeat] = useState<EventRepeat>(event ? eventRepeat(event) : "none");
  const [location, setLocation] = useState(event?.location ?? "");
  const [notes, setNotes] = useState(event?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    const s = allDay ? toDate(date, "00:00") : toDate(date, from);
    let en: Date | null = allDay ? null : toDate(date, to);
    if (en && en < s) en = addDays(en, 1); // e.g. 22:00 – 01:00
    const row: CalEvent = {
      id: event?.id ?? uuid(), family_id: familyId, title: title.trim(),
      starts_at: s.toISOString(), ends_at: en?.toISOString() ?? null, all_day: allDay,
      location: location.trim() || null, notes: notes.trim() || null,
      recurrence: repeat === "daily" ? "FREQ=DAILY" : repeat === "weekly" ? "FREQ=WEEKLY" : null,
      member_ids: who, created_by: event?.created_by ?? me?.id ?? null, created_at: event?.created_at ?? new Date().toISOString(),
    };
    const { error } = await supabase().from("events").upsert(row);
    if (error) return setError(error.message);
    onSaved(row); onClose();
  }

  async function del() {
    if (!event) return;
    const msg = eventRepeat(event) === "none" ? `Delete "${event.title}"?` : `Delete "${event.title}" and all its repeats?`;
    if (!window.confirm(msg)) return;
    const { error } = await supabase().from("events").delete().eq("id", event.id);
    if (error) return setError(error.message);
    onDeleted(event.id); onClose();
  }

  const toggle = (id: string) => setWho((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));

  return (
    <Sheet title={event ? "Edit event" : "New event"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <input autoFocus className="input text-lg" required maxLength={200} placeholder="What's happening?" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Who</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setWho([])} aria-pressed={who.length === 0}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-3 font-semibold ${who.length === 0 ? "border-text" : "border-line opacity-60"}`}>
              <span className="h-6 w-6 rounded-full" style={{ background: FAMILY_COLOUR }} />Whole family
            </button>
            {members.map((m) => (
              <button key={m.id} type="button" onClick={() => toggle(m.id)} aria-pressed={who.includes(m.id)}
                className={`flex min-h-11 items-center gap-2 rounded-full border px-3 font-semibold ${who.includes(m.id) ? "border-text" : "border-line opacity-60"}`}>
                <Avatar member={m} size={24} />{m.display_name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Date</span>
            <input type="date" className="input" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="flex min-h-12 items-center gap-2 font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />All day
          </label>
        </div>
        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="text-sm font-semibold">From</span>
              <input type="time" className="input" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className="text-sm font-semibold">To</span>
              <input type="time" className="input" required value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Repeat</span>
          <div className="grid grid-cols-3 gap-2">
            {(["none", "daily", "weekly"] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRepeat(r)} aria-pressed={repeat === r}
                className={`min-h-11 rounded-2xl border font-semibold ${repeat === r ? "border-primary bg-primary text-on-primary" : "border-line bg-surface"}`}>
                {r === "none" ? "Never" : r === "daily" ? "Every day" : "Every week"}
              </button>
            ))}
          </div>
        </div>

        <input className="input" maxLength={200} placeholder="Where? (optional)" value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Location" />
        <textarea className="input min-h-20 py-3" maxLength={1000} placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Notes" />

        <button className="btn-primary">{event ? "Save" : "Add event"}</button>
        {event && <button type="button" className="btn-ghost text-danger" onClick={del}>Delete event</button>}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </form>
    </Sheet>
  );
}
