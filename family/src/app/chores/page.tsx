"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "@/lib/family";
import { useLiveRows, useNow, uuid } from "@/lib/live";
import { supabase } from "@/lib/supabase";
import { choreStatus, repeatOf, RRULE, type Repeat } from "@/lib/chores";
import type { Chore, ChoreDone } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { useT, type Key } from "@/lib/i18n";

const REPEAT_LABEL: Record<Repeat, Key> = { daily: "everyDay", weekly: "everyWeek", none: "once" };

export default function ChoresPage() {
  const { family, me, members } = useFamily();
  const chores = useLiveRows<Chore>("chores", family?.id);
  const done = useLiveRows<ChoreDone>("chore_done", family?.id, "done_at");
  const [editing, setEditing] = useState<Chore | "new" | null>(null);
  const isParent = me?.role === "parent";
  const now = useNow();
  const { t } = useT();

  const statuses = chores.rows
    .filter((c) => c.active)
    .map((c) => choreStatus(c, done.rows, members, now))
    .filter((s) => !(s.repeat === "none" && s.doneNow && now.getTime() - new Date(s.doneNow.done_at).getTime() > 7 * 864e5));
  const todo = statuses.filter((s) => !s.doneNow);
  const finished = statuses.filter((s) => s.doneNow);
  const error = chores.error ?? done.error;

  async function tick(chore: Chore) {
    if (!me || !family) return;
    const row: ChoreDone = { id: uuid(), chore_id: chore.id, family_id: family.id, member_id: me.id, done_at: new Date().toISOString() };
    done.patch(row);
    const { error } = await supabase().from("chore_done").insert(row);
    if (error) { done.remove(row.id); done.setError(error.message); }
  }

  async function untick(row: ChoreDone) {
    done.remove(row.id);
    const { error } = await supabase().from("chore_done").delete().eq("id", row.id);
    if (error) { done.patch(row); done.setError(error.message); }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold">{t("chores")}</h1>
        {isParent && <button className="btn-primary" onClick={() => setEditing("new")}>{t("addChore")}</button>}
      </div>

      {chores.loading ? <p className="text-muted">{t("loading")}</p> : statuses.length === 0 ? (
        <div className="card py-8 text-center text-muted">
          {isParent ? t("noChoresParent") : t("noChores")}
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {todo.map((s) => (
              <li key={s.chore.id} className="card flex items-center gap-3 py-3">
                <button aria-label={t("markDone", { title: s.chore.title })} onClick={() => tick(s.chore)}
                  className="h-9 w-9 shrink-0 rounded-full border-2 border-line" />
                <button className="flex flex-1 flex-col text-left" onClick={() => isParent && setEditing(s.chore)} disabled={!isParent}>
                  <span className="text-lg font-semibold">{s.chore.title}</span>
                  <span className="text-sm text-muted">{t(REPEAT_LABEL[s.repeat])} · {s.turn ? (s.turn.id === me?.id ? t("yourTurn") : t("theirTurn", { name: s.turn.display_name })) : t("anyone")}</span>
                </button>
                <Avatar member={s.turn} />
              </li>
            ))}
            {todo.length === 0 && <li className="card py-6 text-center text-muted">{t("allChoresNow")}</li>}
          </ul>

          {finished.length > 0 && (
            <div className="flex flex-col gap-2">
              <h2 className="px-1 font-bold text-muted">{t("done")}</h2>
              <ul className="flex flex-col gap-2 opacity-75">
                {finished.map((s) => {
                  const by = members.find((m) => m.id === s.doneNow!.member_id);
                  const canUndo = isParent || s.doneNow!.member_id === me?.id;
                  return (
                    <li key={s.chore.id} className="card flex items-center gap-3 py-3">
                      <button aria-label={t("undo", { title: s.chore.title })} disabled={!canUndo} onClick={() => untick(s.doneNow!)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-white">✓</button>
                      <span className="flex-1">
                        <span className="font-semibold line-through">{s.chore.title}</span>
                        <span className="block text-sm text-muted">{t("doneBy", { name: by?.display_name ?? t("someone") })}</span>
                      </span>
                      <Avatar member={by} size={28} />
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
      {!isParent && <p className="text-center text-sm text-muted">{t("parentsManage")}</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}

      {editing && family && (
        <ChoreSheet familyId={family.id} chore={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(c) => chores.patch(c)} onDeleted={(id) => chores.remove(id)} />
      )}
    </section>
  );
}

function ChoreSheet({ familyId, chore, onClose, onSaved, onDeleted }: {
  familyId: string; chore: Chore | null; onClose: () => void; onSaved: (c: Chore) => void; onDeleted: (id: string) => void;
}) {
  const { members } = useFamily();
  const [title, setTitle] = useState(chore?.title ?? "");
  const [repeat, setRepeat] = useState<Repeat>(chore ? repeatOf(chore) : "weekly");
  const [rotation, setRotation] = useState<string[]>(chore?.rotation ?? []);
  const [error, setError] = useState<string | null>(null);
  const { t } = useT();

  function toggleMember(id: string) {
    setRotation((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const row: Chore = {
      id: chore?.id ?? uuid(), family_id: familyId, title: title.trim(), recurrence: RRULE[repeat],
      rotation, points: chore?.points ?? 1, active: true, created_at: chore?.created_at ?? new Date().toISOString(),
    };
    const { error } = await supabase().from("chores").upsert(row);
    if (error) return setError(error.message);
    onSaved(row); onClose();
  }

  async function del() {
    if (!chore || !window.confirm(t("confirmDelete", { name: chore.title }))) return;
    const { error } = await supabase().from("chores").delete().eq("id", chore.id);
    if (error) return setError(error.message);
    onDeleted(chore.id); onClose();
  }

  return (
    <Sheet title={chore ? t("editChore") : t("newChore")} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">{t("whatToDo")}</span>
          <input autoFocus className="input" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("whatToDoPh")} />
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("howOften")}</span>
          <div className="grid grid-cols-3 gap-2">
            {(["daily", "weekly", "none"] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRepeat(r)} aria-pressed={repeat === r}
                className={`min-h-11 rounded-2xl border font-semibold ${repeat === r ? "border-primary bg-primary text-on-primary" : "border-line bg-surface"}`}>
                {t(REPEAT_LABEL[r])}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("whoTurns")} <span className="font-normal text-muted">{t("whoTurnsHint")}</span></span>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => {
              const pos = rotation.indexOf(m.id);
              return (
                <button key={m.id} type="button" onClick={() => toggleMember(m.id)} aria-pressed={pos >= 0}
                  className={`flex min-h-11 items-center gap-2 rounded-full border px-3 font-semibold ${pos >= 0 ? "border-text" : "border-line opacity-60"}`}>
                  <Avatar member={m} size={26} />{m.display_name}{pos >= 0 && <span className="text-sm text-muted">#{pos + 1}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <button className="btn-primary">{chore ? t("save") : t("saveChore")}</button>
        {chore && <button type="button" className="btn-ghost text-danger" onClick={del}>{t("deleteChore")}</button>}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </form>
    </Sheet>
  );
}
