import { useSettings, type Lang } from '../store/settings';
import { ES } from './es';

export type { Lang };
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
];

export type Params = Record<string, string | number>;

/**
 * Translates an interface text (spec 010). The English text is the key, `{name}` marks are filled from `params`.
 * The whole app is rebuilt when the language changes (see main.tsx), so plain calls during render are enough.
 */
export function t(text: string, params?: Params): string {
  const template = lang() === 'es' ? (ES[text] ?? text) : text;
  return params ? template.replace(/\{(\w+)\}/g, (all, name: string) => (name in params ? String(params[name]) : all)) : template;
}

export const lang = (): Lang => useSettings.getState().lang;

/** Picks the singular or the plural text by `n`, which is also available as {n}. */
export const plural = (n: number, one: string, many: string, params?: Params) => t(n === 1 ? one : many, { n, ...params });
