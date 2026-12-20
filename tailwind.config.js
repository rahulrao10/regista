/* eslint-disable @typescript-eslint/no-var-requires */
/** @type {import('tailwindcss').Config} */
const plugin = require("tailwindcss/plugin");

const rgbVar = (name) => `rgb(var(--regista-${name}-rgb) / <alpha-value>)`;

module.exports = {
  content: ["./src/app/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    colors: {
      // Regista v2.0 Semantic Tokens (RGB-backed so Tailwind /opacity modifiers work cleanly)
      canvas: rgbVar("canvas"),
      surface: {
        DEFAULT: rgbVar("surface"),
        subtle: rgbVar("surface-subtle"),
        hover: rgbVar("surface-hover"),
      },
      rail: {
        DEFAULT: rgbVar("rail-bg"),
        fg: rgbVar("rail-fg"),
        muted: rgbVar("rail-muted"),
        active: rgbVar("rail-active"),
        border: rgbVar("rail-border"),
        focus: rgbVar("rail-focus"),
      },
      ink: rgbVar("text"),
      muted: rgbVar("text-muted"),
      line: {
        DEFAULT: rgbVar("border"),
        strong: rgbVar("border-strong"),
      },
      brand: {
        DEFAULT: rgbVar("primary"),
        hover: rgbVar("primary-hover"),
        tint: rgbVar("primary-tint"),
        on: rgbVar("on-primary"),
      },
      reggie: {
        DEFAULT: rgbVar("reggie"),
        hover: rgbVar("reggie-hover"),
        tint: rgbVar("reggie-tint"),
        on: rgbVar("on-reggie"),
      },
      focus: rgbVar("focus"),
      status: {
        todo: rgbVar("status-todo"),
        "todo-bg": rgbVar("status-todo-bg"),
        progress: rgbVar("status-in-progress"),
        "progress-bg": rgbVar("status-in-progress-bg"),
        review: rgbVar("status-in-review"),
        "review-bg": rgbVar("status-in-review-bg"),
        done: rgbVar("status-done"),
        "done-bg": rgbVar("status-done-bg"),
        closed: rgbVar("status-closed"),
        "closed-bg": rgbVar("status-closed-bg"),
      },
      danger: {
        DEFAULT: rgbVar("danger"),
        bg: rgbVar("danger-bg"),
        on: rgbVar("on-danger"),
      },
      caution: {
        DEFAULT: rgbVar("caution"),
        bg: rgbVar("caution-bg"),
      },
      success: {
        DEFAULT: rgbVar("success"),
        bg: rgbVar("success-bg"),
      },
      info: {
        DEFAULT: rgbVar("info"),
        bg: rgbVar("info-bg"),
      },
      accent: {
        teal: rgbVar("accent-teal"),
        coral: rgbVar("accent-coral"),
        on: rgbVar("on-accent"),
      },

      // Compatibility mappings for reused starter Radix primitives
      font: {
        DEFAULT: "var(--color-font)",
        brand: "var(--color-font-brand)",
        success: "var(--color-font-success)",
        info: "var(--color-font-info)",
        warning: "var(--color-font-warning)",
        danger: "var(--color-font-danger)",
        subtle: "var(--color-font-subtle)",
        subtlest: "var(--color-font-subtlest)",
        selected: "var(--color-font-brand)",
        inverse: "var(--color-font-inverse)",
        disabled: "var(--color-font-disabled)",
      },
      link: {
        DEFAULT: "var(--color-link)",
        hovered: "var(--color-link-pressed)",
        pressed: "var(--color-link-pressed)",
      },
      icon: {
        DEFAULT: "var(--color-icon)",
        brand: "var(--color-icon-brand)",
        danger: "var(--color-icon-danger)",
        selected: "var(--color-icon-selected)",
        subtle: "var(--color-icon-subtle)",
        inverse: "var(--color-icon-inverse)",
        disabled: "var(--color-icon-disabled)",
      },
      border: {
        DEFAULT: "var(--color-border)",
        bold: "var(--color-border-bold)",
        brand: "var(--color-border-brand)",
        success: "var(--color-border-success)",
        warning: "var(--color-border-warning)",
        danger: "var(--color-border-danger)",
        info: "var(--color-border-info)",
        disabled: "var(--color-border-disabled)",
        focused: "var(--color-border-focused)",
        selected: "var(--color-border-selected)",
        input: "var(--color-border-input)",
      },
      background: {
        brand: {
          subtlest: {
            DEFAULT: "var(--color-background-brand-subtlest)",
            hovered: "var(--color-background-brand-subtlest-hovered)",
            pressed: "var(--color-background-brand-subtlest-pressed)",
          },
          bold: {
            DEFAULT: "var(--color-background-brand-bold)",
            hovered: "var(--color-background-brand-bold-hovered)",
            pressed: "var(--color-background-brand-bold-pressed)",
          },
          boldest: {
            DEFAULT: "var(--color-background-brand-boldest)",
            hovered: "var(--color-background-brand-boldest)",
            pressed: "var(--color-background-brand-boldest)",
          },
        },
        neutral: {
          DEFAULT: "var(--color-background-neutral)",
          hovered: "var(--color-background-neutral-hovered)",
          pressed: "var(--color-background-neutral-pressed)",
          bold: {
            DEFAULT: "var(--color-background-neutral-bold)",
            hovered: "var(--color-background-neutral-bold)",
            pressed: "var(--color-background-neutral-bold)",
          },
        },
        selected: {
          DEFAULT: "var(--color-background-selected)",
          hovered: "var(--color-background-brand-subtlest-hovered)",
          pressed: "var(--color-background-brand-subtlest-pressed)",
        },
        disabled: "var(--color-background-disabled)",
        drop: "var(--color-background-drop)",
        input: {
          DEFAULT: "var(--color-background-input)",
          hovered: "var(--color-background-input-hovered)",
          pressed: "var(--color-background-input-pressed)",
        },
        interaction: "var(--color-background-interaction)",
      },
      elevation: {
        surface: {
          DEFAULT: "var(--color-elevation-surface)",
          hovered: "var(--color-elevation-surface-hovered)",
          pressed: "var(--color-elevation-surface-pressed)",
          raised: {
            DEFAULT: "var(--color-elevation-surface-raised)",
            hovered: "var(--color-elevation-surface-raised-hovered)",
            pressed: "var(--color-elevation-surface-raised-pressed)",
          },
          overlay: {
            DEFAULT: "var(--color-elevation-surface-overlay)",
            hovered: "var(--color-elevation-surface-overlay-hovered)",
            pressed: "var(--color-elevation-surface-overlay-pressed)",
          },
          sunken: "var(--color-elevation-surface-sunken)",
        },
      },
      white: "#FFFFFF",
      black: "#000000",
      transparent: "transparent",
    },
    fontFamily: {
      sans: [
        "'Space Grotesk'",
        "system-ui",
        "-apple-system",
        "BlinkMacSystemFont",
        "sans-serif",
      ],
      mono: [
        "'JetBrains Mono'",
        "ui-monospace",
        "SFMono-Regular",
        "Menlo",
        "monospace",
      ],
      // Compatibility aliases pointing to unified Space Grotesk
      "primary-light": ["'Space Grotesk'", "system-ui", "sans-serif"],
      primary: ["'Space Grotesk'", "system-ui", "sans-serif"],
      "primary-bold": ["'Space Grotesk'", "system-ui", "sans-serif"],
      "primary-black": ["'Space Grotesk'", "system-ui", "sans-serif"],
    },
    boxShadow: {
      none: "none",
      popover: "var(--regista-shadow-popover)",
      dialog: "var(--regista-shadow-dialog)",
      overlay: "var(--regista-shadow-popover)",
      sm: "0 1px 2px rgba(23, 23, 38, 0.08)",
    },
    borderRadius: {
      none: "0px",
      sm: "2px",
      DEFAULT: "4px",
      md: "4px",
      lg: "6px",
      xl: "8px",
      full: "9999px",
    },
    extend: {
      fontSize: {
        meta: ["0.75rem", { lineHeight: "1rem" }], // 12/16px
        table: ["0.8125rem", { lineHeight: "1.1875rem" }], // 13/19px
        body: ["0.875rem", { lineHeight: "1.3125rem" }], // 14/21px
        card: ["1rem", { lineHeight: "1.5rem" }], // 16/24px
        section: [
          "1.25rem",
          { lineHeight: "1.75rem", letterSpacing: "-0.015em" },
        ], // 20/28px
        page: [
          "2rem",
          { lineHeight: "2.5rem", letterSpacing: "-0.02em" },
        ], // 32/40px
        "2xs": ["0.75rem", "1rem"],
        xs: ["0.8125rem", "1.1875rem"],
      },
    },
  },
  plugins: [
    require("@tailwindcss/line-clamp"),
    require("tailwindcss-radix")(),
    plugin(({ addUtilities }) =>
      addUtilities({
        ".flex-center": {
          "justify-content": "center",
          "align-items": "center",
        },
        ".scrollbar-hide": {
          "-ms-overflow-style": "none",
          "scrollbar-width": "none",
          "&::-webkit-scrollbar": {
            display: "none",
          },
        },
      })
    ),
  ],
};
