import { defineConfig } from '@playwright/test';

// The site checks. They need a built site: run "npm run build" first.
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
});
