// The code and formulae on a distribution's page: choosing a language, and copying.
import { recall, remember } from './storage';

const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-choose]')];
const choose = (language: string) => {
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.choose === language));
  for (const part of document.querySelectorAll<HTMLElement>('[data-language]')) {
    part.toggleAttribute('data-off', part.dataset.language !== language);
  }
};
const last = recall('language');
if (buttons.some((b) => b.dataset.choose === last)) choose(last!);
for (const b of buttons) {
  b.addEventListener('click', () => {
    choose(b.dataset.choose!);
    remember('language', b.dataset.choose!);
  });
}

const said = document.querySelector<HTMLElement>('#said')!;
let timer: ReturnType<typeof setTimeout>;
const copy = async (text: string) => {
  said.textContent = await navigator.clipboard.writeText(text).then(
    () => 'Copied',
    () => 'Your browser blocked copying',
  );
  clearTimeout(timer);
  timer = setTimeout(() => (said.textContent = ''), 2000);
};
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  b.addEventListener('click', () => copy(b.dataset.copy || b.parentElement!.querySelector('pre')!.textContent!));
}
document.querySelector('#link')!.addEventListener('click', () => copy(location.href));
