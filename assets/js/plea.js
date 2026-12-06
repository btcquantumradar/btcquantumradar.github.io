// Send at most the site origin, never wallet data, cookies or the page URL.
export async function initPlea(panel, lang, request = fetch) {
  const button = panel.querySelector('button');
  const counter = panel.querySelector('[data-count]');
  const status = panel.querySelector('[role=status]');
  const format = new Intl.NumberFormat(lang);
  async function update(method) {
    button.disabled = true;
    status.textContent = '';
    try {
      const response = await request('https://api.btcquantumradar.com/api/quantum-pleas', {
        method, credentials: 'omit', referrerPolicy: 'strict-origin', cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('Unavailable');
      const { count } = await response.json();
      if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid count');
      counter.textContent = format.format(count);
      if (method === 'POST') {
        const pop = button.ownerDocument.createElement('span');
        pop.className = 'plea-pop';
        pop.textContent = '+1';
        pop.setAttribute('aria-hidden', 'true');
        button.append(pop);
        setTimeout(() => pop.remove(), 800);
      }
    } catch {
      status.textContent = panel.dataset.error;
    } finally {
      button.disabled = false;
    }
  }
  panel.hidden = false;
  button.addEventListener('click', () => { if (!button.disabled) void update('POST'); });
  await update('GET');
}

if (typeof document !== 'undefined') {
  const panel = document.querySelector('.plea');
  if (panel) void initPlea(panel, document.documentElement.lang);
}
