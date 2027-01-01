import { defineConfig } from 'vitest/config';

// The site checks (tests/*.spec.ts) are run by Playwright instead.
export default defineConfig({ test: { include: ['tests/*.test.ts'] } });
