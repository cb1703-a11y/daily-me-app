import { describe, expect, it } from "vitest";
import { DICTS } from "../i18n";

describe("translations", () => {
  it("every language has every key, none empty", () => {
    const keys = Object.keys(DICTS.en).sort();
    for (const [lang, d] of Object.entries(DICTS)) {
      expect(Object.keys(d).sort(), lang).toEqual(keys);
      for (const [k, v] of Object.entries(d)) expect(v.trim(), `${lang}.${k}`).not.toBe("");
    }
  });
  it("placeholders match across languages", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const k of Object.keys(DICTS.en) as (keyof typeof DICTS.en)[]) {
      for (const lang of ["de"] as const) expect(ph(DICTS[lang][k]), `${lang}.${k}`).toBe(ph(DICTS.en[k]));
    }
  });
});
