"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/**
 * Whether the visitor asked for reduced motion. Use this instead of
 * framer-motion's hook: that one is already true on the first client render,
 * so markup that depends on it doesn't match the server's and React discards
 * the server-rendered page. This one is false while hydrating, then updates
 * before the browser paints.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
