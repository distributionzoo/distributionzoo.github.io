// Runs before the page shows, so that it never flashes in the wrong mode.
document.documentElement.dataset.js = '';
try {
  const theme = localStorage.getItem('theme');
  if (theme) document.documentElement.dataset.theme = theme;
} catch {
  // Storage is turned off: follow the device's own setting.
}
