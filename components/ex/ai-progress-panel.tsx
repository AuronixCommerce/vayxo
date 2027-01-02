"use client";
import { useState, useEffect } from "react";
import { AiMark } from "./ai-mark";
import { useMotionPreference } from "./use-motion-preference";
import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { progressLabel, type AiProgress } from "@/lib/ai-progress";
export function AiProgressPanel({
  steps,
  active,
}: {
  steps: AiProgress[];
  active: boolean;
}) {
  const [open, setOpen] = useState(active),
    reduced = useMotionPreference();
  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);
  if (!steps.length) return null;
  return (
    <div className="studio-progress-panel">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <AiMark className={active ? "studio-thinking" : ""} />
        {active ? "Thinking…" : "Completed steps"}
        <ChevronDown
          size={16}
          style={{
            transform: open ? "rotate(180deg)" : undefined,
            transition: reduced ? "none" : "transform .2s",
          }}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduced ? undefined : { height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <ol>
              {steps.map((step, i) => (
                <li key={`${step.stage}-${i}`}>
                  {active && i === steps.length - 1 ? (
                    <span className="studio-progress-dot" />
                  ) : (
                    <Check size={13} className="text-violet-500" />
                  )}
                  <span>{progressLabel(step)}</span>
                </li>
              ))}
            </ol>
            <p>Shows the actual steps taken to prepare your answer.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
