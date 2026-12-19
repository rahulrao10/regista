/* eslint-disable @typescript-eslint/no-var-requires */
/** @type {import('tailwindcss').Config} */
const plugin = require("tailwindcss/plugin");

module.exports = {
  content: ["./src/app/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    colors: {
      // Regista v1.0 Semantic Tokens
      canvas: "var(--regista-canvas)",
      surface: {
        DEFAULT: "var(--regista-surface)",
        subtle: "var(--regista-surface-subtle)",
        hover: "var(--regista-surface-hover)",
      },
      rail: {
        DEFAULT: "var(--regista-rail-bg)",
        fg: "var(--regista-rail-fg)",
        muted: "var(--regista-rail-muted)",
        active: "var(--regista-rail-active)",
        border: "var(--regista-rail-border)",
      },
      ink: "var(--regista-text)",
      muted: "var(--regista-text-muted)",
      line: {
        DEFAULT: "var(--regista-border)",
        strong: "var(--regista-border-strong)",
      },
      brand: {
        DEFAULT: "var(--regista-primary)",
        hover: "var(--regista-primary-hover)",
        tint: "var(--regista-primary-tint)",
        on: "var(--regista-on-primary)",
      },
      focus: "var(--regista-focus)",
      status: {
        todo: "var(--regista-status-todo)",
        "todo-bg": "var(--regista-status-todo-bg)",
        progress: "var(--regista-status-in-progress)",
        "progress-bg": "var(--regista-status-in-progress-bg)",
        review: "var(--regista-status-in-review)",
        "review-bg": "var(--regista-status-in-review-bg)",
        done: "var(--regista-status-done)",
        "done-bg": "var(--regista-status-done-bg)",
        closed: "var(--regista-status-closed)",
        "closed-bg": "var(--regista-status-closed-bg)",
      },
      danger: {
        DEFAULT: "var(--regista-danger)",
        bg: "var(--regista-danger-bg)",
      },
      caution: {
        DEFAULT: "var(--regista-caution)",
        bg: "var(--regista-caution-bg)",
      },
      success: {
        DEFAULT: "var(--regista-success)",
        bg: "var(--regista-success-bg)",
      },
      info: {
        DEFAULT: "var(--regista-info)",
        bg: "var(--regista-info-bg)",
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
      sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      mono: ["'JetBrains Mono'", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      // Compatibility aliases
      "primary-light": ["Inter", "system-ui", "sans-serif"],
      primary: ["Inter", "system-ui", "sans-serif"],
      "primary-bold": ["Inter", "system-ui", "sans-serif"],
      "primary-black": ["Inter", "system-ui", "sans-serif"],
    },
    boxShadow: {
      none: "none",
      popover: "var(--regista-shadow-popover)",
      dialog: "var(--regista-shadow-dialog)",
      overlay: "var(--regista-shadow-popover)",
      sm: "0 1px 2px rgba(32, 44, 43, 0.06)",
    },
    borderRadius: {
      none: "0px",
      sm: "4px",
      DEFAULT: "6px",
      md: "6px",
      lg: "10px",
      xl: "16px",
      full: "9999px",
    },
    extend: {
      fontSize: {
        meta: ["0.75rem", { lineHeight: "1.35" }], // 12px
        table: ["0.8125rem", { lineHeight: "1.4" }], // 13px
        body: ["0.875rem", { lineHeight: "1.5" }], // 14px
        section: ["1.0625rem", { lineHeight: "1.35" }], // 17px
        page: ["1.625rem", { lineHeight: "1.25", letterSpacing: "-0.02em" }], // 26px
        "2xs": ["0.75rem", "1rem"],
        xs: ["0.8125rem", "1rem"],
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
