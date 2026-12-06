"use client";

import { useState, type FormEvent } from "react";
import { useFamily } from "@/lib/family";
import { useLiveRows, uuid } from "@/lib/live";
import { supabase } from "@/lib/supabase";
import type { List, ListItem, Member } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { Sheet } from "@/components/Sheet";
import { listName, useT } from "@/lib/i18n";

const KIND_ICON: Record<List["kind"], string> = { shopping: "🛒", todo: "✅", custom: "📝" };

export default function ListsPage() {
  const { family, me, members } = useFamily();
  const lists = useLiveRows<List>("lists", family?.id, "position");
  const items = useLiveRows<ListItem>("list_items", family?.id, "position");
  const [chosen, setChosen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [newList, setNewList] = useState<string | null>(null);
  const [assignee, setAssignee] = useState<string | null>(null); // for new items
  const [onlyMine, setOnlyMine] = useState(false);
  const [picking, setPicking] = useState<ListItem | null>(null); // item whose person is being changed
  const { t } = useT();

  const sortedLists = [...lists.rows].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const active = sortedLists.find((l) => l.id === chosen) ?? sortedLists[0];
  const listItems = items.rows.filter((i) => i.list_id === active?.id && (!onlyMine || i.assigned_to === me?.id));
  const open = listItems.filter((i) => !i.done).sort((a, b) => a.position - b.position);
  const done = listItems.filter((i) => i.done).sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""));
  const byId = (id: string | null) => members.find((m) => m.id === id);
  const error = lists.error ?? items.error;

  async function addItem(e: FormEvent) {
    e.preventDefault();
    const txt = text.trim();
    if (!txt || !active || !family || !me) return;
    const row: ListItem = {
      id: uuid(), list_id: active.id, family_id: family.id, text: txt, quantity: null,
      done: false, done_by: null, done_at: null, position: new Date().getTime(), added_by: me.id,
      created_at: new Date().toISOString(),
      ...(assignee ? { assigned_to: assignee } : {}),
    };
    items.patch(row);
    setText("");
    const { error } = await supabase().from("list_items").insert(row);
    if (error) { items.remove(row.id); items.setError(error.message); }
  }

  async function toggle(item: ListItem) {
    if (!me) return;
    const next = item.done
      ? { done: false, done_by: null, done_at: null }
      : { done: true, done_by: me.id, done_at: new Date().toISOString() };
    items.patch({ ...item, ...next });
    const { error } = await supabase().from("list_items").update(next).eq("id", item.id);
    if (error) { items.patch(item); items.setError(error.message); }
  }

  async function assign(item: ListItem, memberId: string | null) {
    setPicking(null);
    items.patch({ ...item, assigned_to: memberId });
    const { error } = await supabase().from("list_items").update({ assigned_to: memberId }).eq("id", item.id);
    if (error) { items.patch(item); items.setError(error.message); }
  }

  async function rename(item: ListItem, txt: string) {
    items.patch({ ...item, text: txt });
    const { error } = await supabase().from("list_items").update({ text: txt }).eq("id", item.id);
    if (error) { items.patch(item); items.setError(error.message); }
  }

  async function renameList(list: List) {
    const current = listName(list.name, list.kind, t);
    const name = window.prompt(t("renameList"), current)?.trim();
    if (!name || name === current) return;
    lists.patch({ ...list, name });
    const { error } = await supabase().from("lists").update({ name }).eq("id", list.id);
    if (error) { lists.patch(list); lists.setError(error.message); }
  }

  async function del(item: ListItem) {
    items.remove(item.id);
    const { error } = await supabase().from("list_items").delete().eq("id", item.id);
    if (error) { items.patch(item); items.setError(error.message); }
  }

  async function clearDone() {
    if (!active || done.length === 0) return;
    done.forEach((i) => items.remove(i.id));
    const { error } = await supabase().from("list_items").delete().eq("list_id", active.id).eq("done", true);
    if (error) { items.setError(error.message); void items.reload(); }
  }

  async function createList(e: FormEvent) {
    e.preventDefault();
    const name = newList?.trim();
    if (!name || !family) return;
    const row: List = {
      id: uuid(), family_id: family.id, name, kind: "custom",
      position: sortedLists.length, created_at: new Date().toISOString(),
    };
    lists.patch(row);
    setChosen(row.id);
    setNewList(null);
    const { error } = await supabase().from("lists").insert(row);
    if (error) { lists.remove(row.id); lists.setError(error.message); }
  }

  async function deleteList(list: List) {
    if (!window.confirm(t("confirmDeleteList", { name: listName(list.name, list.kind, t) }))) return;
    lists.remove(list.id);
    setChosen(null);
    const { error } = await supabase().from("lists").delete().eq("id", list.id);
    if (error) { lists.patch(list); lists.setError(error.message); }
  }

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">{t("lists")}</h1>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label={t("lists")}>
        {sortedLists.map((l) => {
          const count = items.rows.filter((i) => i.list_id === l.id && !i.done).length;
          const isActive = l.id === active?.id;
          return (
            <button key={l.id} role="tab" aria-selected={isActive} onClick={() => setChosen(l.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 font-semibold ${isActive ? "bg-primary text-on-primary" : "bg-surface text-text border border-line"}`}>
              <span aria-hidden>{KIND_ICON[l.kind]}</span>{listName(l.name, l.kind, t)}
              {count > 0 && <span className={`rounded-full px-1.5 text-xs ${isActive ? "bg-white/25" : "bg-bg"}`}>{count}</span>}
            </button>
          );
        })}
        <button className="shrink-0 rounded-full border border-dashed border-line px-4 py-2 font-semibold text-muted"
          onClick={() => setNewList("")}>{t("newList")}</button>
      </div>

      {newList !== null && (
        <form onSubmit={createList} className="flex gap-2">
          <input autoFocus className="input flex-1" placeholder={t("newListPh")} maxLength={80}
            value={newList} onChange={(e) => setNewList(e.target.value)} />
          <button className="btn-primary">{t("add")}</button>
          <button type="button" className="btn-ghost" onClick={() => setNewList(null)}>{t("cancel")}</button>
        </form>
      )}

      {active && (
        <>
          <form onSubmit={addItem} className="flex gap-2">
            <input className="input flex-1" maxLength={200} value={text} onChange={(e) => setText(e.target.value)}
              placeholder={active.kind === "shopping" ? t("addShoppingPh") : t("addPh")} aria-label={t("addTo", { list: listName(active.name, active.kind, t) })}
              enterKeyHint="done" />
            <button className="btn-primary w-14 text-2xl" aria-label={t("add")}>+</button>
          </form>

          <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4" aria-label={t("forWhom")}>
            <span className="shrink-0 text-sm font-semibold text-muted">{t("forLabel")}</span>
            <PersonChip active={assignee === null} onClick={() => setAssignee(null)}>{t("anyone")}</PersonChip>
            {members.map((m) => (
              <PersonChip key={m.id} active={assignee === m.id} onClick={() => setAssignee(m.id)}>
                <Avatar member={m} size={20} />{m.id === me?.id ? t("me") : m.display_name}
              </PersonChip>
            ))}
            <span className="mx-1 h-6 w-px shrink-0 bg-line" />
            <PersonChip active={onlyMine} onClick={() => setOnlyMine((v) => !v)}>
              {onlyMine ? "✓ " : ""}{t("onlyMine")}
            </PersonChip>
          </div>

          {lists.loading || items.loading ? (
            <p className="text-muted">{t("loading")}</p>
          ) : open.length === 0 && done.length === 0 ? (
            <div className="card py-8 text-center text-muted">{t("nothingHere")}</div>
          ) : (
            <ul className="card flex flex-col divide-y divide-line p-0">
              {open.map((i) => (
                <ItemRow key={i.id} item={i} who={byId(i.assigned_to ?? null)} addedBy={byId(i.added_by)} onToggle={() => toggle(i)} onPick={() => setPicking(i)} onRename={(txt) => rename(i, txt)} onDelete={() => del(i)} />
              ))}
              {open.length === 0 && <li className="p-4 text-center text-muted">{t("allDone")}</li>}
            </ul>
          )}

          {done.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-bold text-muted">{t("done")} ({done.length})</h2>
                <button className="btn-ghost text-sm" onClick={clearDone}>{t("clearDone")}</button>
              </div>
              <ul className="card flex flex-col divide-y divide-line p-0 opacity-70">
                {done.map((i) => (
                  <ItemRow key={i.id} item={i} who={byId(i.done_by)} addedBy={undefined} onToggle={() => toggle(i)} onRename={(txt) => rename(i, txt)} onDelete={() => del(i)} />
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-center gap-2">
            <button className="btn-ghost text-sm" onClick={() => renameList(active)}>{t("renameList")}</button>
            {active.kind === "custom" && (
              <button className="btn-ghost text-sm text-danger" onClick={() => deleteList(active)}>{t("deleteList")}</button>
            )}
          </div>
        </>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}

      {picking && (
        <Sheet title={`${t("forWhom")} · ${picking.text}`} onClose={() => setPicking(null)}>
          <div className="flex flex-col gap-2">
            <button className={`flex min-h-12 items-center gap-3 rounded-2xl border px-4 font-semibold ${!picking.assigned_to ? "border-text" : "border-line"}`}
              onClick={() => assign(picking, null)}>
              <span className="h-7 w-7 rounded-full border-2 border-dashed border-line" />{t("anyone")}
            </button>
            {members.map((m) => (
              <button key={m.id} className={`flex min-h-12 items-center gap-3 rounded-2xl border px-4 font-semibold ${picking.assigned_to === m.id ? "border-text" : "border-line"}`}
                onClick={() => assign(picking, m.id)}>
                <Avatar member={m} size={28} />{m.display_name}{m.id === me?.id && <span className="text-muted">{t("you")}</span>}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </section>
  );
}

function PersonChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold ${active ? "border-text bg-text text-bg" : "border-line bg-surface"}`}>
      {children}
    </button>
  );
}

function ItemRow({ item, who, addedBy, onToggle, onPick, onRename, onDelete }: {
  item: ListItem; who: Member | undefined; addedBy: Member | undefined;
  onToggle: () => void; onPick?: () => void; onRename: (text: string) => void; onDelete: () => void;
}) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);

  function finish(save: boolean) {
    const v = draft.trim();
    if (save && v && v !== item.text) onRename(v);
    else setDraft(item.text);
    setEditing(false);
  }

  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <button onClick={onToggle} role="checkbox" aria-checked={item.done} aria-label={item.text}
        className="flex h-11 w-9 shrink-0 items-center justify-center">
        <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${item.done ? "border-secondary bg-secondary text-white" : "border-line"}`}>
          {item.done && "✓"}
        </span>
      </button>
      {editing ? (
        <form className="flex flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); finish(true); }}>
          <input autoFocus className="input min-h-10 flex-1 px-3 text-lg" maxLength={200} value={draft}
            onChange={(e) => setDraft(e.target.value)} onBlur={() => finish(true)}
            onKeyDown={(e) => e.key === "Escape" && finish(false)} aria-label={t("edit")} enterKeyHint="done" />
        </form>
      ) : (
        <button onClick={() => { setDraft(item.text); setEditing(true); }} aria-label={`${t("edit")}: ${item.text}`}
          className="flex min-h-11 flex-1 flex-col justify-center text-left">
          <span className={`text-lg ${item.done ? "text-muted line-through" : ""}`}>{item.text}</span>
          {who && !item.done && <span className="text-xs font-semibold" style={{ color: who.colour }}>{t("forName", { name: who.display_name })}</span>}
          {!who && addedBy && <span className="text-xs text-muted">{t("addedBy", { name: addedBy.display_name })}</span>}
        </button>
      )}
      {!editing && (onPick ? (
        <button onClick={onPick} aria-label={who ? t("forName", { name: who.display_name }) : t("assign")} className="flex h-11 w-9 items-center justify-center">
          {who ? <Avatar member={who} size={26} /> : <span className="h-6 w-6 rounded-full border-2 border-dashed border-line" />}
        </button>
      ) : <Avatar member={who} size={24} />)}
      {!editing && <button onClick={onDelete} aria-label={t("remove", { text: item.text })} className="h-11 w-9 text-xl text-muted">×</button>}
    </li>
  );
}
