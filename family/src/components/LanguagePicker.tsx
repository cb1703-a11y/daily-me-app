"use client";

import { LANGS, useT } from "@/lib/i18n";

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useT();
  return (
    <div className={`flex items-center gap-2 ${compact ? "justify-center" : ""}`} role="radiogroup" aria-label={t("language")}>
      {LANGS.map((l) => (
        <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} onClick={() => setLang(l.code)}
          className={`min-h-10 rounded-full border px-4 text-sm font-semibold ${lang === l.code ? "border-text bg-text text-bg" : "border-line bg-surface text-muted"}`}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
