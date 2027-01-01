// The only things kept on the visitor's device, and only once they choose one.
// The privacy policy lists them: if this changes, change src/pages/privacy.md too.
type Key = 'theme' | 'language';

// Storage can be full or turned off, which is no reason to stop working.
export function remember(key: Key, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

export function recall(key: Key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
