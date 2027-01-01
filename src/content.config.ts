import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// What every content/*.yaml must hold. A missing or misspelt field fails the build.
// In code and formulae, {{id}} stands for a parameter's value or its symbol.
const code = z.strictObject({
  setup: z.string().optional(),
  pdf: z.string(),
  log_pdf: z.string(),
  sample: z.string(),
});

const distributions = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './content' }),
  schema: z.strictObject({
    name: z.string(),
    category: z.enum(['continuous', 'discrete', 'multivariate']),
    aliases: z.array(z.string()).default([]),
    summary: z.string(),
    params: z
      .array(
        z.strictObject({
          id: z.string(), // permanent once published: links use it
          label: z.string(),
          symbol: z.string(), // LaTeX
          min: z.number(),
          max: z.number(),
          step: z.number(),
          default: z.number(),
        }),
      )
      .max(5), // styles.css has five parameter colours
    formulae: z.array(z.strictObject({ name: z.string(), tex: z.string(), note: z.string().optional() })),
    code: z.strictObject({ r: code, python: code, julia: code, matlab: code, mathematica: code, stan: code }),
    tips: z.strictObject({
      likelihood: z.array(z.string()),
      prior: z.array(z.string()),
      preferred: z.array(z.string()).default([]),
    }),
    // "to" is the page to link to, once it exists.
    related: z.array(z.strictObject({ name: z.string(), to: z.string().optional(), how: z.string() })).default([]),
  }),
});

export const collections = { distributions };
