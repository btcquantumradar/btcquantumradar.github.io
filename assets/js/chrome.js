/**
 * Page chrome shared by every page: the theme toggle and the language popover.
 *
 * Lives on its own so a page that does not need the checker — 404.html — can
 * wire them without pulling in app.js and the three chain adapters.
 */

export function initThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const dark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light');
    } catch {
      /* private mode */
    }
  });
}

export function initLangSwitch() {
  const switcher = document.querySelector('.lang-switch');
  if (!switcher) return;
  document.addEventListener('click', (e) => {
    if (!switcher.contains(e.target)) switcher.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') switcher.open = false;
  });
}
