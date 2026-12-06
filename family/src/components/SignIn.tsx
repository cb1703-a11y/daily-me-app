"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { useT } from "@/lib/i18n";
import { LanguagePicker } from "./LanguagePicker";

/**
 * Email sign-in with a one-time code typed into the app. A link alone doesn't work for the
 * home-screen app on iPhone: links open in Safari, which keeps its own separate sign-in.
 */
export function SignIn() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { t } = useT();

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) setError(error.message); else setSent(true);
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase().auth.verifyOtp({ email: email.trim(), token: code.replace(/\s/g, ""), type: "email" });
    setBusy(false);
    if (error) setError(t("codeWrong"));
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 p-6">
      <div className="text-center">
        <div className="text-6xl" aria-hidden>🪺</div>
        <h1 className="mt-3 text-4xl font-extrabold text-primary">Nestly</h1>
        <p className="mt-2 text-muted">{t("tagline")}</p>
      </div>

      {sent ? (
        <form onSubmit={verify} className="card flex flex-col gap-3">
          <p className="font-semibold">{t("checkEmail")}</p>
          <p className="text-muted">{t("codeSent", { email })}</p>
          <input className="input text-center text-2xl tracking-[0.4em]" required inputMode="numeric" autoComplete="one-time-code"
            maxLength={10} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" aria-label={t("code")} autoFocus />
          <button className="btn-primary" disabled={busy}>{busy ? t("oneMoment") : t("signIn")}</button>
          <button type="button" className="btn-ghost" onClick={() => { setSent(false); setCode(""); }}>{t("otherEmail")}</button>
        </form>
      ) : (
        <form onSubmit={sendCode} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t("email")}</span>
            <input type="email" required autoComplete="email" inputMode="email" value={email}
              onChange={(e) => setEmail(e.target.value)} className="input" placeholder={t("emailPlaceholder")} />
          </label>
          <button className="btn-primary" disabled={busy}>{busy ? t("sending") : t("sendCode")}</button>
        </form>
      )}
      {error && <p role="alert" className="text-center text-danger">{error}</p>}
      <LanguagePicker compact />
    </main>
  );
}
