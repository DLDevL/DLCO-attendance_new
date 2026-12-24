/* ─────────────────────────────────────────────
   React setup for the .jsx pages. Browsers can't
   run JSX, so `npm run jsx` (in backend/) compiles
   them all into build/react-pages.js.
   ───────────────────────────────────────────── */
import { createElement, Fragment, createRoot } from '../vendor/react.js';

export { useState, useEffect, useRef } from '../vendor/react.js';
export default { createElement, Fragment }; // what compiled JSX calls

/**
 * Turn a loader into a page the router can mount.
 * load(render, ctx) fetches data and calls render(element) whenever the page should
 * change; it may return a stop function. If it throws, the router shows its error card.
 */
export const reactPage = (load) => async (el, ctx) => {
  const root = createRoot(el);
  let stop;
  try {
    stop = await load((element) => root.render(element), ctx);
  } catch (e) {
    root.unmount();
    throw e;
  }
  const cleanup = () => { stop?.(); root.unmount(); };
  if (ctx.isStale()) { cleanup(); return undefined; } // user navigated away while loading
  return cleanup;
};
