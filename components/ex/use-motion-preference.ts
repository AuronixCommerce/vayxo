"use client";
import { useSyncExternalStore } from "react";
function subscribe(change: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  query.addEventListener("change", change);
  return () => {
    observer.disconnect();
    query.removeEventListener("change", change);
  };
}
function snapshot() {
  return (
    document.documentElement.classList.contains("vayrox-reduce-motion") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
export function useMotionPreference() {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}
