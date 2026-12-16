/* Small motion helpers shared by the "high craft" interactions.
 *
 * Everything here moves only `transform` and `opacity`, so the browser can
 * hand the work to the compositor and a phone keeps 60fps. Every helper checks
 * `prefers-reduced-motion` first and does nothing (or the plain, instant
 * version) when the person has asked the OS for less motion.
 *
 * Pointer effects (magnetic pull, velocity tilt) are also limited to a fine
 * pointer: on a touchscreen there is no hover, so a tilt would only ever fire
 * mid-tap and read as a glitch. */

export function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function finePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ------------------------------------------------------------- magnetic

   The element leans toward the pointer once the pointer is within `reach`
   pixels of its edge, and springs home when the pointer leaves. The label
   inside (anything marked `data-magnetic-label`) moves a little further than
   the button, which is what makes it feel like a lens rather than a slide. */
export function attachMagnetic(el: HTMLElement, reach = 48, pull = 0.32): () => void {
  if (reducedMotion() || !finePointer()) return () => {};
  const label = el.querySelector<HTMLElement>('[data-magnetic-label]');
  let tx = 0;
  let ty = 0;
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let raf = 0;

  const step = () => {
    /* A spring, not an ease: it carries a little past the target when the
       pointer leaves, which is the part that reads as weight. */
    vx = (vx + (tx - x) * 0.18) * 0.72;
    vy = (vy + (ty - y) * 0.18) * 0.72;
    x += vx;
    y += vy;
    el.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    if (label) label.style.translate = `${(x * 0.45).toFixed(2)}px ${(y * 0.45).toFixed(2)}px`;
    if (Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(vx) + Math.abs(vy) > 0.05) {
      raf = requestAnimationFrame(step);
    } else {
      raf = 0;
    }
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(step);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    /* Measured without our own offset, or the target would chase itself. */
    const box = el.getBoundingClientRect();
    const cx = box.left - x + box.width / 2;
    const cy = box.top - y + box.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const inside = Math.abs(dx) < box.width / 2 + reach && Math.abs(dy) < box.height / 2 + reach;
    const ntx = inside ? clamp(dx * pull, -14, 14) : 0;
    const nty = inside ? clamp(dy * pull, -10, 10) : 0;
    if (ntx !== tx || nty !== ty) {
      tx = ntx;
      ty = nty;
      kick();
    }
  };
  const onLeaveWindow = () => {
    tx = 0;
    ty = 0;
    kick();
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeaveWindow);
  return () => {
    window.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', onLeaveWindow);
    cancelAnimationFrame(raf);
    el.style.translate = '';
    if (label) label.style.translate = '';
  };
}

/* --------------------------------------------------------- velocity tilt

   Not "tilt toward the pointer", which every card on the internet does, but
   tilt by how fast the pointer is moving across it: flick across a card and it
   swings, rest on it and it settles flat. The speed decays every frame, so the
   card always comes back to rest on its own.

   Writes two custom properties (`--tilt-x`, `--tilt-y`) and leaves the actual
   transform to CSS, so a card's own hover lift keeps working. */
export function attachVelocityTilt(el: HTMLElement, max = 9): () => void {
  if (reducedMotion() || !finePointer()) return () => {};
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let targetX = 0; // degrees around the X axis (vertical motion)
  let targetY = 0; // degrees around the Y axis (horizontal motion)
  let rx = 0;
  let ry = 0;
  let raf = 0;
  let inside = false;

  const step = () => {
    targetX *= 0.86;
    targetY *= 0.86;
    rx += (targetX - rx) * 0.2;
    ry += (targetY - ry) * 0.2;
    el.style.setProperty('--tilt-x', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${ry.toFixed(2)}deg`);
    if (Math.abs(rx) + Math.abs(ry) + Math.abs(targetX) + Math.abs(targetY) > 0.04) {
      raf = requestAnimationFrame(step);
    } else {
      raf = 0;
      el.style.setProperty('--tilt-x', '0deg');
      el.style.setProperty('--tilt-y', '0deg');
      if (!inside) el.classList.remove('is-tilting');
    }
  };

  const onEnter = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    inside = true;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = e.timeStamp;
    el.classList.add('is-tilting');
  };
  const onMove = (e: PointerEvent) => {
    if (!inside) return;
    const dt = Math.max(8, e.timeStamp - lastT);
    const vx = (e.clientX - lastX) / dt; // px per ms
    const vy = (e.clientY - lastY) / dt;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = e.timeStamp;
    targetY = clamp(targetY + vx * 4.5, -max, max);
    targetX = clamp(targetX - vy * 4.5, -max, max);
    if (!raf) raf = requestAnimationFrame(step);
  };
  const onLeave = () => {
    inside = false;
    if (!raf) raf = requestAnimationFrame(step);
  };

  el.addEventListener('pointerenter', onEnter);
  el.addEventListener('pointermove', onMove, { passive: true });
  el.addEventListener('pointerleave', onLeave);
  return () => {
    el.removeEventListener('pointerenter', onEnter);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerleave', onLeave);
    cancelAnimationFrame(raf);
    el.classList.remove('is-tilting');
    el.style.removeProperty('--tilt-x');
    el.style.removeProperty('--tilt-y');
  };
}

/* ------------------------------------------------------- origin memory

   A dialog or menu grows out of the thing that opened it. The opener records
   its rectangle here, and the dialog reads it once when it mounts. A rect
   older than a second is ignored, so a palette opened by keyboard long after
   a click does not fly in from a stale place. */
let origin: { rect: DOMRect; at: number } | null = null;

export function rememberOrigin(el: Element | null | undefined): void {
  origin = el ? { rect: el.getBoundingClientRect(), at: Date.now() } : null;
}

export function takeOrigin(): DOMRect | null {
  const o = origin;
  origin = null;
  return o && Date.now() - o.at < 1000 ? o.rect : null;
}

/* ------------------------------------------------------------ pill glide

   The section pills live on screens that remount on every navigation, so the
   selected pill's last position is kept here. The new screen starts its
   highlight where the old one was and glides to the new pill. Keyed by the
   pill group's name so two different pill groups never borrow each other's
   position. */
const pillMemory = new Map<string, { left: number; width: number; at: number }>();

export function rememberPill(group: string, left: number, width: number): void {
  pillMemory.set(group, { left, width, at: Date.now() });
}

export function recallPill(group: string): { left: number; width: number } | null {
  const p = pillMemory.get(group);
  return p && Date.now() - p.at < 4000 ? p : null;
}

/* ------------------------------------------------------ skeleton handoff

   The loading skeleton notes when it was on screen; the screen that replaces
   it asks once, and only fades in from the skeleton if one was actually
   shown. A warm navigation, where no skeleton ever painted, gets no
   animation at all. */
let skeletonShownAt = 0;

export function noteSkeleton(): void {
  skeletonShownAt = Date.now();
}

export function takeSkeleton(): boolean {
  const recent = skeletonShownAt > 0 && Date.now() - skeletonShownAt < 8000;
  skeletonShownAt = 0;
  return recent;
}
