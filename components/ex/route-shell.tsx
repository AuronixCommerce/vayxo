"use client";
import { motion, MotionConfig } from "framer-motion";
import { usePathname } from "next/navigation";
import { useMotionPreference } from "./use-motion-preference";
import { useEffect, useRef } from "react";
import { swipeDirection } from "@/lib/swipe-navigation";
export function RouteShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const previous = useRef(path);
  const direction = swipeDirection(previous.current, path);
  useEffect(() => {
    previous.current = path;
  }, [path]);
  const appSurface =
    /^\/(home|explore|compose|messages|more|reels|vx|post|i|groups|notifications|drafts|ai|hashtag|lists)(\/|$)/.test(
      path,
    );
  useEffect(() => {
    if (!appSurface) return;
    const stopNativeMenu = (event: MouseEvent) => {
      if (!matchMedia("(pointer:coarse)").matches) return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(".vx-app-touch") &&
        !target.closest(
          "input,textarea,[contenteditable=true],[data-allow-selection]",
        )
      )
        event.preventDefault();
    };
    document.addEventListener("contextmenu", stopNativeMenu);
    return () => document.removeEventListener("contextmenu", stopNativeMenu);
  }, [appSurface]);
  const reduced = useMotionPreference();
  return (
    <MotionConfig reducedMotion={reduced ? "always" : "user"}>
      <motion.div
        key={path}
        className={appSurface ? "vx-app-touch" : undefined}
        initial={
          reduced || previous.current === path
            ? false
            : { opacity: 0.64, x: direction * 14, y: direction ? 0 : 5 }
        }
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.23, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
