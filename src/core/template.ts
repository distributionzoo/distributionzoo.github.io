import type { Param } from './params';

// Fills in {{id}} in a template, and fails the build if there is no such parameter.
function fill(template: string, params: Param[], text: (s: string) => string, param: (q: Param, i: number) => string) {
  // Splitting on a pattern with a group puts the parameters' ids at the odd positions.
  return template
    .split(/\{\{(\w+)\}\}/)
    .map((part, i) => {
      if (i % 2 === 0) return text(part);
      const n = params.findIndex((q) => q.id === part);
      if (n < 0) throw new Error(`No parameter called ${part}, in: ${template}`);
      return param(params[n]!, n);
    })
    .join('');
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const same = (s: string) => s;

/** Code as HTML. Each parameter is tagged data-p, so that the browser only has to swap the numbers. */
export const codeHtml = (template: string, params: Param[]) =>
  fill(template, params, escape, (q, i) => `<span class="c${i}" data-p="${q.id}">${q.default}</span>`);

/** LaTeX to copy. */
export const plainTex = (template: string, params: Param[]) => fill(template, params, same, (q) => q.symbol);

/** LaTeX to show, with each parameter in its own colour. */
export const colouredTex = (template: string, params: Param[]) =>
  fill(template, params, same, (q, i) => `\\htmlClass{c${i}}{${q.symbol}}`);
