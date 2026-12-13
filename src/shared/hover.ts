import type { MouseEvent } from 'react';

/*
 * Hover that only follows the pointer. When the keyboard moves a selection and the list
 * scrolls under a mouse that is standing still, the browser fires mouseenter on whatever row
 * is now under it; acting on that would snap the selection back to the pointer. A hover from
 * a pointer that hasn't moved since the last key press is ignored.
 */
let lastX = -1, lastY = -1, keyed = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => { keyed = true; }, true);
  window.addEventListener('mousemove', (e) => {
    if (e.clientX !== lastX || e.clientY !== lastY) { keyed = false; lastX = e.clientX; lastY = e.clientY; }
  }, true);
}

/** Wraps a hover handler so it ignores hovers caused by the page moving under a still pointer. */
export const pointerHover = (fn?: () => void) => fn && ((e: MouseEvent) => {
  if (keyed && e.clientX === lastX && e.clientY === lastY) return;
  fn();
});
