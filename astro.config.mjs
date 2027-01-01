import preact from '@astrojs/preact';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://distributionzoo.app',
  integrations: [preact()],
  // src/core/template.ts marks the parameters in code, which is otherwise plain.
  markdown: { syntaxHighlight: false },
  security: {
    // Written into every page. The browser lets the page contact this site and
    // the visit counter, and nothing else, whatever its scripts try to do.
    csp: {
      directives: [
        "default-src 'none'",
        "connect-src 'self' https://plausible-oxrse.fly.dev",
        "img-src 'self' data:",
        "font-src 'self' data:",
        "base-uri 'none'",
        "form-action 'none'",
      ],
      // Plots, formulae and code set inline styles.
      styleDirective: { resources: ["'self'", "'unsafe-inline'"] },
    },
  },
});
