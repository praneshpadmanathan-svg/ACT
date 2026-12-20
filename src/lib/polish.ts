/* Site-wide polish that needs a few lines of script: the cursor spotlight on
 * cards, images that fade in as they load, numbers that count up the first
 * time they come into view, and the thin reading-progress line.
 *
 * Everything here is installed once from main.tsx and works by delegation or
 * observation, so no screen has to opt in. Nothing runs for someone who asks
 * their device to reduce motion, apart from adding the progress line (which
 * CSS then keeps still). */

const reduce = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

const fine = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches === true;

/* ------------------------------------------------------------ spotlight
   Interactive cards keep a soft light under the mouse. Only two custom
   properties are written, and only for the card the pointer is over. */
const SPOT = [
  'a.panel',
  'button.panel',
  'a.panel-quiet',
  'button.panel-quiet',
  '.hm-road',
  '.hm-next',
  '.pr-topic',
  '.tt-single',
  '.hm-daily',
].join(',');

function installSpotlight() {
  let frame = 0;
  let last: PointerEvent | null = null;
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const ev = last;
        if (!ev || !(ev.target instanceof Element)) return;
        const card = ev.target.closest<HTMLElement>(SPOT);
        if (!card) return;
        const box = card.getBoundingClientRect();
        card.style.setProperty('--spot-x', `${ev.clientX - box.left}px`);
        card.style.setProperty('--spot-y', `${ev.clientY - box.top}px`);
      });
    },
    { passive: true },
  );
}

/* ------------------------------------------------------------ images
   An image that is still downloading waits at opacity 0 and fades in when
   it lands, instead of painting in strips. A cached image is left alone. */
function watchImage(img: HTMLImageElement) {
  if (img.dataset.plSeen) return;
  img.dataset.plSeen = '1';
  if (img.complete) return;
  img.classList.add('pl-img-wait');
  const done = () => {
    img.classList.remove('pl-img-wait');
    img.classList.add('pl-img-in');
    window.clearTimeout(safety);
  };
  /* A load event that never arrives must not leave the picture hidden. */
  const safety = window.setTimeout(done, 4000);
  img.addEventListener('load', done, { once: true });
  img.addEventListener('error', done, { once: true });
}

/* ------------------------------------------------------------ count-up
   A whole number (or a percentage) in one of the stat slots counts up from
   zero the first time it scrolls into view. If the app changes the number
   while it is counting, the count stops and the app's number stands. */
const COUNT = '.hm-fact-value, .rv-count-n, .hm-allow-num, .pr-topic-pct, [data-countup]';
const NUMBER = /^(\d{1,3}(?:,\d{3})*|\d+)(%?)$/;

function countUp(el: HTMLElement) {
  /* Only a lone text node is touched, and only through its nodeValue, so the
     node React rendered stays the node React updates. */
  const node = el.childNodes.length === 1 ? el.firstChild : null;
  if (!(node instanceof Text)) return;
  const text = node.nodeValue?.trim() ?? '';
  const match = NUMBER.exec(text);
  if (!match) return;
  const target = Number(match[1]!.replace(/,/g, ''));
  const suffix = match[2] ?? '';
  if (!Number.isFinite(target) || target < 2) return;
  const original = node.nodeValue ?? '';
  const duration = Math.min(1100, 500 + target * 12);
  const start = performance.now();
  let written = `0${suffix}`;
  node.nodeValue = written;
  const step = (now: number) => {
    /* The app wrote a new value while this was counting: theirs stands. */
    if (node.nodeValue !== written) return;
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    written = t < 1 ? `${Math.round(target * eased).toLocaleString('en-US')}${suffix}` : original;
    node.nodeValue = written;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let countObserver: IntersectionObserver | null = null;
function watchCount(el: HTMLElement) {
  if (el.dataset.plCounted) return;
  el.dataset.plCounted = '1';
  countObserver ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        countObserver?.unobserve(entry.target);
        countUp(entry.target as HTMLElement);
      }
    },
    { threshold: 0.6 },
  );
  countObserver.observe(el);
}

function scan(root: ParentNode) {
  if (root instanceof HTMLImageElement) watchImage(root);
  root.querySelectorAll?.('img').forEach(watchImage);
  if (root instanceof HTMLElement && root.matches(COUNT)) watchCount(root);
  root.querySelectorAll?.<HTMLElement>(COUNT).forEach(watchCount);
}

/* ------------------------------------------------------------ progress line */
function installProgressLine() {
  if (document.querySelector('.pl-progress')) return;
  const line = document.createElement('div');
  line.className = 'pl-progress';
  line.setAttribute('aria-hidden', 'true');
  document.body.appendChild(line);
}

export function installPolish() {
  if (typeof document === 'undefined') return;
  installProgressLine();
  if (reduce()) return;
  if (fine()) installSpotlight();
  scan(document);
  new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (node instanceof Element) scan(node);
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
}
