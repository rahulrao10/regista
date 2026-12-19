/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  extends: [
    "@remix-run/eslint-config",
    "@remix-run/eslint-config/node",
    "eslint:recommended",
    "plugin:react/recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:storybook/recommended",
  ],
  rules: {
    "react/react-in-jsx-scope": "off",
    "@typescript-eslint/consistent-type-imports": "off",
  },
  overrides: [
    {
      files: ["src/app/routes/w.*.tsx", "src/app/routes/w.*/**/*.tsx", "src/app/routes/sign-in.tsx", "src/app/ui/regista/**/*.{ts,tsx}"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: ["@prisma/*", "@infrastructure/*", "**/infrastructure/db/*"],
          },
        ],
      },
    },
  ],
};
