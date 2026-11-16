# Contract: Design Tokens and Shared Components

**Build this first.** No screen may be built until `app/globals.css` contains these tokens and `components/ui/*` exists.
Source: `design/styles.css`, `design/README.md`.
Deviations (white page, AA contrast) are from [research.md §R2](../research.md).

## 1. Tailwind v4 theme (`app/globals.css`)

Default namespaces are reset, so only these tokens produce utilities.

```css
@import "tailwindcss";

@theme {
  --color-*: initial;
  --spacing-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --text-*: initial;
  --font-*: initial;
  --ease-*: initial;

  /* Color — base (design/styles.css) */
  --color-gold-100: #FCF3D9;  --color-gold-200: #F7DE95;  --color-gold-500: #EBC05A;
  --color-gold-600: #DDAE45;  --color-gold-700: #8C6A1C;
  --color-brown-100: #F1EBDF; --color-brown-200: #E4DCCB; --color-brown-300: #CFC3AD;
  --color-brown-500: #8F7E66; --color-brown-600: #6E5B45; --color-brown-800: #4A3B2A;
  --color-ink: #1F1A14; --color-white: #FFFFFF; --color-cream: #FBF8F1; --color-cream-2: #F5F0E4;
  --color-green-600: #3E7A4C; --color-green-100: #E3F0E3; --color-red-600: #B0432F; --color-red-100: #F8E3DD;
  /* Color — semantic aliases (use these in screens) */
  --color-page: var(--color-white);          /* constitution: white screens */
  --color-surface-1: var(--color-white);
  --color-surface-2: var(--color-cream);
  --color-surface-3: var(--color-cream-2);
  --color-surface-inverse: var(--color-ink);
  --color-fg-1: var(--color-ink);
  --color-fg-2: var(--color-brown-600);
  --color-fg-3: var(--color-brown-500);      /* decoration only: fails AA as text */
  --color-fg-accent: var(--color-gold-700);
  --color-fg-on-gold: var(--color-ink);
  --color-fg-inverse: var(--color-white);
  --color-brand: var(--color-gold-500);
  --color-brand-hover: #F0CA6C;              /* design/styles.css .mh-btn--primary:hover */
  --color-brand-pressed: var(--color-gold-600);
  --color-brand-light: var(--color-gold-200);
  --color-brand-tint: var(--color-gold-100);
  --color-outline: var(--color-brown-800);
  --color-border-subtle: var(--color-brown-200);
  --color-border-input: var(--color-brown-500); /* AA override of brown-300 */
  --color-success-fg: var(--color-green-600); --color-success-bg: var(--color-green-100);
  --color-danger-fg: var(--color-red-600);    --color-danger-bg: var(--color-red-100);
  --color-scrim: rgb(31 26 20 / 0.42);

  /* Spacing (design/styles.css) — p-5 = 24px, as in the design */
  --spacing-0: 0px;
  --spacing-1: 4px;  --spacing-2: 8px;  --spacing-3: 12px; --spacing-4: 16px;
  --spacing-5: 24px; --spacing-6: 32px; --spacing-7: 48px; --spacing-8: 64px; --spacing-9: 96px;
  --spacing-sidebar: 248px; --container-content: 1120px; --container-reading: 680px;
  --container-form: 360px;   /* LoginForm maxWidth */
  /* Component sizes from design/styles.css / ui kit (named, so the 1–9 scale keeps the design's meaning) */
  --spacing-control-sm: 32px;  /* .mh-btn--sm, icon button sm */
  --spacing-control: 40px;     /* .mh-btn */
  --spacing-field: 44px;       /* .mh-input */
  --spacing-control-lg: 48px;  /* .mh-btn--lg */
  --spacing-header: 72px;      /* TopNav height */
  --spacing-main-fill: calc(100dvh - var(--spacing-header) - var(--spacing-6) - var(--spacing-6)); /* below TopNav, minus pt-6 and a 32px bottom gap (the page adds -mb-6); jobs page panes (feature 004) */
  --spacing-btn-x: 18px;       /* .mh-btn horizontal padding */
  --spacing-field-x: 14px;     /* .mh-input horizontal padding */
  --spacing-watermark: 760px;  /* LoginEdge cropped wheel */
  --spacing-press: 2px;        /* button press offset (translate-y) */
  --spacing-icon: 18px;        /* icons inside buttons (.mh-btn svg) */

  /* Radii */
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px; --radius-xl: 20px; --radius-pill: 999px;
  --radius-btn-sm: 8px;  /* .mh-btn--sm */
  --radius-toast: 12px;  /* .mh-toast */

  /* Typography (design/styles.css); families come from next/font variables */
  --font-sans: var(--font-instrument-sans), 'Helvetica Neue', Helvetica, Arial, sans-serif;
  --font-mono: var(--font-plex-mono), ui-monospace, Menlo, monospace;
  --text-display: 56px; --text-display--line-height: 60px; --text-display--font-weight: 600; --text-display--letter-spacing: -0.02em;
  --text-h1: 40px;   --text-h1--line-height: 48px; --text-h1--font-weight: 600; --text-h1--letter-spacing: -0.02em; /* LoginEdge uses tracking-display */
  --text-h2: 28px;   --text-h2--line-height: 36px; --text-h2--font-weight: 600; --text-h2--letter-spacing: -0.01em;
  --text-h3: 20px;   --text-h3--line-height: 28px; --text-h3--font-weight: 600; --text-h3--letter-spacing: -0.01em;
  --text-body-lg: 18px; --text-body-lg--line-height: 28px;
  --text-body: 16px; --text-body--line-height: 26px;
  --text-small: 14px; --text-small--line-height: 22px;
  --text-label: 14px; --text-label--line-height: 20px; --text-label--font-weight: 600;
  --text-caption: 12px; --text-caption--line-height: 16px; --text-caption--font-weight: 600; --text-caption--letter-spacing: 0.08em;
  --text-mono: 13px; --text-mono--line-height: 20px;
  --text-button: 15px; --text-button--line-height: 1; --text-button--font-weight: 600;
  --text-wordmark: 17px; --text-wordmark--line-height: 1; --text-wordmark--font-weight: 700; --text-wordmark--letter-spacing: -0.02em;
  --text-fine: 12px; --text-fine--line-height: 18px;  /* LoginEdge footer note */

  /* Effects (design/styles.css) */
  --shadow-ledge-sm: 0 2px 0 var(--color-brown-800);
  --shadow-ledge-md: 0 3px 0 var(--color-brown-800);
  --shadow-ledge-lg: 0 4px 0 var(--color-brown-800);
  --shadow-overlay: 0 4px 0 var(--color-brown-800), 0 24px 48px rgb(31 26 20 / 0.16);
  --shadow-toast: 0 12px 32px rgb(31 26 20 / 0.22);
  --shadow-focus: 0 0 0 3px var(--color-gold-200);
  --ease-turn: cubic-bezier(0.65, 0, 0.25, 1);
  --ease-out: cubic-bezier(0.2, 0.7, 0.2, 1);
  --animate-wheel-step: wheel-step 3.2s var(--ease-turn) infinite;
  --animate-wheel-slow: wheel-step 19.2s var(--ease-turn) infinite;  /* LoginEdge watermark */
}
```

The `@keyframes wheel-step` (eight 45° steps), the `--border-w: 1.5px` and `--border-hair: 1px` widths (use `border-[length:var(--border-w)]` only inside `components/ui`), the duration values 120/200/420ms, and the `prefers-reduced-motion` rule are copied from `components.css` into `globals.css`.

## 2. Usage rules (enforced by `tests/unit/token-guard.test.ts`)

- In `app/**` and `components/auth/**`: no arbitrary values (`[...]`), no hex, rgb or hsl literals, and no `style={{…}}` with color, spacing or font values. Screens use the semantic utilities (`bg-page`, `text-fg-2`, `p-5`, `text-h1`, `shadow-ledge-sm`, …) and the shared components.
- `components/ui/**` may use the `var(--border-w)` arbitrary value for the 1.5px outline. Nothing else.
- Gold (`brand`, `gold-*`) never on body text. `fg-accent` (#8C6A1C) is the only gold text color (links). Text on gold is always `fg-on-gold`.
- `fg-3` is never used for text.

## 3. Shared components (`components/ui`)

Each one mirrors the `design/screens.jsx (primitives)` of the same name and its `.mh-*` rules.

| Component | Props | Design reference |
|-----------|-------|------------------|
| `Button` | `variant: 'primary' \| 'secondary' \| 'ghost' \| 'danger'` (default primary), `size?: 'sm' \| 'lg'`, `block?`, `icon?`, `iconRight?`, `loading?`, native button props | `.mh-btn*`: 40px tall (sm 32, lg 48), radius-md, 1.5px outline, ledge-sm; press translates down 2px and drops the ledge; focus = ledge + focus ring |
| `IconButton` | `icon`, `label` (required, becomes aria-label and title), `variant` (default ghost), `size` | `.mh-icon-btn` |
| `TextField` | `label`, `name`, `type`, `error?`, `hint?`, `labelAside?` (for "Forgot password?"), native input props | `.mh-field`, `.mh-label`, `.mh-input` (44px, radius-md), `.mh-error`, `aria-invalid` |
| `FormMessage` | `tone: 'error' \| 'info'`, `children` | `.mh-error` / `.mh-hint`, `role="alert"` for errors |
| `Divider` | `label?` ("or") | LoginForm divider: caption, uppercase, hairline rules |
| `WheelMark` | `size`, `bold?`, `variant: 'color' \| 'mono-dark' \| 'on-dark'` | `WheelMark.jsx` geometry and `assets/_geometry.json` |
| `WheelLoader` | `size`, `label` (sr-only status text) | `WheelLoader.jsx`, `role="status"`, step animation |
| `Logo` | `size?` | Mark (26px) + "Mahoraga" wordmark, as in TopNav and LoginEdge |
| `Toast` | `children`, `onDismiss?` | `.mh-toast`: inverse surface, wheel mark in cream outline |

Icons: `lucide-react`, stroke 1.75, 18px in buttons.

## 4. Screen composition (exact layout targets)

- **Landing (`/`)**, from `LoginEdge`: full height on `bg-page`. Horizontal padding `clamp(24px, 8vw, 120px)` (implemented as `px-5 md:px-8 lg:px-9`, the nearest tokens), `py-6`. Logo top-left. Cropped 760px wheel watermark on the right edge, opacity 0.3, slow step animation, hidden from screen readers. A vertically centered column, `max-w-form`, `gap-6`: a mono `fg-accent` eyebrow ("01 / sign in" or "01 / create account"), an `h1` ("Welcome back." / "Start adapting."), then the form (`gap-5` = 24px; the design uses 20px, see note). Footer note `text-fine text-fg-2`.
- **Form**: secondary large block button "Continue with Google", Divider "or", Email field, Password field with "Forgot password?" link (sign-in mode only), error message, primary large block button "Sign in" / "Create account", toggle line "New to Mahoraga? Create an account" / "Already have an account? Sign in".
- **Busy state**: `WheelLoader` 64px + mono status text ("Signing you in…", "Creating your account…", "Connecting to Google…").
- **Signed-in shell**, from `TopNav`: 72px header on `surface-2`, Logo, (nav items arrive with later features), right side shows the user's email in `text-small text-fg-2` and the IconButton `log-out` "Sign out". Main area on `bg-page`, padding `pt-6 pb-8`, `max-w-content`.
- **Reset pages**: the same frame as the landing page (logo, watermark, form column) for visual consistency, since the design has no reset screen.

> **Note on off-scale values in the design**: the design uses a few raw values that aren't on its own scale (form gap 20px, logo gap 10px, header gap 40px). Implementation uses the nearest token (24, 8 or 12, 48) and does not add one-off tokens. If pixel-exact matching matters, add these as named tokens here first; never as arbitrary values.
