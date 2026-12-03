import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { ArrowRight, ShieldCheck, Target, Layers } from "lucide-react";
import { AcidLogo } from "@/components/home/AcidLogo";
import { CustomTargetIcon } from "@/components/icons/CustomIcons";

export default function SignInPage() {
  return (
    <div className="min-h-screen bg-[#F8F4E8] text-[#09090B] flex flex-col lg:flex-row relative overflow-x-hidden">
      {/* Subtle 3% Noise Overlay */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 h-full w-full opacity-[0.03]"
      >
        <filter id="signin-noise-filter">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="4"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#signin-noise-filter)" />
      </svg>

      {/* Left Column: Platform Showcase & Value Proposition */}
      <div className="order-2 lg:order-1 lg:w-7/12 border-t-2 lg:border-t-0 lg:border-r-2 border-[#09090B] p-5 sm:p-10 lg:p-16 flex flex-col justify-between bg-[#F8F4E8] acid-dot-pattern">
        <div className="space-y-10 max-w-2xl">
          {/* Brand header */}
          <Link href="/" className="inline-flex items-center gap-3.5 group">
            <AcidLogo size={46} />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-2xl sm:text-3xl tracking-tight text-[#09090B] uppercase leading-none">
                  JOBINTEL
                </span>
                <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 bg-[#D2E823] text-[#09090B] border-2 border-[#09090B] rounded-full shadow-[2px_2px_0px_0px_#09090B]">
                  AI
                </span>
              </div>
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#09090B]/70 block mt-1">
                AI Career Radar
              </span>
            </div>
          </Link>

          {/* Hero text */}
          <div className="space-y-5 bg-[#F8F4E8]/95 p-6 sm:p-8 border-2 border-[#09090B] rounded-[24px] shadow-[8px_8px_0px_0px_#09090B]">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#D2E823] border-2 border-[#09090B] shadow-[2px_2px_0px_0px_#09090B] text-xs font-mono font-bold uppercase text-[#09090B]">
              <CustomTargetIcon size={15} className="text-[#09090B]" />
              Continuous Intelligence Engine
            </div>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl tracking-tight text-[#09090B] uppercase leading-[0.92]">
              Land roles that actually fit you.
            </h1>
            <p className="text-base text-[#09090B]/80 font-medium leading-relaxed font-sans">
              Upload your resume once. Our autonomous engine continuously scans verified company ATS boards, scores every opening against your real skills, and keeps your pipeline organized.
            </p>
          </div>

          {/* Bento Value Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-[#F8F4E8] border-2 border-[#09090B] rounded-[16px] shadow-[4px_4px_0px_0px_#09090B]">
              <div className="w-8 h-8 rounded-[10px] bg-[#D2E823] border-2 border-[#09090B] flex items-center justify-center font-mono font-bold text-xs mb-3 shadow-[2px_2px_0px_0px_#09090B]">
                01
              </div>
              <h3 className="font-display text-sm uppercase text-[#09090B] mb-1 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                Live Discovery
              </h3>
              <p className="text-xs text-[#09090B]/75 font-mono">
                Periodic sync across 100+ verified Greenhouse, Lever, Ashby & Workday boards.
              </p>
            </div>

            <div className="p-4 bg-[#09090B] text-[#F8F4E8] border-2 border-[#09090B] rounded-[16px] shadow-[4px_4px_0px_0px_#09090B]">
              <div className="w-8 h-8 rounded-[10px] bg-[#D2E823] text-[#09090B] border-2 border-[#09090B] flex items-center justify-center font-mono font-bold text-xs mb-3">
                02
              </div>
              <h3 className="font-display text-sm uppercase text-[#D2E823] mb-1 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" />
                Grounded Fit
              </h3>
              <p className="text-xs text-[#F8F4E8]/80 font-mono">
                Weighted scoring engine with exact matched & missing skill transparency.
              </p>
            </div>

            <div className="p-4 bg-[#D2E823] border-2 border-[#09090B] rounded-[16px] shadow-[4px_4px_0px_0px_#09090B]">
              <div className="w-8 h-8 rounded-[10px] bg-[#F8F4E8] border-2 border-[#09090B] flex items-center justify-center font-mono font-bold text-xs mb-3 shadow-[2px_2px_0px_0px_#09090B]">
                03
              </div>
              <h3 className="font-display text-sm uppercase text-[#09090B] mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                No Auto-Apply
              </h3>
              <p className="text-xs text-[#09090B]/80 font-mono">
                Transient resumes deleted after parsing. Strict human-in-the-loop control.
              </p>
            </div>
          </div>
        </div>

        {/* Pipeline Preview Ticker */}
        <div className="mt-10 pt-6 border-t-2 border-[#09090B] bg-[#F8F4E8]/90 px-4 py-3 rounded-[12px] border-2 flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[#09090B] uppercase">Pipeline:</span>
            <span className="px-2.5 py-0.5 border border-[#09090B] rounded-full bg-[#F8F4E8] font-bold">SAVED</span>
            <span className="px-2.5 py-0.5 border border-[#09090B] rounded-full bg-[#D2E823]/60 font-bold">APPLIED</span>
            <span className="px-2.5 py-0.5 border border-[#09090B] rounded-full bg-[#FFB4D8] font-bold">INTERVIEW</span>
            <span className="px-2.5 py-0.5 border border-[#09090B] rounded-full bg-[#D2E823] font-bold">OFFER</span>
          </div>
          <span className="text-[#09090B]/70 font-bold">Strict Per-User Partitioning</span>
        </div>
      </div>

      {/* Right Column: Framed Authentication Portal */}
      <div className="order-1 lg:order-2 lg:w-5/12 p-4 sm:p-10 lg:p-16 flex flex-col justify-center items-center bg-[#F8F4E8]">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile-only brand identifier above auth card */}
          <div className="lg:hidden flex items-center justify-center gap-2.5 pb-1">
            <AcidLogo size={34} />
            <span className="font-display text-xl uppercase tracking-tight text-[#09090B]">JOBINTEL</span>
            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 bg-[#D2E823] border border-[#09090B] rounded-full">AI</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="px-3 py-1 bg-[#D2E823] border-2 border-[#09090B] rounded-full shadow-[2px_2px_0px_0px_#09090B] text-[11px] font-mono font-bold uppercase text-[#09090B]">
              Candidate Access
            </span>
            <Link
              href="/sign-up"
              className="text-xs font-mono font-bold text-[#09090B] underline hover:bg-[#D2E823] px-2 py-1 rounded-[8px] flex items-center gap-1 transition-colors"
            >
              <span>Need an account? Sign up</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="border-2 border-[#09090B] rounded-[24px] shadow-[8px_8px_0px_0px_#09090B] bg-[#F8F4E8] p-4 sm:p-8">
            <SignIn
              forceRedirectUrl="/"
              fallbackRedirectUrl="/"
              signUpUrl="/sign-up"
              appearance={{
                elements: {
                  rootBox: "w-full",
                  cardBox: "w-full shadow-none border-none",
                  card: "w-full shadow-none border-none p-0 bg-transparent",
                  headerTitle: "font-display text-2xl uppercase tracking-tight text-[#09090B]",
                  headerSubtitle: "text-xs font-mono text-[#09090B]/70 mt-1",
                },
              }}
            />
          </div>

          <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-[#09090B]/65">
            <ShieldCheck className="w-3.5 h-3.5 text-[#09090B]" />
            <span>End-to-end user isolation & transient resume privacy.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
