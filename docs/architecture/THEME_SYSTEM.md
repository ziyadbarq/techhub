# Theme System Documentation

## Overview

TechHub uses a **CSS-first, single-layer design system** built on **Next.js 16**, **Tailwind CSS 4**, and **shadcn/ui**:

- **Single Source of Truth**: All colors, surfaces, elevation shadows, radii, and typography tokens live in `src/app/globals.css` (`@theme`, `@theme inline`, `:root`, `.dark`). No separate `tailwind.config.ts` or TypeScript theme mirror exists.
- **OKLCH Color Space**: Perceptually uniform light and dark semantic tokens with WCAG AA contrast.
- **Unified Primitives**: All shared UI primitives live in `src/components/ui/`.
- **Centralized Status & Workflow Tones**: All badge tones and status color helpers live in `src/lib/utils/status-colors.ts`.
- **Native System Typography**: Zero external font fetches at build or runtime (`--font-sans` and `--font-mono` map to clean system sans/monospace stacks).
- **Automated Guardrails**: ESLint and `npm run check:design` enforce token discipline in `npm run validate`.

---

## Architecture

```
src/
├── app/
│   ├── globals.css                 # Single source of truth: @theme, OKLCH :root/.dark tokens, elevation utilities
│   └── layout.tsx                  # Mounts ThemeProvider (next-themes), ConfirmHost, and Toaster
├── components/
│   └── ui/                         # Unified shadcn/ui primitives (Button, Badge, Card, ConfirmDialog, NativeSelect, PillTabs, AnimatedCount, FieldLabel, ...)
└── lib/
    └── utils/
        └── status-colors.ts        # Centralized status colors, BADGE_TONE_CLASSES, STEP_TYPE_TONE, STEP_STATUS

scripts/ci/check-design-tokens.mjs  # CI guardrail blocking arbitrary hex & raw neutral palette drift
```

---

## Token Reference (`src/app/globals.css`)

### Core Semantic Surfaces & Text

| Token | Tailwind Utilities | Purpose |
| ----- | ------------------ | ------- |
| `--background` / `--foreground` | `bg-background`, `text-foreground` | Page workspace canvas and primary text |
| `--card` / `--card-foreground` | `bg-card`, `text-card-foreground`, `.surface-card` | Elevated card surfaces |
| `--popover` / `--popover-foreground` | `bg-popover`, `text-popover-foreground`, `.surface-floating` | Popovers, menus, dialogs |
| `--muted` / `--muted-foreground` | `bg-muted`, `text-muted-foreground` | Secondary surfaces, neutral pills, captions, metadata |
| `--accent` / `--accent-foreground` | `bg-accent`, `text-accent-foreground` | Hover/focus interactive states |
| `--border` / `--input` / `--ring` | `border-border`, `border-input`, `ring-ring` | Dividers, form inputs, focus rings |

### Semantic Status Tokens

| Token | Tailwind Utilities | Purpose |
| ----- | ------------------ | ------- |
| `--primary` / `--primary-foreground` | `bg-primary`, `text-primary-foreground` | Primary action buttons |
| `--secondary` / `--secondary-foreground` | `bg-secondary`, `text-secondary-foreground` | Secondary action buttons |
| `--destructive` / `--destructive-foreground` | `bg-destructive`, `text-destructive` | Errors, destructive actions |
| `--success` / `--success-foreground` | `bg-success`, `text-success` | Success states |
| `--warning` / `--warning-foreground` | `bg-warning`, `text-warning` | Warnings, cautions |
| `--info` / `--info-foreground` | `bg-info`, `text-info` | Informational accents, links |

### Barq Brand & Obsidian Chrome Tokens

| Token | Tailwind Utilities | Purpose |
| ----- | ------------------ | ------- |
| `--color-barq-yellow` (`#ffda00`) | `bg-barq-yellow`, `text-barq-yellow`, `border-barq-yellow` | Barq brand yellow |
| `--brand-accent` / `--brand-accent-foreground` | `bg-brand-accent`, `text-brand-accent-foreground` | Brand CTA fills (`<Button variant="brand">`) |
| `--brand-text` | `text-brand-text` | WCAG-AA safe brand text in light & dark mode |
| `--header` / `--header-foreground` / `--header-muted` | `bg-header`, `text-header-foreground`, `text-header-muted` | Dark obsidian chrome (header, obsidian banners, dark code blocks) |
| `--sidebar` / `--sidebar-foreground` / `--sidebar-primary` | `bg-sidebar`, `text-sidebar-foreground`, `bg-sidebar-primary` | Navigation sidebar chrome |

### Elevation Utilities

- `.surface-card`: Subtle vertical gradient + layered surface shadow.
- `.surface-interactive`: `.surface-card` with lift-on-hover transition.
- `.surface-floating`: Floating popover/dialog elevation.
- `.surface-obsidian`: Dark obsidian hero/banner surface with subtle yellow radial highlight.
- `.btn-tactile`: Tactile inset highlight + subtle press animation (applied by `ui/button.tsx`).
- `.input-recessed`: Subtle recessed inset shadow for form inputs.

### Typography

Defined in `@theme` and bound to `--font-sans` and `--font-mono` in `@theme inline`:

- **Sans (`font-sans`)**: `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Monospace (`font-mono`)**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`

Use standard Tailwind typography utilities (`text-3xl font-bold tracking-tight`, `text-sm`, `text-xs`, etc.) rather than custom `.text-h*` or `.text-caption` aliases.

---

## Component & Status Patterns

### Buttons (`@/components/ui/button`)

```tsx
import Link from "next/link";
import { Button } from "@/components/ui/button";

<Button>Primary</Button>
<Button variant="brand">Brand CTA</Button>
<Button variant="success">Approve</Button>
<Button variant="destructive">Delete</Button>
<Button variant="outline">Secondary</Button>
<Button asChild variant="ghost" size="sm">
  <Link href="/workflows/requests">Back</Link>
</Button>
```

### Badges & Status Colors (`@/components/ui/badge` & `@/lib/utils/status-colors`)

```tsx
import { Badge } from "@/components/ui/badge";
import { getStatusBadgeClasses } from "@/lib/utils/status-colors";

// Soft semantic tone variants
<Badge variant="success">Published</Badge>
<Badge variant="warning">Pending</Badge>
<Badge variant="danger">Rejected</Badge>
<Badge variant="neutral">Draft</Badge>

// Dynamic entity status mapping
<Badge className={getStatusBadgeClasses(entity.status)}>{entity.status}</Badge>
```

### Imperative Confirmation Dialogs (`@/components/ui/confirm-dialog`)

`<ConfirmHost />` is mounted once in `src/app/layout.tsx`. Trigger themed confirmations from client components with:

```tsx
import { confirm } from "@/components/ui/confirm-dialog";

const ok = await confirm({
  title: "Delete rule?",
  message: "This action cannot be undone.",
  confirmLabel: "Delete",
  danger: true,
});
```

---

## Extending the Theme

1. Add or update the CSS custom property in `src/app/globals.css` under `:root` (light mode) and `.dark` (dark mode) using OKLCH values.
2. Expose it to Tailwind utilities inside `@theme inline` (e.g. `--color-my-token: var(--my-token);`).
3. Use the generated Tailwind utility classes (`bg-my-token`, `text-my-token/80`, `border-my-token`) directly in components.

---

## Automated Guardrails

Design-system discipline is enforced automatically during `npm run validate`:

- **ESLint (`eslint.config.mjs`)**: Blocks imports from retired layers (`@/components/design`, `@/lib/theme`, `@/components/workflows/tones`).
- **Token Guard (`npm run check:design` / `scripts/ci/check-design-tokens.mjs`)**: Scans `src/**/*.{ts,tsx,css}` and fails on:
  - Arbitrary hex Tailwind utility classes (e.g. `bg-[#...]`, `text-[#...]`)
  - Raw neutral palette classes (`gray-*`, `slate-*`, `zinc-*`, `neutral-*`, `stone-*`)
  - Retired Flowbit CSS custom properties (`--color-canvas`, `--color-ink`, `--color-hairline`, `--shadow-1..4`, etc.) and `.flowbit-*` classes

## Troubleshooting

- **Colors not changing in dark mode**: Replace hardcoded colors with semantic tokens (`bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`). Dark mode is controlled via `next-themes` (`attribute="class"`) and `@custom-variant dark (&:is(.dark *));` in `src/app/globals.css`.
- **Opacity modifiers not working**: Use Tailwind CSS v4 slash syntax (`bg-barq-yellow/10`, `border-destructive/40`).
