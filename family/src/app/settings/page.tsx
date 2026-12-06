"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useFamily } from "@/lib/family";
import type { Role } from "@/lib/types";
import { useT } from "@/lib/i18n";
import { LanguagePicker } from "@/components/LanguagePicker";
import { Reminders } from "@/components/Reminders";

export default function FamilyPage() {
  const { me, family, members, signOut } = useFamily();
  const [invite, setInvite] = useState<{ code: string; role: Role } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isParent = me?.role === "parent";
  const { t } = useT();
  const [pw, setPw] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    const { error } = await supabase().auth.updateUser({ password: pw });
    if (error) setPwMsg(error.message); else { setPw(""); setPwMsg(t("passwordSaved")); }
  }

  async function makeInvite(role: Role) {
    if (!family) return;
    setError(null);
    const { data, error } = await supabase().rpc("create_invite", { fid: family.id, invite_role: role });
    if (error) setError(error.message); else setInvite({ code: data as string, role });
  }

  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-3xl font-extrabold">{family?.name}</h1>

      <div className="card">
        <h2 className="font-bold">{t("members")}</h2>
        <ul className="mt-3 flex flex-col gap-3">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white" style={{ background: m.colour }}>
                {m.display_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1 font-semibold">
                {m.display_name}{m.id === me?.id && <span className="text-muted"> {t("you")}</span>}
              </span>
              <span className="rounded-full bg-bg px-3 py-1 text-sm text-muted">{m.role === "parent" ? t("parent") : t("teen")}</span>
            </li>
          ))}
        </ul>
      </div>

      {isParent && (
        <div className="card flex flex-col gap-3">
          <h2 className="font-bold">{t("inviteSomeone")}</h2>
          <p className="text-muted">{t("inviteHelp")}</p>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-secondary" onClick={() => makeInvite("parent")}>{t("inviteParent")}</button>
            <button className="btn-secondary" onClick={() => makeInvite("teen")}>{t("inviteTeen")}</button>
          </div>
          {invite && (
            <div className="rounded-2xl bg-bg p-4 text-center">
              <p className="text-sm text-muted">{invite.role === "parent" ? t("parentCode") : t("teenCode")}</p>
              <p className="mt-1 select-all text-3xl font-extrabold tracking-[0.3em] text-primary">{invite.code}</p>
            </div>
          )}
          {error && <p role="alert" className="text-danger">{error}</p>}
        </div>
      )}

      <Reminders />

      <form onSubmit={savePassword} className="card flex flex-col gap-3">
        <h2 className="font-bold">{t("setPassword")}</h2>
        <p className="text-sm text-muted">{t("setPasswordHelp")}</p>
        <input type="password" required minLength={6} autoComplete="new-password" className="input"
          value={pw} onChange={(e) => setPw(e.target.value)} aria-label={t("password")} placeholder={t("password")} />
        <button className="btn-secondary">{t("save")}</button>
        {pwMsg && <p className="text-sm text-muted">{pwMsg}</p>}
      </form>

      <div className="card flex flex-col gap-3">
        <h2 className="font-bold">{t("language")}</h2>
        <LanguagePicker />
        <p className="text-sm text-muted">{t("languageHelp")}</p>
      </div>

      <button className="btn-ghost" onClick={signOut}>{t("signOut")}</button>
    </section>
  );
}
