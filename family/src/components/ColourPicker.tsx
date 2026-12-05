"use client";

import { MEMBER_COLOURS } from "@/lib/types";

export function ColourPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Your colour">
      {MEMBER_COLOURS.map((c) => (
        <button
          key={c} type="button" role="radio" aria-checked={value === c} aria-label={c}
          onClick={() => onChange(c)}
          className="h-11 w-11 rounded-full ring-offset-2 ring-offset-bg transition"
          style={{ background: c, boxShadow: value === c ? `0 0 0 3px var(--bg), 0 0 0 5px ${c}` : undefined }}
        />
      ))}
    </div>
  );
}
