// Робочий час магазину (пн-пт 9:00-17:00 за Києвом, як у SITE.hours): у неробочий час сайт чесно каже,
// що передзвонять наступного робочого дня, а кнопка «Дзвінок» внизу екрана веде на форму дзвінка.
const OPEN = 9;
const CLOSE = 17;

/** Чи працює зараз магазин (за київським часом, без урахування свят). */
export function isOpenNow(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(now);
  const day = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value);
  return !['Sat', 'Sun'].includes(day) && hour >= OPEN && hour < CLOSE;
}

export function initHours() {
  if (isOpenNow()) return;
  // Тексти для неробочого часу лежать у розмітці поруч зі звичайними
  document.querySelectorAll<HTMLElement>('[data-hours-closed]').forEach((el) => el.classList.remove('hidden'));
  document.querySelectorAll<HTMLElement>('[data-hours-open]').forEach((el) => el.classList.add('hidden'));
  document.querySelectorAll<HTMLAnchorElement>('a[data-call-cta]').forEach((a) => {
    a.href = a.dataset.callCta!;
  });
}
