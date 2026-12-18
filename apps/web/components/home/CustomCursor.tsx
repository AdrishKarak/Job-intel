"use client";

import React, { useEffect, useRef } from "react";

export function CustomCursor() {
  const cursorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Disable custom cursor on touch/coarse-pointer devices or reduced motion
    if (
      typeof window === "undefined" ||
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let mouseX = -100;
    let mouseY = -100;
    let currentX = -100;
    let currentY = -100;
    let isHovering = false;
    let isVisible = false;
    let rafId = 0;

    const scheduleTick = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      rafId = 0;
      const dx = mouseX - currentX;
      const dy = mouseY - currentY;
      currentX += dx * 0.2;
      currentY += dy * 0.2;

      if (cursorRef.current) {
        const scale = isHovering ? 2.5 : 1;
        cursorRef.current.style.transform = `translate3d(${currentX - 16}px, ${currentY - 16}px, 0) scale(${scale})`;
      }

      // Stop RAF loop once cursor converges to pointer position (0% idle CPU)
      if (isVisible && (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2)) {
        scheduleTick();
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (!isVisible && cursorRef.current) {
        isVisible = true;
        cursorRef.current.style.opacity = "1";
      }

      const target = e.target as HTMLElement | null;
      const nextHover = Boolean(target?.closest("a, button, [role='button'], input"));
      if (nextHover !== isHovering) {
        isHovering = nextHover;
      }
      scheduleTick();
    };

    const onMouseLeave = () => {
      isVisible = false;
      if (cursorRef.current) {
        cursorRef.current.style.opacity = "0";
      }
    };

    const onMouseEnter = () => {
      isVisible = true;
      if (cursorRef.current) {
        cursorRef.current.style.opacity = "1";
      }
      scheduleTick();
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);
    document.addEventListener("mouseenter", onMouseEnter);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("mouseenter", onMouseEnter);
    };
  }, []);

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="fixed top-0 left-0 w-8 h-8 rounded-full bg-white pointer-events-none z-[9999] transition-opacity duration-150 hidden md:block"
      style={{
        mixBlendMode: "difference",
        opacity: 0,
        transitionProperty: "opacity",
        willChange: "transform",
      }}
    />
  );
}
