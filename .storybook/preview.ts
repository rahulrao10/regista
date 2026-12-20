import type { Preview } from "@storybook/react";
import { withThemeByClassName } from "@storybook/addon-styling";

import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "../src/app/styles/app-compiled.css";

const preview: Preview = {
  parameters: {
    actions: { argTypesRegex: "^on[A-Z].*" },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
    backgrounds: {
      default: "canvas",
      values: [
        { name: "canvas", value: "var(--regista-canvas)" },
        { name: "surface", value: "var(--regista-surface)" },
        { name: "subtle", value: "var(--regista-surface-subtle)" },
        { name: "rail", value: "var(--regista-rail-bg)" },
      ],
    },
  },

  decorators: [
    // @ts-ignore
    withThemeByClassName({
      themes: {
        light: "light",
        dark: "dark",
      },
      defaultTheme: "light",
    }),
  ],
};

export default preview;
