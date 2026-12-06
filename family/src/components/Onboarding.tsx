"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { useFamily } from "@/lib/family";
import { MEMBER_COLOURS } from "@/lib/types";
import { ColourPicker } from "./ColourPicker";
import { LanguagePicker } from "./LanguagePicker";
import { useT } from "@/lib/i18n";

/** First run: create the family, or join one with an invite code. */
export function Onboarding() {
  const { refresh, signOut, session } = useFamily();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [code, setCode] = useState("");
  const [colour, setColour] = useState(MEMBER_COLOURS[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const db = supabase();
    const { error } = mode === "create"
      ? await db.rpc("create_family", { family_name: familyName.trim(), my_name: name.trim(), my_colour: colour })
      : await db.rpc("join_family", { invite_code: code.trim(), my_name: name.trim(), my_colour: colour });
    setBusy(false);
    if (error) setError(error.message); else await refresh();
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-3xl font-extrabold">{t("welcome")}</h1>
        <p className="mt-1 text-muted">{t("signedInAs", { email: session?.user.email ?? "" })}</p>
      </div>

      <div className="grid grid-cols-2 rounded-full bg-surface p-1" role="tablist">
        {(["create", "join"] as const).map((m) => (
          <button
            key={m} role="tab" aria-selected={mode === m} type="button"
            onClick={() => setMode(m)}
            className={`rounded-full py-2 font-semibold ${mode === m ? "bg-primary text-on-primary" : "text-muted"}`}
          >
            {m === "create" ? t("startFamily") : t("haveCode")}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        {mode === "create" ? (
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t("familyName")}</span>
            <input className="input" required maxLength={80} value={familyName}
              onChange={(e) => setFamilyName(e.target.value)} placeholder={t("familyNamePh")} />
          </label>
        ) : (
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t("inviteCode")}</span>
            <input className="input uppercase tracking-widest" required maxLength={12} value={code}
              onChange={(e) => setCode(e.target.value)} placeholder="AB12CD34" autoCapitalize="characters" />
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">{t("yourName")}</span>
          <input className="input" required maxLength={40} value={name}
            onChange={(e) => setName(e.target.value)} placeholder={t("yourNamePh")} />
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t("yourColour")}</span>
          <ColourPicker value={colour} onChange={setColour} />
        </div>
        <button className="btn-primary" disabled={busy}>
          {busy ? t("oneMoment") : mode === "create" ? t("createFamily") : t("joinFamily")}
        </button>
        {error && <p role="alert" className="text-danger">{error}</p>}
      </form>
      <LanguagePicker compact />
      <button className="btn-ghost" onClick={signOut}>{t("signOut")}</button>
    </main>
  );
}
