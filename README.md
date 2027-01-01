# Distribution Zoo

A potential successor to the [Distribution Zoo](https://ben18785.shinyapps.io/distribution-zoo/), at <https://distributionzoo.app/>. It is an early proof of concept, with three distributions so far.

## Running it locally

The site is built with [Astro](https://astro.build/), and needs the version of Node in `.nvmrc`.

```bash
npm ci --ignore-scripts
npm run dev                         # http://localhost:4321, updates on save
```

## Where things are

| Path | Contents |
| :- | :- |
| `content/` | One YAML file per distribution: its words, parameters, formulae and code |
| `src/distributions/` | One TypeScript file per distribution: its maths |
| `src/core/` | Shared logic: links, axes, and code and formula templates |
| `src/ui/` | The plots and sliders, in Preact |
| `src/components/` | The list of distributions, and the small picture of each |
| `src/pages/` | The pages, including the privacy policy and accessibility statement |

To add a distribution, add its two files, with the same name. Its page, its picture, and its place in the sidebar and on the homepage follow from them. It can be continuous, discrete, or in two dimensions with elliptical contours: `src/core/distribution.ts` says what each must provide.

## Privacy

Settings are kept in the address after the `#`, and never leave the browser. `src/analytics.ts` removes them before a visit is counted, and the security policy in `astro.config.mjs` stops pages contacting any other site. Only a chosen mode and language are stored, by `src/storage.ts`. If you change what the site sends or stores, update `src/pages/privacy.md` too.

## Automated checks

Every pull request and every push to `main` runs these, and `main` is only deployed if they pass:

```bash
npm run check                       # types, in TypeScript and Astro files
npm test                            # the maths, links and code templates
npm run build                       # fails if anything in content/ is missing or misspelt
npx playwright install chromium     # once
npm run test:site                   # accessibility and privacy, on every page of the built site
```

zizmor also audits `.github/` for security problems, on pull requests and weekly. Dependabot proposes updates weekly, after a 14-day cooldown.
