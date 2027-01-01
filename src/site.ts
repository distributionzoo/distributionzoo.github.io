// What every page does: the skip link, light and dark mode, and finding a distribution.
import './analytics';
import { remember } from './storage';

const root = document.documentElement;

// Move to the content without changing the address, which holds the settings.
document.querySelector('.skip')!.addEventListener('click', (e) => {
  e.preventDefault();
  document.getElementById('content')!.focus();
});

const mode = document.querySelector<HTMLButtonElement>('#mode')!;
const device = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : device.matches);
const label = () => (mode.textContent = isDark() ? 'Light mode' : 'Dark mode');
mode.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  remember('theme', root.dataset.theme);
  label();
});
device.addEventListener('change', label);
label();

// On a narrow screen, the sidebar opens from a button.
const menu = document.querySelector<HTMLButtonElement>('#menu');
const sidebar = document.querySelector<HTMLElement>('#sidebar');
const openMenu = (open: boolean) => {
  sidebar?.toggleAttribute('data-open', open);
  menu?.setAttribute('aria-expanded', String(open));
};
menu?.addEventListener('click', () => openMenu(!sidebar?.hasAttribute('data-open')));

// The search box filters the list of distributions on the page.
const find = document.querySelector<HTMLInputElement>('#find')!;
const items = [...document.querySelectorAll<HTMLElement>('[data-words]')];
const filter = () => {
  const words = find.value.trim().toLowerCase();
  for (const item of items) item.hidden = !item.dataset.words!.includes(words);
  for (const group of document.querySelectorAll<HTMLElement>('.list section, .cards section')) {
    group.hidden = !group.querySelector('li:not([hidden])');
  }
  document.querySelector('.none')!.textContent = items.every((i) => i.hidden) ? 'No distribution here has that name yet.' : '';
};
find.addEventListener('input', () => {
  filter();
  openMenu(find.value !== '');
});
find.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') items.find((i) => !i.hidden)?.querySelector('a')!.click();
  if (e.key === 'Escape') {
    find.value = '';
    filter();
    openMenu(false);
  }
});
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();
  find.focus();
});
if (find.value) filter(); // kept by the browser after going Back
