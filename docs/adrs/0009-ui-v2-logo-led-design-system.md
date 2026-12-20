# ADR-0009 — UI v2 Logo-Led Refined Geometric Neobrutalism Design System

- Status: Accepted
- Date: 2026-12-20
- Reviewer/approval: Project Owner (approved Phase 0 & Phase 1 UI v2 plan)
- Related specifications: [UI/UX Specification](../specs/03_UI_UX_SPECIFICATION.md), [UI v2 Implementation Specification](../specs/08_UI_V2_IMPLEMENTATION_SPECIFICATION.md), [Specification Index](../specs/00_README.md)
- Supersedes: Visual design-token lock (v1 sage-green palette, Inter + JetBrains Mono UI labels, 6/10/16px radii) introduced under [ADR-0001](0001-starter-reuse-and-ui-identity.md); **preserves** ADR-0001's requirements for authorized starter reuse and distinct original product identity.

## Context

The v1 design token lock established an initial sage-green/warm-canvas palette (`#F7F7F3` / `#20332F` / `#006B5D`), `Inter` + `JetBrains Mono` typography, and `6/10/16px` radii. As Regista prepares for its comprehensive UI/UX v2 redesign—including a four-part geometric brand mark (`#203FAD` royal blue, `#6D28DB` violet, `#0BAFB6` turquoise, `#F86C50` coral) and dedicated AI planning surfaces—the product needs a sharper, logo-derived semantic colour contract, unified Space Grotesk typography, crisper geometric borders/radii, and forward-compatible semantic tokens for AI surfaces without altering backend contracts, routes, or authorization.

*(Note: Builds alongside [ADR-0008](0008-conversational-planning.md), which introduces Reggie conversational planning.)*

## Decision

Adopt **UI v2 — Refined Geometric Neobrutalism** as the normative visual foundation:

1. **Logo-led semantic colour contract:** Map royal blue (`#203FAD` light / `#8DA9FF` dark) to primary product actions, links, and active navigation; violet (`#6D28DB` light / `#B79BFF` dark) to Reggie/Planner AI surfaces (`--regista-reggie*`); turquoise (`#076C72` / `#0BAFB6` light, `#64DDE0` dark) to In Progress and graphical highlights; coral (`#9A441F` / `#F86C50` light, `#FFA98E` dark) to In Review and attention accents; cool neutral canvas (`#F7F7FB` light / `#111222` dark) and deep ink rail (`#171726`) across Light (default), Dark, and System themes. Preserve all existing `--regista-*` and legacy `--color-*` aliases and support Tailwind opacity modifiers via companion `-rgb` channel variables.
2. **Unified typography:** Self-host **Space Grotesk** (`@fontsource/space-grotesk`, weights 400, 500, 600, 700, SIL OFL) as the sole UI font family—including issue keys, story points, role pills, badges, and dates—with `tabular-nums` on all numeric/tabular data. Retain **JetBrains Mono** strictly for genuine code and Markdown literals. Remove `@fontsource/inter`.
3. **Geometric shape & elevation:** Tighten Tailwind radii in place (`0/2/4/6/8px`, `full` reserved for avatars/dots/pills), keep 1px semantic borders for standard surfaces with 2px focus rings (`--regista-focus` on canvas, `--regista-rail-focus` `#91ABFF` on dark rail), and reserve ink-tuned shadows strictly for popovers and dialogs.
4. **Architectural boundary preservation:** All UI v2 phases operate strictly on presentation, tokens, and reusable primitives without modifying `server/`, `shared/`, `src/adapters/`, routes, form payloads, or RBAC rules.

## Alternatives considered

- **Keep v1 sage-green + Inter palette:** Diverges from the four-colour geometric brand mark and provides no dedicated semantic role distinguishing AI/Planner actions from standard workspace actions.
- **Introduce a parallel CSS framework or new token prefix:** Causes split styling, duplicates Tailwind config, and violates the incremental one-screen-at-a-time redesign constraint.
- **Load Space Grotesk from an external CDN:** Adds runtime third-party network/privacy dependency and breaks offline/sandbox builds.

## Consequences

- Every existing route immediately inherits the v2 logo-led palette, Space Grotesk typography, native `color-scheme`, and crisp radii in Phase 1 with zero backend or contract changes.
- Individual screen layouts (Phases 2–20) can be redesigned incrementally on top of a single locked foundation.
- Removing `@fontsource/inter` requires updating `src/app/root.tsx`, `tailwind.config.js`, `.storybook/preview.ts`, and `src/app/stories/color-palettes.tsx` in the same PR.

## Validation / revisit trigger

Verify via `npm run check`, `npm run lint`, `npm run test:unit`, `npm run build`, `npm run build-storybook`, and Playwright visual/computed-style checks in Light and Dark themes at Desktop (`1440×900`) and Mobile (`390×844`) widths (confirming computed `Space Grotesk`, WCAG 2.2 AA contrast ratios, zero horizontal document overflow, and zero console/network errors). Revisit individual token shades only if empirical contrast testing identifies a pair below WCAG 2.2 AA thresholds.
