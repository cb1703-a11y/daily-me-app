"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { LanguagePicker } from "./LanguagePicker";

export function SignIn() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  async function sendLink(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) setError(error.message); else setSent(true);
  }

  async function google() {
    setError(null);
    const { error } = await supabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) setError(error.message);
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 p-6">
      <div className="text-center">
        <div className="text-6xl" aria-hidden>🪺</div>
        <h1 className="mt-3 text-4xl font-extrabold text-primary">Nestly</h1>
        <p className="mt-2 text-muted">{t("tagline")}</p>
      </div>

      {sent ? (
        <div className="card text-center">
          <p className="font-semibold">{t("checkEmail")}</p>
          <p className="mt-1 text-muted">{t("linkSent", { email })}</p>
          <button className="btn-ghost mt-4" onClick={() => setSent(false)}>{t("otherEmail")}</button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <form onSubmit={sendLink} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{t("email")}</span>
              <input
                type="email" required autoComplete="email" inputMode="email"
                value={email} onChange={(e) => setEmail(e.target.value)}
                className="input" placeholder={t("emailPlaceholder")}
              />
            </label>
            <button className="btn-primary" disabled={busy}>{busy ? t("sending") : t("sendLink")}</button>
          </form>
          <div className="flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-line" /> {t("or")} <span className="h-px flex-1 bg-line" />
          </div>
          <button className="btn-secondary" onClick={google}>{t("continueGoogle")}</button>
        </div>
      )}
      {error && <p role="alert" className="text-center text-danger">{error}</p>}
      <LanguagePicker compact />
    </main>
  );
}
