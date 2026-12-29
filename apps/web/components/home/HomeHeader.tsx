"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth, UserButton } from "@clerk/nextjs";
import { motion, AnimatePresence, useScroll, useSpring } from "framer-motion";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { AcidLogo } from "./AcidLogo";
import { trpc } from "@/lib/trpc/client";

const NAV_LINKS = [
  { label: "Features", href: "/#bento-grid" },
  { label: "New Drops", href: "/#new-drops" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Dashboard", href: "/dashboard" },
  { label: "Jobs CRM", href: "/jobs" },
  { label: "Profile", href: "/profile" },
];

export function HomeHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const utils = trpc.useUtils();
  const { scrollYProgress } = useScroll();

  const prefetchRouteData = (href: string) => {
    if (!isSignedIn) return;
    if (href === "/dashboard") {
      void utils.dashboard.getSummary.prefetch();
    } else if (href === "/jobs") {
      void utils.jobs.list.prefetch({
        filters: { onlyMatching: true },
        page: 1,
        limit: 20,
        sort: "newest",
      });
    } else if (href === "/profile") {
      void utils.profile.get.prefetch();
      void utils.apiKeys.get.prefetch();
    }
  };
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <>
      {/* Scroll progress indicator */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-[#D2E823] origin-left z-50 border-b border-[#09090B]"
      />

      {/* Sticky Navigation Bar with 16px margin */}
      <header className="sticky top-2 sm:top-4 z-40 mx-2 sm:mx-4 mt-2 sm:mt-4">
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
          className="max-w-[1400px] mx-auto px-3 sm:px-4 md:px-6 py-2.5 sm:py-3 bg-[#F8F4E8]/90 backdrop-blur-[24px] border-2 border-[#09090B] rounded-[12px] shadow-[4px_4px_0px_0px_#09090B] flex items-center justify-between gap-2 sm:gap-4"
        >
          {/* Left: Custom Logo + Brand Name in Dela Gothic One */}
          <Link href="/" className="flex items-center gap-2 sm:gap-3 group min-w-0">
            <AcidLogo size={34} />
            <div className="flex flex-col min-w-0">
              <span className="font-dela text-[16px] sm:text-[18px] md:text-[20px] leading-none text-[#09090B] glitch-hover truncate">
                JOBINTEL
              </span>
              <span className="font-space-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-[#09090B]/70 mt-0.5 truncate">
                AI CAREER RADAR
              </span>
            </div>
          </Link>

          {/* Center: Friendly Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-3 xl:gap-6"
          >
            {NAV_LINKS.map((item) => {
              const isActive =
                !item.href.startsWith("/#") &&
                (item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href));

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onMouseEnter={() => prefetchRouteData(item.href)}
                  onFocus={() => prefetchRouteData(item.href)}
                  className={`font-space font-bold text-[15px] px-2.5 py-1 rounded-[8px] transition-colors ${
                    isActive
                      ? "bg-[#09090B] text-[#D2E823]"
                      : "text-[#09090B] hover:bg-[#D2E823]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Action Buttons with hard-sm shadow (2px) & #D2E823 hover */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              href={isSignedIn ? "/dashboard" : "/sign-in"}
              className="hidden sm:inline-flex btn-nav-sm px-3.5 py-2 text-[13px]"
            >
              {isSignedIn ? "Dashboard" : "Sign In"}
            </Link>

            <Link
              href={isSignedIn ? "/jobs" : "/sign-up"}
              className="btn-nav-sm px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-[13px] bg-[#D2E823] whitespace-nowrap"
            >
              <span className="sm:hidden">{isSignedIn ? "CRM" : "Start"}</span>
              <span className="hidden sm:inline">{isSignedIn ? "Open CRM" : "Get Started Free"}</span>
              <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>

            {isSignedIn && (
              <div className="hidden sm:flex items-center pl-1">
                <UserButton
                  afterSignOutUrl="/sign-in"
                  appearance={{
                    elements: {
                      userButtonAvatarBox:
                        "w-9 h-9 rounded-[10px] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B]",
                    },
                  }}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden btn-nav-sm p-2"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      </header>

      {/* Mobile Full-Screen Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="fixed inset-0 z-50 bg-[#F8F4E8] text-[#09090B] p-5 sm:p-6 flex flex-col justify-between gap-6 overflow-y-auto"
          >
            <div className="flex items-center justify-between shrink-0">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3"
              >
                <AcidLogo size={36} />
                <span className="font-dela text-[19px]">JOBINTEL</span>
              </Link>
              <div className="flex items-center gap-2.5">
                {isSignedIn && (
                  <UserButton
                    afterSignOutUrl="/sign-in"
                    appearance={{
                      elements: {
                        userButtonAvatarBox:
                          "w-9 h-9 rounded-[10px] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B]",
                      },
                    }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close menu"
                  className="btn-nav-sm p-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <nav className="flex flex-col gap-3 my-auto">
              {NAV_LINKS.map((item, idx) => {
                const isActive =
                  !item.href.startsWith("/#") &&
                  (item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href));

                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center justify-between py-2.5 sm:py-3 px-4 border-2 border-[#09090B] rounded-[12px] shadow-[4px_4px_0px_0px_#09090B] font-dela text-[18px] sm:text-[22px] ${
                      isActive
                        ? "bg-[#09090B] text-[#D2E823]"
                        : "bg-[#F8F4E8] text-[#09090B] hover:bg-[#D2E823]"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="font-space-mono text-[13px]">0{idx + 1}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="space-y-3 shrink-0">
              {!isSignedIn && (
                <Link
                  href="/sign-in"
                  onClick={() => setMobileOpen(false)}
                  className="btn-acid-secondary w-full text-[15px] py-3"
                >
                  <span>Sign In</span>
                </Link>
              )}
              <Link
                href={isSignedIn ? "/dashboard" : "/sign-up"}
                onClick={() => setMobileOpen(false)}
                className="btn-acid w-full text-[15px] sm:text-[16px]"
              >
                <span>{isSignedIn ? "Open Dashboard" : "Start Free Search"}</span>
                <ArrowUpRight className="w-5 h-5" />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
