import { viewHooks, zoom } from "./camera.ts";

/** The thumb stick as pushed now, [right, forward], 0 to 1 long. It walks you in the follow view. */
export const thumb: [x: number, y: number] = [0, 0];

/** How much of the picture's left is the stick's, how far the thumb goes for a full push, and when it is no tap. */
const STICK_SIDE = 0.45;
const STICK_PX = 56;
const TAP_PX = 10;

/**
 * A finger down on the left in the follow view is a stick where it landed; a drag anywhere else looks round (the
 * renderer's own). Its events go no further, so it is neither half of a pinch nor a drag of the view; a tap that
 * never moved still clicks.
 */
function bindStick(el: HTMLElement): void {
  let stick: { id: number; x: number; y: number; moved: boolean; ring: HTMLElement } | null = null;
  let endedAt = -Infinity;
  const end = (e: PointerEvent) => {
    if (stick?.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    if (stick.moved) endedAt = performance.now();
    stick.ring.remove();
    stick = null;
    thumb[0] = thumb[1] = 0;
  };
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (stick || e.pointerType !== "touch" || (viewHooks.freeYaw?.() ?? null) === null) return;
      if (e.clientX > window.innerWidth * STICK_SIDE) return;
      e.stopImmediatePropagation();
      const ring = document.createElement("div");
      ring.className = "thumb-stick";
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      ring.append(document.createElement("i"));
      document.body.append(ring);
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, ring };
    },
    true,
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (stick?.id !== e.pointerId) return;
      e.stopImmediatePropagation();
      const dx = e.clientX - stick.x;
      const dy = e.clientY - stick.y;
      const far = Math.hypot(dx, dy);
      stick.moved ||= far > TAP_PX;
      const push = stick.moved ? Math.min(1, far / STICK_PX) / (far || 1) : 0;
      thumb[0] = dx * push;
      thumb[1] = -dy * push;
      const knob = stick.ring.firstElementChild as HTMLElement;
      knob.style.transform = `translate(${thumb[0] * STICK_PX}px, ${-thumb[1] * STICK_PX}px)`;
    },
    true,
  );
  el.addEventListener("pointerup", end, true);
  el.addEventListener("pointercancel", end, true);
  el.addEventListener(
    "click",
    (e) => {
      if (performance.now() - endedAt < SETTLE_MS) e.stopImmediatePropagation();
    },
    true,
  );
}

/** How much the fingers' distance changes for one zoom step, and how far they twist for one turn of the view. */
const PINCH_STEP = 1.35;
/** Finger positions get noisy when the fingers meet or cross. */
const MIN_PINCH_PX = 16;
const TWIST_STEP = 0.7;
/** A tap that ends a gesture is not a click on the world. */
const SETTLE_MS = 350;

/**
 * Two fingers on the world: pinch to zoom, twist to turn the 3D view (the keys and the minimap's buttons do the
 * same). Without it a phone can only tap to walk.
 */
export function bindTouch(el: HTMLElement): void {
  bindStick(el);
  const fingers = new Map<number, { x: number; y: number }>();
  let last: { d: number; a: number } | null = null;
  let gestureEnd = -Infinity;

  const measure = () => {
    const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
  };

  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) last = measure();
  });
  el.addEventListener("pointermove", (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size !== 2 || !last) return;
    const now = measure();
    gestureEnd = performance.now();
    if (viewHooks.zoomBy) {
      // Distance ratios compose across events. Keep the twist origin independent of the pinch.
      const ratio = Math.max(MIN_PINCH_PX, now.d) / Math.max(MIN_PINCH_PX, last.d);
      if (ratio !== 1) viewHooks.zoomBy(Math.log(ratio) / Math.log(PINCH_STEP));
      last.d = now.d;
    } else if (now.d > last.d * PINCH_STEP || now.d < last.d / PINCH_STEP) {
      zoom(now.d > last.d ? 1 : -1);
      last = now;
      return;
    }
    // The shortest way round, not across the +-pi seam.
    const turn = Math.atan2(Math.sin(now.a - last.a), Math.cos(now.a - last.a));
    if (Math.abs(turn) > TWIST_STEP) {
      viewHooks.rotate?.(turn > 0 ? 1 : -1);
      last = now;
    }
  });
  const lift = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size === 2) last = measure();
    else if (fingers.size < 2) {
      if (last) gestureEnd = performance.now();
      last = null;
    }
  };
  el.addEventListener("pointerup", lift);
  el.addEventListener("pointercancel", lift);
  // Before the game's own click handler: lifting the fingers of a pinch must not walk anywhere.
  el.addEventListener(
    "click",
    (e) => {
      if (performance.now() - gestureEnd < SETTLE_MS) e.stopImmediatePropagation();
    },
    true,
  );
}
