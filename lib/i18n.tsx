"use client";
// Language for the Stock Jar pages. The key is the English text itself: if the
// chosen language has a translation, it is shown, otherwise the English stays.
// Dictionaries live in lib/i18n/*.json; lib/i18n/en_keys.json lists every key
// with a hint where it is used.
//
// The server and the first client render are always English, so hydration
// matches. The saved or browser language is applied right after, in an effect.

import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import uk from "./i18n/uk.json";
import ru from "./i18n/ru.json";
import es from "./i18n/es.json";

export type Lang = "en" | "uk" | "ru" | "es";
export const LANGS: { code: Lang; short: string; name: string }[] = [
  { code: "en", short: "EN", name: "English" },
  { code: "uk", short: "UK", name: "Українська" },
  { code: "ru", short: "RU", name: "Русский" },
  { code: "es", short: "ES", name: "Español" },
];

// A translation is a string, or for counted phrases an object of plural forms
// picked by Intl.PluralRules from vars.count: { "one": ..., "few": ..., "many": ..., "other": ... }.
type Entry = string | Partial<Record<Intl.LDMLPluralRule, string>>;
type Dict = Record<string, Entry>;
const DICTS: Record<Exclude<Lang, "en">, Dict> = { uk: uk as Dict, ru: ru as Dict, es: es as Dict };

const KEY = "sj-lang";
const isLang = (v: unknown): v is Lang => v === "en" || v === "uk" || v === "ru" || v === "es";

type Vars = Record<string, string | number>;
export type T = (text: string, vars?: Vars) => string;

function fill(s: string, vars?: Vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

function translate(lang: Lang, text: string, vars?: Vars): string {
  if (lang === "en") return fill(text, vars);
  const e = DICTS[lang][text];
  if (typeof e === "string" && e) return fill(e, vars);
  if (e && typeof e === "object") {
    const n = Number(vars?.count);
    const form = Number.isFinite(n) ? new Intl.PluralRules(lang).select(n) : "other";
    const s = e[form] ?? e.other;
    if (s) return fill(s, vars);
  }
  return fill(text, vars);
}

function detect(): Lang {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (isLang(saved)) return saved;
  } catch {}
  const nav = (typeof navigator !== "undefined" ? navigator.language : "").toLowerCase().slice(0, 2);
  return isLang(nav) ? nav : "en";
}

type Ctx = { t: T; lang: Lang; setLang: (l: Lang) => void };
// Outside a provider (for example a component reused on another page) the
// text simply stays English.
const LangContext = createContext<Ctx>({ t: (text, vars) => fill(text, vars), lang: "en", setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => { setLangState(detect()); }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    return () => { document.documentElement.lang = "en"; };
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { window.localStorage.setItem(KEY, l); } catch {}
  }, []);
  const t = useCallback<T>((text, vars) => translate(lang, text, vars), [lang]);
  const value = useMemo(() => ({ t, lang, setLang }), [t, lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useT() {
  return useContext(LangContext);
}

// Puts elements (links, bold text) into an already translated sentence, so a
// translator sees the whole sentence: rich(t("Read the {link}."), { link: <a>..</a> }).
export function rich(text: string, nodes: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{\w+\})/g).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    return <Fragment key={i}>{m && m[1] in nodes ? nodes[m[1]] : part}</Fragment>;
  });
}
