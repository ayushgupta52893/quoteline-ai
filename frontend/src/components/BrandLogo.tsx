"use client";

import React from "react";
import Image from "next/image";

interface BrandLogoProps {
  variant?: "mark" | "lockup";
  size?: "xs" | "sm" | "md" | "lg";
  forceLight?: boolean;
  className?: string;
}

const SIZE_MAP = {
  mark: {
    xs: "h-6 w-7",
    sm: "h-8 w-9",
    md: "h-10 w-12",
    lg: "h-14 w-16",
  },
  lockup: {
    xs: "h-12 w-16",
    sm: "h-16 w-22",
    md: "h-24 w-32",
    lg: "h-36 w-48",
  },
} as const;

export default function BrandLogo({
  variant = "mark",
  size = "sm",
  forceLight = false,
  className = "",
}: BrandLogoProps) {
  const lightSrc = variant === "lockup" ? "/branding/logo-light.png" : "/branding/mark-light.png";
  const darkSrc = variant === "lockup" ? "/branding/logo-dark.png" : "/branding/mark-dark.png";
  const dims = SIZE_MAP[variant][size];
  const intrinsicW = variant === "lockup" ? 655 : 370;
  const intrinsicH = variant === "lockup" ? 480 : 320;

  return (
    <span
      suppressHydrationWarning
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl transition-all duration-300 ${
        forceLight
          ? "bg-[#F5F9FC] ring-1 ring-slate-200/80 shadow-2xs"
          : "bg-[#F5F9FC] ring-1 ring-slate-200/80 shadow-2xs dark:bg-[#0D152A] dark:ring-cyan-400/25 dark:shadow-[0_0_18px_rgba(34,211,238,0.16)]"
      } ${dims} ${className}`}
    >
      <Image
        src={lightSrc}
        alt="QuoteLine AI"
        width={intrinsicW}
        height={intrinsicH}
        unoptimized
        priority
        className={`h-full w-full object-contain p-0.5 ${forceLight ? "block" : "block dark:hidden"}`}
      />
      {!forceLight && (
        <Image
          src={darkSrc}
          alt="QuoteLine AI"
          width={intrinsicW}
          height={intrinsicH}
          unoptimized
          priority
          className="hidden h-full w-full object-contain p-0.5 dark:block"
        />
      )}
    </span>
  );
}
