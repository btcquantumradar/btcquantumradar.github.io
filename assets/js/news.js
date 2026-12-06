/* Optional relative dates; all news and controls are static HTML. */

const relative = new Intl.RelativeTimeFormat(document.documentElement.lang, { numeric: 'auto' });
const DAY = 24 * 60 * 60 * 1000;

/* News entries carry a date, not a time, so compare calendar days. Using raw
   milliseconds would turn "today" into "17 hours ago" after lunch. */
function relativeLabel(date) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const then = new Date(date);
  then.setHours(0, 0, 0, 0);
  const days = Math.round((then - today) / DAY);
  const abs = Math.abs(days);
  if (abs < 7) return relative.format(days, 'day');
  if (abs < 30) return relative.format(Math.round(days / 7), 'week');
  if (abs < 365) return relative.format(Math.round(days / 30), 'month');
  return relative.format(Math.round(days / 365), 'year');
}

for (const time of document.querySelectorAll('[data-news-date]')) {
  const date = new Date(`${time.dateTime}T00:00:00`);
  if (Number.isNaN(date.valueOf())) continue;
  const age = time.closest('.news-item')?.querySelector('[data-news-age]');
  if (!age) continue;
  age.textContent = relativeLabel(date);
  age.hidden = false;
}
