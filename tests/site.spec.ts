// Checks the built site (dist/) for privacy, accessibility and working links.
//
// It is served as https://distributionzoo.app inside headless Chromium:
// no server is started, and visits are answered here, so nothing is counted.

import { existsSync, globSync } from 'node:fs';
import { dirname, join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

const SITE = 'dist';
const ORIGIN = 'https://distributionzoo.app';
const COUNTER = 'https://plausible-oxrse.fly.dev/api/event';

const PATHS = [
  ...globSync('**/index.html', { cwd: SITE }).map((file) => (dirname(file) === '.' ? '/' : `/${dirname(file)}/`)),
  '/no-such-page/',
];

interface Traffic {
  visits: Record<string, unknown>[]; // what the visit counter is sent
  elsewhere: string[]; // requests to any other site
  problems: string[]; // script errors, and anything the security policy blocks
}

const test = base.extend<{ traffic: Traffic }>({
  traffic: [
    async ({ context }, use) => {
      const traffic: Traffic = { visits: [], elsewhere: [], problems: [] };
      // Plausible ignores automated browsers unless told not to. Without this,
      // the privacy checks would pass without checking anything.
      await context.addInitScript(() => Object.assign(window, { __plausible: true }));
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.href === COUNTER) {
          traffic.visits.push(route.request().postDataJSON());
          return route.fulfill({ status: 202, body: 'ok' });
        }
        if (url.origin !== ORIGIN) {
          traffic.elsewhere.push(url.href);
          return route.fulfill({ contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: 'Another site' });
        }
        const file = join(SITE, url.pathname, url.pathname.endsWith('/') ? 'index.html' : '');
        return existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404, path: join(SITE, '404.html') });
      });
      context.on('weberror', (e) => traffic.problems.push(e.error().message));
      context.on('console', (m) => {
        if (/content security policy/i.test(m.text())) traffic.problems.push(m.text());
      });
      await use(traffic);
    },
    { auto: true },
  ],
});

/** Opens a page, and waits for its plot to become interactive if it has one. */
async function open(page: Page, path: string) {
  await page.goto(ORIGIN + path, { waitUntil: 'networkidle' });
  if (await page.locator('.picture').count()) await expect(page.locator('.reading strong').first()).toBeVisible();
}

const stored = (page: Page) => page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);

const scrollsSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

const cutOffText = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((e) => {
        // KaTeX hides its copy for screen readers by clipping it.
        if (e.clientWidth <= 1 || !e.textContent?.trim() || e.closest('.katex-mathml')) return false;
        const s = getComputedStyle(e);
        const hides = (overflow: string) => overflow === 'hidden' || overflow === 'clip';
        return (hides(s.overflowX) && e.scrollWidth > e.clientWidth + 1) || (hides(s.overflowY) && e.scrollHeight > e.clientHeight + 1);
      })
      .map((e) => `${e.tagName}: ${e.textContent!.trim().slice(0, 40)}`),
  );

test('there are pages to check', () => {
  expect(PATHS).toEqual(expect.arrayContaining(['/', '/normal/', '/privacy/', '/accessibility/']));
});

for (const path of PATHS) {
  test.describe(path, () => {
    for (const colorScheme of ['light', 'dark'] as const) {
      test.describe(() => {
        test.use({ colorScheme });
        test(`passes axe-core in ${colorScheme} mode`, async ({ page }) => {
          await open(page, path);
          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
            .analyze();
          expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
        });
      });
    }

    test('contacts no other site, stores nothing and breaks no security rule', async ({ page, context, traffic }) => {
      await open(page, path);
      await expect.poll(() => traffic.visits.length).toBeGreaterThan(0);
      expect(traffic.visits.map((v) => v.u)).toEqual([ORIGIN + path]);
      expect(traffic.elsewhere).toEqual([]);
      expect(traffic.problems).toEqual([]);
      expect(await stored(page)).toEqual([]);
      expect(await context.cookies()).toEqual([]);
    });

    test('fits a screen 320 px wide (WCAG 1.4.10)', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await open(page, path);
      expect(await scrollsSideways(page)).toBe(false);
      expect(await cutOffText(page)).toEqual([]);
    });

    test('keeps its text with wider spacing (WCAG 1.4.12)', async ({ page }) => {
      await open(page, path);
      await page.addStyleTag({
        content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
                  p { margin-bottom: 2em !important; }`,
      });
      expect(await scrollsSideways(page)).toBe(false);
      expect(await cutOffText(page)).toEqual([]);
    });

    test('does not animate when less motion is asked for', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, path);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    });

    test('shows where the keyboard focus is (WCAG 2.4.7)', async ({ page }) => {
      await open(page, path);
      const stops = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a, button, input, [tabindex]')].filter((e) => e.tabIndex >= 0 && !e.matches(':disabled') &&e.checkVisibility({ visibilityProperty: true })).length);
      for (let i = 0; i < stops; i++) {
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(() => {
          const e = document.activeElement!;
          const { outlineStyle, outlineWidth } = getComputedStyle(e);
          const { width, height, right } = e.getBoundingClientRect();
          return {
            what: e.outerHTML.slice(0, 80),
            onPage: e !== document.body,
            visible: width > 0 && height > 0 && right > 0,
            ringed: outlineStyle !== 'none' && parseFloat(outlineWidth) > 0,
          };
        });
        expect(focus).toEqual({ what: focus.what, onPage: true, visible: true, ringed: true });
      }
    });
  });
}

test.describe('settings', () => {
  const mean = (page: Page) => page.getByRole('spinbutton', { name: 'Mean', exact: true });
  const sd = (page: Page) => page.getByRole('spinbutton', { name: 'Standard deviation', exact: true });
  const problem = (page: Page) => page.locator('.problem');

  test('a link sets the controls, plots and code', async ({ page }) => {
    await open(page, '/normal/#mu=2.5&sigma=1.5');
    await expect(mean(page)).toHaveValue('2.5');
    await expect(sd(page)).toHaveValue('1.5');
    await expect(page.getByRole('img', { name: 'the Normal distribution with mean 2.5, standard deviation 1.5' })).toBeVisible();
    await expect(page.getByText('mu <- 2.5 sigma <- 1.5', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Python', exact: true }).click();
    await expect(page.getByText('from scipy.stats import norm mu = 2.5 sigma = 1.5', { exact: true })).toBeVisible();
    await expect(problem(page)).toBeEmpty();
  });

  test('a link pasted into the open page works', async ({ page }) => {
    await open(page, '/normal/');
    await page.evaluate(() => (location.hash = '#mu=-3&sigma=4'));
    await expect(mean(page)).toHaveValue('-3');
    await expect(page.getByText('mu <- -3 sigma <- 4', { exact: true })).toBeVisible();
  });

  test('a damaged link says so, and shows the defaults', async ({ page }) => {
    await open(page, '/normal/#mu=2&sigma=-1');
    await expect(problem(page)).toContainText("aren't valid");
    await expect(mean(page)).toHaveValue('2');
    await expect(sd(page)).toHaveValue('1');
  });

  test('the sliders work with the keyboard, and update the address without "?"', async ({ page }) => {
    await open(page, '/normal/?from=email#mu=2.5&sigma=1.5');
    await page.getByLabel('Mean slider').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(`${ORIGIN}/normal/#mu=2.6&sigma=1.5`);
    await expect(page.getByText('mu <- 2.6 sigma <- 1.5', { exact: true })).toBeVisible();
  });

  test('a value can be typed, and an impossible one is refused', async ({ page }) => {
    await open(page, '/normal/');
    await sd(page).fill('2.25');
    await sd(page).press('Enter');
    await expect(page).toHaveURL(`${ORIGIN}/normal/#mu=0&sigma=2.25`);
    await sd(page).fill('-1');
    await sd(page).press('Enter');
    await expect(sd(page)).toHaveValue('2.25');
    await expect(page).toHaveURL(`${ORIGIN}/normal/#mu=0&sigma=2.25`);
  });

  test('"Skip to content" keeps the settings in the address', async ({ page }) => {
    await open(page, '/normal/#mu=2.5&sigma=1.5');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await expect(page).toHaveURL(`${ORIGIN}/normal/#mu=2.5&sigma=1.5`);
  });
});

test.describe('the plot', () => {
  const reading = (page: Page) => page.locator('.reading output');

  /** Where a grid line or the mean is drawn, and the numbers on the axes. */
  const axes = (page: Page) => page.locator('.picture > svg').evaluate((svg) => [...svg.querySelectorAll('.grid, text:not([class])')].map((e) => e.outerHTML.replace(/\d+\.\d+/g, (n) => Number(n).toFixed(2))).join());
  const meanX = (page: Page) => page.locator('.picture').locator('.mean, .centre').evaluate((e) => Number(e.getAttribute('x1') ?? e.getAttribute('cx')));
  const meanY = (page: Page) => page.locator('.centre').evaluate((e) => Number(e.getAttribute('cy')));
  /** Everything that moving the view must leave alone. */
  const settings = async (page: Page) => [page.url(), await reading(page).textContent(), await page.locator('.controls input[type=number]').evaluateAll((e) => e.map((i) => (i as HTMLInputElement).value))];
  const middle = async (page: Page) => {
    const box = (await page.locator('.sheet').boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };

  for (const path of ['/normal/', '/negative-binomial/', '/multivariate-normal/']) {
    test(`${path} moves when dragged, but not when only pointed at, and keeps its settings`, async ({ page }) => {
      await open(page, path);
      const [view, before, x] = [await axes(page), await settings(page), await meanX(page)];
      const [px, py] = await middle(page);
      await page.mouse.move(px, py);
      await page.mouse.move(px + 30, py + 30, { steps: 3 });
      expect(await axes(page)).toBe(view);
      const y = path === '/multivariate-normal/' ? await meanY(page) : 0;
      await page.mouse.down();
      await page.mouse.move(px - 30, py - 10, { steps: 5 });
      await page.mouse.up();
      await page.mouse.move(px + 90, py, { steps: 3 }); // let go: stays
      expect((await meanX(page)) - x).toBeCloseTo(-60, 0);
      if (y) expect((await meanY(page)) - y).toBeCloseTo(-40, 0);
      expect(await settings(page)).toEqual(before);
      await page.getByRole('button', { name: 'Re-centre' }).click();
      await expect.poll(() => axes(page)).toBe(view);
    });

    test(`${path} stretches as the arrows on an axis are dragged, however fast`, async ({ page }) => {
      await open(page, path);
      const before = await settings(page);
      for (const [axis, way] of [
        ['x', [1, 0]],
        ['y', [0, -1]],
      ] as const) {
        // A distance along this axis, in pixels: between its first two grid lines or numbers.
        const gap = () =>
          page.locator('.picture svg[role=img]').evaluate((svg, a) => {
            const numbers = [...svg.querySelectorAll('text:not([class])')].filter((t) => (t.getAttribute('text-anchor') === 'end') === (a === 'y') && t.getAttribute('text-anchor'));
            const [p, q] = numbers.slice(0, 2).map((t) => [Number(t.getAttribute(a)), Number(t.textContent!.replace('−', '-'))] as const);
            return Math.abs((q![0] - p![0]) / (q![1] - p![1]));
          }, axis);
        const grip = (await page.locator(`.grip.along-${axis}`).boundingBox())!;
        const length = await page.locator('.sheet').evaluate((e, a) => (a === 'x' ? e.clientWidth : 0), axis);
        const [px, py] = [grip.x + 12, grip.y + 12];
        const was = await gap();
        await page.mouse.move(px, py);
        await page.mouse.down();
        await page.mouse.move(px + 60 * way[0], py + 60 * way[1]); // in one jump
        const out = await gap();
        expect(out).toBeGreaterThan(was * 1.1);
        if (length) expect(out / was).toBeCloseTo(2 ** (60 / (length / 4)), 1);
        await page.mouse.move(px - 60 * way[0], py - 60 * way[1]);
        expect(await gap()).toBeLessThan(was / 1.1);
        await page.mouse.move(px, py);
        expect(await gap()).toBeCloseTo(was, 1); // back where it began
        await page.mouse.up();
        expect(await gap()).toBeCloseTo(was, 1); // and letting go is not a click
      }
      expect(await settings(page)).toEqual(before);
    });

    test(`${path} can be moved and stretched without dragging (WCAG 2.5.7)`,async ({ page }) => {
      await open(page, path);
      const [view, before, x] = [await axes(page), await settings(page), await meanX(page)];
      const [px, py] = await middle(page);
      await page.mouse.dblclick(px + 50, py);
      // The mouse lands on whole pixels, which the middle may not be.
      const moved = (await meanX(page)) - x;
      expect(Math.abs(moved + 50)).toBeLessThanOrEqual(1);
      await page.locator('.sheet').focus();
      await page.keyboard.press('ArrowRight');
      expect((await meanX(page)) - x - moved).toBeCloseTo(-40, 0);
      for (const axis of ['x axis', /(y|density) axis/]) {
        const button = (does: string) => page.locator('.grip').getByRole('button', { name: new RegExp(`${does} the ${typeof axis === 'string' ? axis : axis.source}`) });
        const was = await axes(page);
        await button('Stretch').click();
        const stretched = await axes(page);
        expect(stretched).not.toBe(was);
        await button('Stretch').press('Enter');
        expect(await axes(page)).not.toBe(stretched);
        await button('Squash').press('Enter');
        await expect.poll(() => axes(page)).toBe(stretched);
      }
      expect(await settings(page)).toEqual(before);
      await page.getByRole('button', { name: 'Re-centre' }).click();
      await expect.poll(() => axes(page)).toBe(view);
    });
  }

  test('gives the probability up to x, typed or chosen with the slider', async ({ page }) => {
    await open(page, '/normal/');
    await page.getByRole('spinbutton', { name: 'Probability up to x' }).fill('1.96');
    await page.keyboard.press('Enter');
    await expect(reading(page)).toHaveText('0.975');
    await page.getByRole('slider', { name: 'x slider' }).focus();
    await page.keyboard.press('Home');
    await expect(reading(page)).toHaveText('0.000');
  });

  test('x stays put when the other settings change', async ({ page }) => {
    await open(page, '/normal/#mu=2&sigma=1');
    const x = page.getByRole('spinbutton', { name: 'Probability up to x' });
    await expect(x).toHaveValue('3');
    await page.getByLabel('Mean slider').focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(`${ORIGIN}/normal/#mu=3&sigma=1`);
    await expect(x).toHaveValue('3');
    await expect(reading(page)).toHaveText('0.500');
  });

  test('gives y when x is known', async ({ page }) => {
    await open(page, '/multivariate-normal/#mux=0&muy=1&sigmax=1&sigmay=2&rho=0.6');
    await page.getByRole('spinbutton', { name: 'Suppose x is' }).fill('1');
    await page.keyboard.press('Enter');
    await expect(reading(page)).toHaveText('Then y has mean 2.2, sd 1.6');
  });

  test('can keep a curve to compare', async ({ page }) => {
    await open(page, '/negative-binomial/');
    await page.getByRole('button', { name: 'Keep to compare' }).click();
    await expect(page.locator('.kept')).toHaveCount(2);
    await page.getByRole('button', { name: 'Stop comparing' }).click();
    await expect(page.locator('.kept')).toHaveCount(0);
  });

  test('shows the first samples of those drawn, hides them, and redraws only when asked', async ({ page }) => {
    await open(page, '/multivariate-normal/');
    const box = page.getByRole('checkbox', { name: 'Show samples' });
    const number = page.getByRole('spinbutton', { name: 'Number of samples' });
    const slider = page.getByRole('slider', { name: 'Number of samples slider' });
    const redraw = page.getByRole('button', { name: 'Redraw samples' });
    const dots = async () => (await page.locator('.sample').getAttribute('d'))!.split('M').slice(1);
    await expect(page.locator('.sample')).toHaveCount(0);
    for (const control of [number, slider, redraw]) await expect(control).toBeDisabled();

    await box.check();
    const first = await dots();
    expect(first).toHaveLength(500);
    await slider.focus();
    await page.keyboard.press('End');
    await expect(number).toHaveValue('5000');
    expect((await dots()).slice(0, 500)).toEqual(first); // more are added to those there
    await page.keyboard.press('Home');
    expect(await dots()).toEqual(first.slice(0, 1));
    await page.keyboard.press('ArrowRight');
    expect(await dots()).toEqual(first.slice(0, 2));
    await number.fill('123');
    await number.press('Enter');
    expect(await dots()).toEqual(first.slice(0, 123));
    await number.fill('6000'); // too many: refused
    await number.press('Enter');
    await expect(number).toHaveValue('123');

    await box.uncheck();
    await expect(page.locator('.sample')).toHaveCount(0);
    await box.check();
    expect(await dots()).toEqual(first.slice(0, 123));
    await redraw.click();
    const second = await dots();
    expect(second).toHaveLength(123);
    expect(second).not.toEqual(first.slice(0, 123));
  });

  for (const path of ['/normal/', '/negative-binomial/']) {
    test(`${path} shows samples as a histogram`, async ({ page }) => {
      await open(page, path);
      await page.getByRole('checkbox', { name: 'Show samples' }).check();
      const bars = () => page.locator('.samples').getAttribute('d');
      const many = await bars();
      await page.getByRole('slider', { name: 'Number of samples slider' }).focus();
      await page.keyboard.press('Home');
      expect((await bars())!.split('M')).toHaveLength(2); // one sample, one bar
      expect(await bars()).not.toBe(many);
    });
  }

  for (const [path, setting, value] of [
    ['/normal/', 'Mean', '25'],
    ['/normal/', 'Standard deviation', '0.2'],
    ['/negative-binomial/', 'Mean', '45'],
    ['/multivariate-normal/', 'Standard deviation of y', '4'],
    ['/multivariate-normal/', 'Correlation', '0.98'],
  ] as const) {
    test(`${path} keeps its view when ${setting} changes, until "Re-centre"`, async ({ page }) => {
      await open(page, path);
      const before = await axes(page);
      const input = page.getByRole('spinbutton', { name: setting, exact: true });
      const curve = () => page.locator('.picture .upto').first().getAttribute('d');
      const shape = await curve();
      await input.fill(value);
      await input.press('Enter');
      await expect.poll(curve).not.toBe(shape);
      expect(await axes(page)).toBe(before);
      const held = await curve();
      await page.getByRole('button', { name: 'Re-centre' }).click();
      await expect.poll(curve).not.toBe(held);
    });
  }

  test('its words do not overlap on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    for (const path of ['/normal/', '/normal/#mu=-12.3&sigma=14.6', '/negative-binomial/', '/multivariate-normal/']) {
      await page.goto('about:blank');
      await open(page, path);
      const overlaps = await page.locator('.picture > svg').evaluate((svg) => {
        const words = [...svg.querySelectorAll('text')].map((e) => ({ text: e.textContent, box: e.getBBox() }));
        return words.flatMap((a, i) =>
          words
            .slice(i + 1)
            .filter((b) => a.box.x < b.box.x + b.box.width && b.box.x < a.box.x + a.box.width && a.box.y + 5 < b.box.y + b.box.height && b.box.y + 5 < a.box.y + a.box.height)
            .map((b) => `${a.text} / ${b.text}`),
        );
      });
      expect(overlaps, path).toEqual([]);
    }
  });

  for (const [path, settings] of [
    ['/normal/', ['#mu=-30&sigma=0.1', '#mu=30&sigma=20']],
    ['/negative-binomial/', ['#mu=0.1&kappa=0.1', '#mu=50&kappa=0.1', '#mu=50&kappa=100']],
    ['/multivariate-normal/', ['#mux=-10&muy=10&sigmax=0.1&sigmay=5&rho=-0.99', '#mux=10&muy=10&sigmax=5&sigmay=5&rho=0.99']],
  ] as const) {
    test(`${path} draws at the ends of its sliders`, async ({ page, traffic }) => {
      for (const link of settings) {
        await open(page, path);
        await page.evaluate((hash) => (location.hash = hash), link);
        await expect(page.locator('.problem')).toBeEmpty();
        expect(await page.locator('.picture > svg').innerHTML()).not.toMatch(/NaN|Infinity|undefined/);
      }
      expect(traffic.problems).toEqual([]);
    });
  }
});

test.describe('finding a distribution', () => {
  test('by another name, with the keyboard alone', async ({ page }) => {
    await open(page, '/privacy/');
    await page.keyboard.press('Control+k');
    await page.keyboard.type('gaussian-po'); // no match
    await expect(page.getByText('No distribution here has that name yet.')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.type('gamma-po');
    await expect(page.locator('#sidebar li:visible')).toHaveText(['Negative binomial']);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${ORIGIN}/negative-binomial/`);
  });

  test('from the menu on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await open(page, '/privacy/');
    await expect(page.locator('#sidebar')).toBeHidden();
    await page.getByRole('button', { name: 'All distributions' }).click();
    await page.getByRole('link', { name: 'Normal', exact: true }).click();
    await expect(page).toHaveURL(`${ORIGIN}/normal/`);
  });
});

test.describe('what is remembered', () => {
  test('is only a chosen mode and language, and both still apply on the next page', async ({ page, context }) => {
    await open(page, '/normal/');
    await page.getByRole('button', { name: 'Dark mode' }).click();
    await page.getByRole('button', { name: 'Stan', exact: true }).click();
    expect((await stored(page)).sort()).toEqual(['language', 'theme']);
    await open(page, '/negative-binomial/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByText('neg_binomial_2_lpmf(x | mu, kappa)', { exact: true })).toBeVisible();
    expect(await context.cookies()).toEqual([]);
  });
});

test('copying gives the code and LaTeX shown', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, '/normal/#mu=2&sigma=3');
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole('button', { name: 'Copy R code: Set up', exact: true }).click();
  await expect(page.locator('#said')).toHaveText('Copied');
  expect(await copied()).toBe('mu <- 2\nsigma <- 3');
  await page.getByRole('button', { name: 'Copy R code: PDF', exact: true }).click();
  await expect.poll(copied).toBe('dnorm(x, mean = mu, sd = sigma)');
  await page.getByRole('button', { name: 'Copy LaTeX: Variance' }).click();
  await expect.poll(copied).toBe('\\operatorname{Var}(X) = \\sigma^2');
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(copied).toBe(`${ORIGIN}/normal/#mu=2&sigma=3`);
});

test('a focused slider is not hidden under the plot on a phone (WCAG 2.4.11)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/multivariate-normal/');
  await page.getByRole('checkbox', { name: 'Show samples' }).check(); // so that its controls take focus too
  await page.getByRole('button', { name: 'Re-centre' }).focus();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Shift+Tab');
    const [focus, plot] = await page.evaluate(() => [document.activeElement!.getBoundingClientRect(), document.querySelector('.picture')!.getBoundingClientRect()].map((r) => [r.top, r.bottom]));
    const beside = await page.evaluate(() => !!document.activeElement!.closest('.controls'));
    if (beside) expect(focus![0]).toBeGreaterThanOrEqual(plot![1]! - 1);
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('the plot, formulae and code show, and the controls do not', async ({ page }) => {
    await page.goto(`${ORIGIN}/normal/`);
    await expect(page.locator('noscript p')).toBeVisible(); // getByText skips <noscript>
    await expect(page.locator('.picture svg')).toBeVisible();
    await expect(page.locator('.controls')).toBeHidden();
    await expect(page.locator('#find')).toBeHidden();
    await expect(page.getByRole('group', { name: 'PDF formula' })).toBeVisible();
    await expect(page.getByText('mu <- 0 sigma <- 1', { exact: true })).toBeVisible();
    await expect(page.getByText('norm.pdf(x, loc=mu, scale=sigma)', { exact: true })).toBeVisible();
  });
});

test.describe('privacy', () => {
  test('the visit counter is never sent the settings', async ({ page, traffic }) => {
    await open(page, '/normal/?from=email#mu=2.5&sigma=1.5');
    await page.getByLabel('Mean slider').focus();
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => (location.hash = '#mu=-3&sigma=4'));
    // Time on the page is sent when it loses focus, once it has been open for three seconds.
    await page.waitForTimeout(3200);
    await page.evaluate(() => {
      document.hasFocus = () => false;
      window.dispatchEvent(new Event('blur'));
    });
    await expect.poll(() => traffic.visits.map((v) => v.n)).toContain('engagement');
    await page.getByRole('link', { name: 'GitHub' }).click();
    await expect.poll(() => traffic.visits.map((v) => v.n)).toContain('Outbound Link: Click');

    expect(traffic.visits.map((v) => v.n)).toContain('pageview');
    for (const visit of traffic.visits) {
      expect(visit.u).toBe(`${ORIGIN}/normal/`);
      expect(JSON.stringify(visit)).not.toMatch(/mu=|sigma=|from=|#/);
    }
  });

  test('moving between pages does not send the settings either', async ({ page, traffic }) => {
    await open(page, '/normal/?from=email#mu=2.5&sigma=1.5');
    await page.getByRole('link', { name: 'Privacy policy' }).click();
    await expect.poll(() => traffic.visits.map((v) => v.u)).toContain(`${ORIGIN}/privacy/`);
    expect(JSON.stringify(traffic.visits)).not.toMatch(/mu=|sigma=|from=|#/);
  });

  test('the browser blocks a script that tries to contact another site', async ({ page, traffic }) => {
    await open(page, '/normal/#mu=2.5&sigma=1.5');
    await page.evaluate(async () => {
      const url = 'https://another.example/' + location.hash.slice(1);
      const load = (e: HTMLImageElement | HTMLScriptElement) =>
        new Promise((done) => {
          e.onload = e.onerror = done;
          e.src = url;
          document.head.append(e);
        });
      await fetch(url).catch(() => {});
      await load(new Image());
      await load(document.createElement('script'));
    });
    expect(traffic.elsewhere).toEqual([]);
    expect(traffic.problems.length).toBeGreaterThanOrEqual(3);
  });
});
