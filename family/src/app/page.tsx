"use client";

import Link from "next/link";
import { useFamily } from "@/lib/family";
import { useLiveRows, useNow } from "@/lib/live";
import { addDays, occurrences, startOfDay } from "@/lib/events";
import { choreStatus } from "@/lib/chores";
import type { CalEvent, Chore, ChoreDone, List, ListItem } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { EventItem } from "@/components/EventItem";
import { listName, useT, type Key } from "@/lib/i18n";

function greeting(d: Date): Key {
  const h = d.getHours();
  return h < 12 ? "goodMorning" : h < 18 ? "goodAfternoon" : "goodEvening";
}

export default function TodayPage() {
  const { me, family, members } = useFamily();
  const now = useNow();
  const { t, locale } = useT();
  const events = useLiveRows<CalEvent>("events", family?.id, "starts_at");
  const chores = useLiveRows<Chore>("chores", family?.id);
  const done = useLiveRows<ChoreDone>("chore_done", family?.id, "done_at");
  const lists = useLiveRows<List>("lists", family?.id, "position");
  const items = useLiveRows<ListItem>("list_items", family?.id, "position");

  const today = startOfDay(now);
  const todays = occurrences(events.rows, today, addDays(today, 1))
    .filter((o) => o.event.all_day || o.end >= now || o.start >= now);
  const tomorrow = occurrences(events.rows, addDays(today, 1), addDays(today, 2)).filter((o) => o.start >= addDays(today, 1));
  const due = chores.rows.filter((c) => c.active)
    .map((c) => choreStatus(c, done.rows, members, now))
    .filter((s) => !s.doneNow);
  const myDue = due.filter((s) => !s.turn || s.turn.id === me?.id);
  const myTodos = items.rows.filter((i) => !i.done && i.assigned_to === me?.id);
  const shopping = lists.rows.find((l) => l.kind === "shopping");
  const toBuy = items.rows.filter((i) => i.list_id === shopping?.id && !i.done);

  return (
    <section className="flex flex-col gap-5">
      <header>
        <p className="text-sm font-semibold text-muted">
          {now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <h1 className="text-3xl font-extrabold">{t(greeting(now))}, {me?.display_name}</h1>
        <div className="mt-2 flex items-center gap-2">
          <span className="flex -space-x-2">{members.map((m) => <Avatar key={m.id} member={m} size={30} />)}</span>
          <span className="text-muted">{family?.name}</span>
        </div>
      </header>

      <Card href="/calendar" title={`📅 ${t("today")}`} empty={todays.length === 0 ? t("nothingElseToday") : null}>
        <ul className="flex flex-col gap-2">
          {todays.map((o) => <li key={o.key}><EventItem o={o} members={members} /></li>)}
        </ul>
        {tomorrow.length > 0 && (
          <p className="mt-3 text-sm text-muted">{t("tomorrow")}: {tomorrow.map((o) => o.event.title).join(", ")}</p>
        )}
      </Card>

      {myTodos.length > 0 && (
        <Card href="/lists" title={`📋 ${t("myTodos")} (${myTodos.length})`} empty={null}>
          <ul className="flex flex-col gap-2">
            {myTodos.slice(0, 6).map((i) => {
              const from = members.find((m) => m.id === i.added_by);
              const list = lists.rows.find((l) => l.id === i.list_id);
              return (
                <li key={i.id} className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: me?.colour }} />
                  <span className="flex-1 font-semibold">{i.text}</span>
                  <span className="text-sm text-muted">{from && from.id !== me?.id ? t("from", { name: from.display_name }) : list ? listName(list.name, list.kind, t) : ""}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card href="/chores" title={`🧹 ${t("choresToDo")}`} empty={due.length === 0 ? t("allChoresDone") : null}>
        <ul className="flex flex-col gap-2">
          {due.slice(0, 5).map((s) => (
            <li key={s.chore.id} className="flex items-center gap-3">
              <Avatar member={s.turn} size={26} />
              <span className="flex-1 font-semibold">{s.chore.title}</span>
              <span className="text-sm text-muted">{s.turn ? (s.turn.id === me?.id ? t("me") : s.turn.display_name) : t("anyone")}</span>
            </li>
          ))}
        </ul>
        {myDue.length > 0 && <p className="mt-3 text-sm font-semibold text-primary">{t("forYou", { n: myDue.length })}</p>}
      </Card>

      <Card href="/lists" title={`🛒 ${t("shopping")}${toBuy.length ? ` (${toBuy.length})` : ""}`} empty={toBuy.length === 0 ? t("shoppingEmpty") : null}>
        <p className="text-lg">{toBuy.slice(0, 8).map((i) => i.text).join(" · ")}{toBuy.length > 8 && " …"}</p>
      </Card>
    </section>
  );
}

function Card({ href, title, empty, children }: { href: string; title: string; empty: string | null; children: React.ReactNode }) {
  return (
    <Link href={href} className="card block">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">{title}</h2>
        <span className="text-muted" aria-hidden>›</span>
      </div>
      {empty ? <p className="text-muted">{empty}</p> : children}
    </Link>
  );
}
