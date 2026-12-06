// The plain-text citation and its numbers are generated with the dashboard.
export function initCitation(dash, clipboard = () => navigator.clipboard) {
  if (!dash) return;
  const button = dash.querySelector('[data-citation]');
  const source = dash.querySelector('[data-citation-text]');
  const status = dash.querySelector('[data-copy-status]');
  button.hidden = false;
  let timer;
  button.addEventListener('click', async () => {
    clearTimeout(timer);
    status.textContent = '';
    try {
      await clipboard().writeText(source.textContent);
      source.hidden = true;
      status.textContent = button.dataset.copied;
      timer = setTimeout(() => { status.textContent = ''; }, 1400);
    } catch {
      // Leave the exact citation visible and selectable when clipboard access is denied.
      source.hidden = false;
      source.focus();
    }
  });
}
