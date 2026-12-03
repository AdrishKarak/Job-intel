import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#F8F4E8",
        ink: "#09090B",
        lime: {
          DEFAULT: "#D2E823",
          light: "#E1F25C",
        },
        pink: {
          DEFAULT: "#FFB4D8",
          light: "#FFC5E1",
        },
        sky: {
          DEFAULT: "#9ED8FF",
          light: "#B8E3FF",
        },
        mint: {
          DEFAULT: "#D2E823",
          light: "#E1F25C",
        },
        blush: {
          DEFAULT: "#FFA8A0",
          light: "#FFBCB5",
        },
        coral: {
          DEFAULT: "#FF6B6B",
          light: "#FF9A9A",
        },
        border: "#09090B",
        background: "#F8F4E8",
        foreground: "#09090B",
      },
      fontFamily: {
        display: ["var(--font-dela)", "sans-serif"],
        dela: ["var(--font-dela)", "sans-serif"],
        sans: ["var(--font-space)", "sans-serif"],
        space: ["var(--font-space)", "sans-serif"],
        mono: ["var(--font-space-mono)", "monospace"],
      },
      boxShadow: {
        neo: "4px 4px 0px #09090B",
        "neo-sm": "2px 2px 0px #09090B",
        "neo-xs": "2px 2px 0px #09090B",
        "neo-lg": "8px 8px 0px #09090B",
      },
      borderRadius: {
        DEFAULT: "12px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "24px",
      },
    },
  },
  plugins: [],
};

export default config;
