// A distribution's parameters, and the links that hold their values.

export interface Param {
  id: string;
  label: string;
  symbol: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

export type Values = Record<string, number>;

export const defaults = (params: Param[]): Values => Object.fromEntries(params.map((q) => [q.id, q.default]));

export const isValid = (q: Param, v: number) => v >= q.min && v <= q.max; // false for NaN

// Settings go after the "#", as in "#mu=2&sigma=1.5", because browsers never
// send that part of an address to the server. Anything without "=" is an
// ordinary anchor, such as "#content", and gives null.
export function readLink(hash: string, params: Param[]): { values: Values; valid: boolean } | null {
  const text = hash.replace(/^#/, '');
  if (!text.includes('=')) return null;
  const given = new URLSearchParams(text);
  const values = defaults(params);
  let valid = [...given.keys()].every((id) => params.some((q) => q.id === id));
  for (const q of params) {
    const v = Number(given.get(q.id)?.trim() || NaN);
    if (isValid(q, v)) values[q.id] = v;
    else valid = false;
  }
  return { values, valid };
}

// Every parameter is written out, so changing a default later doesn't change old links.
export const writeLink = (params: Param[], values: Values) => '#' + params.map((q) => `${q.id}=${values[q.id]}`).join('&');
