"use client";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { usePathname } from "next/navigation";
export function RouteShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={path}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -2 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
      <motion.div
        key={`${path}-progress`}
        className="vx-progress pointer-events-none fixed left-0 top-0 z-[100] h-[2px] bg-foreground"
        initial={{ width: "0%", opacity: 1 }}
        animate={{ width: ["0%", "42%", "78%", "100%"], opacity: [1, 1, 1, 0] }}
        transition={{ duration: 0.7, times: [0, 0.25, 0.7, 1] }}
      />
    </MotionConfig>
  );
}
