"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";

export const SETPW_FLAG = "nestly-setpw";

/** Full-screen "choose your password" step, shown right after a "Forgot password?" link. */
export function SetPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  function finish() {
    try { localStorage.removeItem(SETPW_FLAG); } catch {}
    onDone();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().auth.updateUser({ password: pw });
    if (error) setError(error.message); else setSaved(true);
    setBusy(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <div className="text-6xl" aria-hidden>🔑</div>
        <h1 className="mt-3 text-3xl font-extrabold text-primary">{t("newPasswordTitle")}</h1>
      </div>
      {saved ? (
        <>
          <p className="text-center">{t("newPasswordDone")}</p>
          <button className="btn-primary" onClick={finish}>{t("continue")}</button>
        </>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t("password")}</span>
            <input type="password" required minLength={6} autoComplete="new-password" value={pw}
              onChange={(e) => setPw(e.target.value)} className="input" />
            <span className="text-xs text-muted">{t("passwordHint")}</span>
          </label>
          <button className="btn-primary" disabled={busy}>{busy ? t("oneMoment") : t("savePassword")}</button>
          {error && <p role="alert" className="text-center text-danger">{error}</p>}
          <button type="button" onClick={finish} className="text-sm text-muted underline">{t("skip")}</button>
        </form>
      )}
    </main>
  );
}
