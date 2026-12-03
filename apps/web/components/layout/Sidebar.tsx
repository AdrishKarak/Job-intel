"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { Home } from "lucide-react";
import { cn } from "@/lib/utils";
import { AcidLogo } from "@/components/home/AcidLogo";
import {
  CustomDashboardIcon,
  CustomJobsIcon,
  CustomProfileIcon,
  CustomMenuToggle,
} from "@/components/icons/CustomIcons";

const NAV_ITEMS = [
  {
    name: "Home",
    href: "/",
    icon: Home,
    badge: "RADAR",
  },
  {
    name: "Dashboard",
    href: "/dashboard",
    icon: CustomDashboardIcon,
    badge: "LIVE",
  },
  {
    name: "Jobs CRM",
    href: "/jobs",
    icon: CustomJobsIcon,
    badge: "SYNCED",
  },
  {
    name: "Profile",
    href: "/profile",
    icon: CustomProfileIcon,
    badge: "AI MATCH",
  },
];

interface SidebarProps {
  onClose?: () => void;
  isMobileDrawer?: boolean;
}

export function Sidebar({ onClose, isMobileDrawer = false }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useUser();

  const handleLinkClick = () => {
    if (isMobileDrawer && onClose) {
      onClose();
    }
  };

  return (
    <div className="h-full flex flex-col justify-between p-5 md:p-6 select-none bg-[#F8F4E8] text-[#09090B]">
      <div className="space-y-6 md:space-y-8">
        {/* Brand Header */}
        <div className="flex items-center justify-between">
          <Link
            href="/"
            onClick={handleLinkClick}
            className="flex items-center gap-3 group"
          >
            <AcidLogo size={38} />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display text-xl md:text-2xl tracking-tight text-[#09090B] uppercase leading-none">
                  JOBINTEL
                </span>
                <span className="text-[9px] font-mono font-bold uppercase px-2 py-0.5 bg-[#D2E823] text-[#09090B] border-2 border-[#09090B] rounded-full shadow-[2px_2px_0px_0px_#09090B]">
                  AI
                </span>
              </div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#09090B]/70 mt-1">
                AI Career Radar
              </p>
            </div>
          </Link>

          {/* Close button for mobile drawer */}
          {isMobileDrawer && onClose && (
            <button
              onClick={onClose}
              className="p-2 bg-[#F8F4E8] border-2 border-[#09090B] rounded-[10px] shadow-[2px_2px_0px_0px_#09090B] neo-shadow-press text-[#09090B] hover:bg-[#D2E823]"
              aria-label="Close navigation"
            >
              <CustomMenuToggle isOpen={true} size={18} />
            </button>
          )}
        </div>

        {/* Navigation Section */}
        <nav className="space-y-2.5">
          <div className="px-1 text-[10px] font-mono uppercase font-bold text-[#09090B]/60 tracking-widest">
            Navigation
          </div>
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={handleLinkClick}
                className={cn(
                  "group flex items-center justify-between px-3.5 py-3 border-2 border-[#09090B] rounded-[12px] text-xs md:text-sm font-bold tracking-wide",
                  isActive
                    ? "bg-[#09090B] text-[#D2E823] shadow-[4px_4px_0px_0px_#09090B]"
                    : "bg-[#F8F4E8] text-[#09090B] hover:bg-[#D2E823] shadow-[2px_2px_0px_0px_#09090B] neo-shadow-press"
                )}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "p-1.5 border-2 border-[#09090B] rounded-[8px] transition-colors",
                      isActive
                        ? "bg-[#D2E823] text-[#09090B]"
                        : "bg-[#F8F4E8] text-[#09090B] group-hover:bg-[#F8F4E8]"
                    )}
                  >
                    <Icon size={17} />
                  </span>
                  <span className="font-sans font-bold uppercase tracking-tight">
                    {item.name}
                  </span>
                </div>
                {item.badge && (
                  <span
                    className={cn(
                      "text-[9px] font-mono px-2 py-0.5 border border-[#09090B] rounded-full font-bold tracking-wider uppercase",
                      isActive
                        ? "bg-[#D2E823] text-[#09090B]"
                        : "bg-[#F8F4E8] text-[#09090B]/80"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User Section & Session Card */}
      <div className="pt-5 border-t-2 border-[#09090B] space-y-3">
        <div className="p-3 bg-[#F8F4E8] border-2 border-[#09090B] rounded-[12px] shadow-[2px_2px_0px_0px_#09090B] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserButton
              afterSignOutUrl="/sign-in"
              appearance={{
                elements: {
                  userButtonAvatarBox:
                    "w-8 h-8 rounded-[8px] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B]",
                  userButtonPopoverCard:
                    "border-2 border-[#09090B] shadow-[4px_4px_0px_0px_#09090B] rounded-[12px] bg-[#F8F4E8]",
                  userButtonPopoverActionButton:
                    "hover:bg-[#D2E823] rounded-[8px] font-bold text-xs text-[#09090B]",
                  userButtonPopoverActionButtonText: "text-[#09090B] font-bold",
                  userButtonPopoverFooter: "border-t-2 border-[#09090B]",
                },
              }}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#09090B] truncate">
                {user?.fullName ||
                  user?.primaryEmailAddress?.emailAddress ||
                  "Candidate"}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-[#D2E823] border border-[#09090B] animate-pulse" />
                <p className="text-[10px] font-mono font-bold text-[#09090B]/70 truncate">
                  Agent Active
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* System Telemetry Badge */}
        <div className="p-2.5 bg-[#09090B] text-[#F8F4E8] border-2 border-[#09090B] rounded-[10px] text-[10px] font-mono flex items-center justify-between">
          <span className="text-[#F8F4E8]/80">PIPELINE ENGINE</span>
          <span className="font-bold text-[#D2E823] flex items-center gap-1.5">
            <span className="w-2 h-2 bg-[#D2E823] rounded-full" />
            OPERATIONAL
          </span>
        </div>
      </div>
    </div>
  );
}
