"use client";

import React, { useEffect, useState } from "react";
import BrandLogo from "@/components/BrandLogo";

interface SplashIntroProps {
  visible: boolean;
  onComplete: () => void;
}

export default function SplashIntro({ visible, onComplete }: SplashIntroProps) {
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!visible) {
      setClosing(false);
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const fadeTimer = setTimeout(() => setClosing(true), reducedMotion ? 350 : 1150);
    const doneTimer = setTimeout(() => onComplete(), reducedMotion ? 550 : 1500);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setClosing(true);
        setTimeout(() => onComplete(), 180);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [visible, onComplete]);

  if (!visible) return null;

  const dismissNow = () => {
    setClosing(true);
    setTimeout(() => onComplete(), 180);
  };

  return (
    <div
      role="status"
      aria-label="QuoteLine AI starting"
      onClick={dismissNow}
      className={`fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-slate-100/65 backdrop-blur-[18px] transition-opacity duration-350 dark:bg-slate-950/75 ${
        closing ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute h-80 w-80 rounded-full bg-blue-400/20 blur-3xl dark:bg-cyan-500/15" />

      {/* Frosted Glass Splash Card */}
      <div
        className={`relative overflow-hidden rounded-3xl border border-white/75 bg-white/70 px-10 py-8 text-center shadow-[0_20px_60px_-15px_rgba(15,23,42,0.18)] backdrop-blur-xl transition-all duration-500 dark:border-cyan-400/20 dark:bg-slate-900/70 dark:shadow-[0_20px_60px_-15px_rgba(6,182,212,0.22)] ${
          closing ? "scale-95 opacity-0" : "animate-splash-in"
        }`}
      >
        {/* Subtle Glass Shimmer Sweep */}
        <div className="pointer-events-none absolute inset-0 -translate-x-full animate-splash-shimmer bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-cyan-300/10" />

        <div className="relative z-10 flex flex-col items-center">
          <BrandLogo variant="lockup" size="lg" className="rounded-2xl" />
          <div className="mt-4 text-xs font-semibold tracking-[0.18em] text-slate-500 uppercase dark:text-cyan-200/80">
            Agentic RFQ &amp; Proposal Engineering Studio
          </div>
          <div className="mt-4 h-1 w-32 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
            <div className="h-full w-full origin-left animate-splash-progress rounded-full bg-gradient-to-r from-blue-600 to-cyan-500" />
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              dismissNow();
            }}
            className="mt-3 rounded-full px-3 py-1 text-[10px] font-medium text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            Click or press Esc to skip
          </button>
        </div>
      </div>
    </div>
  );
}
