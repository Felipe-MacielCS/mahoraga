# Mahoraga Design System

Mahoraga is a web app that tailors a person's resume to a specific job description and finds jobs that match their experience. The brand theme is **adaptation**: an eight-spoke wheel that turns one notch each time the product adapts.

**Products:** one surface, the Mahoraga web app (tailor, matches, resumes). No marketing site or mobile app yet.

**Sources:** a written brief from the founder (palette, button rule, gold-text rule, logo requirements) and one uploaded reference image of an eight-spoke wheel with round knobs. No codebase, Figma or existing screens were provided, so the components and UI kit are original proposals.

**Intentional additions:** `WheelMark`, `Logo`, `WheelLoader` (brand mark as components), `MatchScore` (core product concept: 8-segment fit meter, one segment per spoke).

## Content fundamentals
- **Voice:** a capable career coach. Direct, specific, calm. Never hype.
- **Person:** address the user as "you"; the product refers to itself as "Mahoraga", not "we" or "I". "Mahoraga adapts your resume to it."
- **Casing:** sentence case everywhere — headings, buttons, tabs. "Tailor resume", "Find matching jobs", "Save version".
- **Buttons are verbs** describing the outcome: "Tailor for this role", not "Submit" or "Go".
- **Numbers over adjectives:** "92% match · 14 of 17 keywords", "+31 from original". Show the evidence.
- **Adaptation vocabulary**, used sparingly: adapt, tailor, fit, match, version. Loader copy: "Adapting to Linear · 3/8".
- **Confirmation copy** states the consequence and the safety net: "Your base resume stays as it is."
- **No emoji. No exclamation marks.** Recruiters may see output; it must read as professional.

## Visual foundations
- **Color:** white page (#FFFFFF), warm off-white surfaces (#FBF8F1, deeper #F5F0E4) for sidebars, option panels and quiet cards. Gold #EBC05A is the brand fill (primary buttons, checked controls, score segments, active tab bar, the mark). Gold light #F7DE95 for selected tags, keyword highlights, gold badges. #8C6A1C is the only gold allowed as text (links, small accents). **Gold is never body text, and never carries white text** — text on gold is always ink #1F1A14.
- **Outlines:** dark brown #4A3B2A at 1.5px is the brand line — it outlines primary/secondary buttons, controls, raised cards, dialogs, and the mark. Hairline #E4DCCB (1px) separates content. Inputs rest at #CFC3AD and darken to the outline on focus.
- **Type:** Instrument Sans (headings 600 with −0.01/−0.02em tracking, body 400 at 16/26). IBM Plex Mono for numbers: scores, counts, dates, version labels. Captions are 12px uppercase +0.08em.
- **Spacing:** 4px base (4, 8, 12, 16, 24, 32, 48, 64, 96). Generous: page padding 40/48px, card padding 24px, 32px between page sections.
- **Radii:** 6 checkbox, 10 buttons/inputs, 14 cards, 20 dialogs, pills for tags/badges (echoing the knobs).
- **Elevation — "ledges":** flat solid offset shadows in the outline color (0 2px 0 / 0 3px 0), no blur. Only overlays (dialog, toast) add one soft blur. This keeps the UI flat like the mark.
- **Cards:** default = white + 1px hairline; raised = 1.5px outline + 3px ledge (featured info, detail panels); surface = cream, borderless (settings groups, tips); selected = gold tint + outline.
- **Hover:** secondary/ghost go to cream; primary lightens slightly (#F0CA6C); interactive cards gain the outline and a 2px ledge.
- **Press:** buttons translate down 2px and lose their ledge — a physical "click"; primary darkens to #DDAE45.
- **Focus:** 3px gold-light ring, plus outline color on fields.
- **Motion:** state changes use `--ease-turn` (cubic-bezier(.65,0,.25,1)); entrances `--ease-out`. 120ms hover, 200ms UI, 420ms "adapt". The loader turns in eight 45° clicks per 3.2s revolution. No bounces, no parallax.
- **Backgrounds:** solid only. No gradients, textures or photography in the app. Transparency only for the dialog scrim (ink at 42%). No blur effects.
- **Imagery:** none yet. If added: warm, natural light, real workplaces; no stock-photo handshakes.
- **Layout:** fixed 248px cream sidebar, content max ~1080px, left-aligned. Two-column work areas (content + 300px insight rail).

## Iconography
- **Lucide** (CDN, `lucide@0.460.0`), stroke 1.75, 18px in buttons, 20–22px standalone, colored with text color (ink or brown-600). No icons were supplied, so this is a substitution chosen for its neutral, even stroke.
- Common: wand-sparkles (tailor), briefcase (matches), file-text / file-check (resumes), upload, download, copy, bookmark, arrow-up-right (external).
- The wheel mark is the only brand graphic; it appears in the sidebar, toasts, loader and favicon. Never use it as a bullet or decoration.
- No emoji, no unicode glyphs as icons (except × in tag remove).

## Logo
Eight-spoke wheel: outer ring, eight spokes through a center hub, eight round knobs at 45° steps, gold with a 1.5-unit dark outline (viewBox 100). Two cuts: **standard** (≥32px) and **bold** (favicon/loader ≤48px — thicker ring and spokes, larger knobs). Rotate only in 45° steps. Clear space = one knob diameter. Variants: full color, mono ink, on-dark (cream outline).

## Files
- `README.md` — these rules
- `styles.css` — all tokens (fonts, colors, type, spacing, effects) and component classes (`.mh-*`)
- `screens.jsx` — every component and screen, in sections: primitives (WheelMark, WheelLoader, Button, Badge, Tag, MatchScore, Tabs, Toast), TopNav, LoginVariants (`LoginEdge` is the chosen login), TailorScreen, MatchesScreen, ResumesScreen, App
- `index.html` — open it (`npx serve design`) to click through the app. Signed out it shows the login; sign out from the top nav to see it again.
