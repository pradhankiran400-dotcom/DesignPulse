import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "-apple-system", "sans-serif"],
        display: [
          "var(--font-space-grotesk)",
          "var(--font-inter)",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "var(--font-jetbrains-mono)",
          "ui-monospace",
          "SFMono-Regular",
          "monospace",
        ],
      },
      colors: {
        stone: "#F5F3EE",
        ivory: "#FDFCFA",
        hairline: "#DCD8D0",
        carbon: "#141413",
        body: "#4A4843",
        muted: {
          DEFAULT: "#EAE6DF",
          foreground: "#7C7870",
        },
        background: "#F5F3EE",
        surface: "#FDFCFA",
        foreground: "#141413",
        border: "#DCD8D0",
        ring: "#2563EB",
        primary: {
          DEFAULT: "#141413",
          hover: "#2B2A28",
          foreground: "#FDFCFA",
        },
        royal: {
          DEFAULT: "#2563EB",
          hover: "#1D4ED8",
          soft: "#EFF6FF",
          border: "#BFDBFE",
        },
        pulse: {
          DEFAULT: "#FF5A5F",
          hover: "#E0484D",
          soft: "#FFF1F2",
          border: "#FECDD3",
          foreground: "#BE123C",
        },
        tealcrag: {
          DEFAULT: "#0D9488",
          soft: "#F0FDFA",
          border: "#99F6E4",
        },
        ambercrag: {
          DEFAULT: "#D97706",
          soft: "#FFFBEB",
          border: "#FDE68A",
        },
        accent: {
          DEFAULT: "#EFF6FF",
          foreground: "#1D4ED8",
        },
        destructive: {
          DEFAULT: "#DC2626",
          soft: "#FEF2F2",
          foreground: "#FFFFFF",
        },
      },
      borderRadius: {
        lg: "0.5rem",
        md: "0.375rem",
        sm: "0.25rem",
      },
    },
  },
  plugins: [],
};

export default config;
