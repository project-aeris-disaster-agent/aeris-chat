module.exports = {
    content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // FLOOD CONTROL day theme (same names as the dashboard and Relief).
        aeris: {
          bg: "rgb(var(--aeris-bg) / <alpha-value>)",
          surface: "rgb(var(--aeris-surface) / <alpha-value>)",
          // Opaque white panel, for surfaces that must not show what is behind.
          "panel-solid": "rgb(var(--aeris-surface) / <alpha-value>)",
          elev: "rgb(var(--aeris-elev) / <alpha-value>)",
          border: "rgb(var(--aeris-border) / <alpha-value>)",
          text: "rgb(var(--aeris-text) / <alpha-value>)",
          ink2: "rgb(var(--aeris-ink2) / <alpha-value>)",
          muted: "rgb(var(--aeris-muted) / <alpha-value>)",
          accent: "rgb(var(--aeris-accent) / <alpha-value>)",
          accent2: "rgb(var(--aeris-accent2) / <alpha-value>)",
          warn: "rgb(var(--aeris-warn) / <alpha-value>)",
          danger: "rgb(var(--aeris-danger) / <alpha-value>)",
          ok: "rgb(var(--aeris-ok) / <alpha-value>)",
          live: "rgb(var(--aeris-live) / <alpha-value>)",
          warm: "rgb(var(--aeris-warm) / <alpha-value>)",
          gold: "rgb(var(--aeris-gold) / <alpha-value>)",
          navy: "rgb(var(--aeris-navy) / <alpha-value>)",
          kicker: "rgb(var(--aeris-kicker-bg) / <alpha-value>)",
          "kicker-ink": "rgb(var(--aeris-kicker-ink) / <alpha-value>)",
          "chip-on": "rgb(var(--aeris-chip-on) / <alpha-value>)",
          rim: "rgb(var(--aeris-hover-rim) / <alpha-value>)",
          "warm-bg": "rgb(var(--aeris-warm-bg) / <alpha-value>)",
          "red-bg": "rgb(var(--aeris-red-bg) / <alpha-value>)",
          "green-bg": "rgb(var(--aeris-green-bg) / <alpha-value>)",
        },
      },
      // Same radius scale as the dashboard and Relief.
      borderRadius: {
        sm: "0.375rem",
        DEFAULT: "0.5rem",
        md: "0.625rem",
        lg: "0.875rem",
        xl: "1.125rem",
        "2xl": "1.5rem",
        "3xl": "1.75rem",
      },
      fontFamily: {
        sans: ["var(--font-nunito)", "Segoe UI", "system-ui", "-apple-system", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        panel: "var(--aeris-panel-shadow)",
        hero: "var(--aeris-hero-shadow)",
        pill: "var(--aeris-pill-shadow)",
        pop: "var(--aeris-pop-shadow)",
        cta: "var(--aeris-cta-shadow)",
        sheet: "var(--aeris-sheet-shadow)",
      },
      backgroundImage: {
        card: "var(--aeris-card-fill)",
        cta: "var(--aeris-cta-fill)",
        "cta-warm": "var(--aeris-cta-warm-fill)",
        "cta-danger": "var(--aeris-danger-fill)",
        sky: "var(--aeris-sky)",
      },
      // The shared type scale; nothing in the app goes below `chrome` (12px).
      fontSize: {
        chrome: ["0.75rem", { lineHeight: "1.25" }],
        label: ["0.8125rem", { lineHeight: "1.4" }],
        "body-sm": ["0.875rem", { lineHeight: "1.5" }],
        body: ["1rem", { lineHeight: "1.5" }],
        "body-lg": ["1.125rem", { lineHeight: "1.45" }],
      },
      // One z-index scale instead of 400…10004. SOS sits over everything:
      // its flash overlay, then the logo, then its confirm sheet, then Stop.
      zIndex: {
        chrome: "30",
        sheet: "100",
        "sheet-top": "110",
        alert: "200",
        "sos-flash": "250",
        "sos-logo": "260",
        "sos-sheet": "270",
        sos: "300",
      },
    },
  },
  plugins: [],
}

