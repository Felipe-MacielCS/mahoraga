<!--
Sync Impact Report
==================
Version change: (unversioned template) → 1.0.0
Bump rationale: Initial ratification. All placeholders replaced with project-specific content.

Modified principles (template slot → new title):
- [PRINCIPLE_1_NAME] → I. Truthful Output (NON-NEGOTIABLE)
- [PRINCIPLE_2_NAME] → II. Zero Cost
- [PRINCIPLE_3_NAME] → III. Type Safety and Validated Boundaries
- [PRINCIPLE_4_NAME] → IV. Provider Independence
- [PRINCIPLE_5_NAME] → V. Security and Privacy (NON-NEGOTIABLE)

Added sections:
- Principles VI–XI (Responsible Scraping, Spec First, Branching and Review Workflow,
  Automated Testing, Simplicity, Design Consistency) — template had 5 slots, user specified 11
- Technology and Platform Constraints (was [SECTION_2_NAME])
- Quality Gates (was [SECTION_3_NAME])
- Governance

Removed sections: none

Follow-up TODOs: none. Ratification date set to first adoption date (2026-10-26).
Note: This report is scratch material for review; remove it before committing.
-->

# Mahoraga Constitution

Mahoraga is a web app that builds tailored resumes from a user's experience, projects,
education, skills, and transcript, and finds matching jobs through web scraping. It is a
college project built by a team of two.

## Core Principles

### I. Truthful Output (NON-NEGOTIABLE)

- The app MUST NEVER invent experience, skills, metrics, dates, employers, titles, or any
  other claim about the user.
- Every generated resume bullet MUST trace back to one or more specific profile entries
  (experience, project, education, skill, or transcript record), identified by ID.
- Code MUST verify this traceability before a resume is shown or exported. A bullet that
  references no entry, a nonexistent entry, or contains numbers or dates not present in
  its source entries MUST be rejected or regenerated, never displayed.
- AI may rephrase, reorder, and select content; it MUST NOT add facts.

Rationale: A resume with fabricated content can harm the user. Trust in the output is the
product.

### II. Zero Cost

- Only free tiers are allowed: Supabase, Vercel, Gemini, Groq, and GitHub Actions.
- No feature MAY require a paid service, a paid plan upgrade, or a credit card on file.
- Features MUST stay within free-tier quotas; when a quota could be exceeded, the feature
  MUST degrade gracefully (queue, rate limit, or clear error) instead of incurring cost.

Rationale: This is a college project with no budget; any cost is a blocker.

### III. Type Safety and Validated Boundaries

- TypeScript strict mode MUST be enabled everywhere. Use of `any` and non-null assertions
  requires a justifying comment.
- All AI output and all external data (scraped pages, uploaded files, API responses,
  request bodies, environment variables) MUST be parsed with a Zod schema before use.
- Data that fails validation MUST NOT flow further into the app; the failure MUST be
  handled explicitly.

Rationale: AI and external sources are untrusted and unpredictable; validation at the
boundary keeps the rest of the code reliable.

### IV. Provider Independence

- The AI provider and model MUST be selected through environment variables.
- All AI calls MUST go through one shared interface; no feature code MAY import a
  provider SDK directly.
- Switching providers or models MUST require no code changes outside configuration and
  the provider adapters behind the shared interface.

Rationale: Free tiers change and rate limits differ; the team must be able to switch
between Gemini, Groq, or others without rewriting features.

### V. Security and Privacy (NON-NEGOTIABLE)

- Secrets (API keys, service role keys, tokens) MUST NEVER reach the browser or be
  committed to the repository. Server-only secrets MUST NOT use public env prefixes.
- Users MUST only be able to read and modify their own data, enforced at the database
  level with Supabase row level security on every table holding user data.
- Personal identifiers not needed for resume content (for example email, phone, address,
  student ID) MUST NOT be sent to AI providers.
- Test data, fixtures, and seed data MUST be fake; real personal data MUST NEVER be used.

Rationale: The app stores sensitive career and academic records; protection must not
depend on application code alone.

### VI. Responsible Scraping

- Scrapers MUST only target public job boards whose terms allow it.
- Scrapers MUST respect robots.txt, rate limit their requests, and send an honest
  User-Agent that identifies Mahoraga.
- Each scraper MUST have an automated test that runs against saved HTML fixtures, not
  live sites.

Rationale: Scraping must be legal, polite, and testable without depending on sites that
change or block traffic.

### VII. Spec First

- No feature MAY be implemented without a spec, plan, and task list in `specs/`.
- When behavior changes, the spec MUST be updated before the code.

Rationale: With two people working in parallel, the spec is the shared source of truth.

### VIII. Branching and Review Workflow

- Feature branches MUST be created from `dev` and merged back into `dev` through a pull
  request reviewed and approved by the other team member.
- `dev` MUST be merged into `main` only when stable.
- `main` MUST always be demo-ready.
- No direct commits to `main` or `dev`.

Rationale: Review catches mistakes early, and a stable `main` guarantees a working demo.

### IX. Automated Testing

- Every feature MUST include automated tests covering its acceptance criteria.
- All tests MUST pass before a pull request is merged.

Rationale: Tests are the proof that the acceptance criteria in the spec are met.

### X. Simplicity

- Prefer the simplest solution that meets the spec.
- No new dependency or service MAY be added without a stated reason in the plan.

Rationale: A small team must keep the codebase understandable and maintainable.

### XI. Design Consistency

- Screens MUST use a white background.
- The gold brand color MUST be used for the logo, buttons, and highlights, and MUST NEVER
  be used for body text.
- The eight-spoke wheel MUST be the logo and the loading indicator.
- All screens MUST follow the shared design system and meet WCAG AA contrast.

Rationale: A consistent, accessible interface looks professional and is usable by everyone.

## Technology and Platform Constraints

- Framework: Next.js (App Router) with React and TypeScript in strict mode; styling with
  Tailwind CSS. The installed Next.js version may differ from common knowledge; consult
  `node_modules/next/dist/docs/` before writing framework code (see `AGENTS.md`).
- Data and auth: Supabase (free tier) with row level security.
- Hosting: Vercel (free tier).
- AI: Gemini and/or Groq free tiers, accessed only through the shared AI interface.
- CI and scheduled jobs: GitHub Actions (free tier).
- Validation: Zod at every external boundary.
- Any addition to this stack MUST satisfy Principles II and X and be justified in the plan.

## Quality Gates

A pull request MUST NOT be merged until all of the following hold:

1. A spec, plan, and task list exist in `specs/` and match the implemented behavior.
2. Type checking, linting, and all automated tests pass in CI.
3. The other team member has reviewed and approved it.
4. The reviewer has confirmed compliance with this constitution, in particular:
   truthfulness verification for generated content, Zod validation of external data,
   RLS on new tables, no secrets or real personal data in the diff, scraper fixtures and
   rate limiting, free-tier-only services, and design-system and contrast rules.

## Governance

- This constitution supersedes all other project practices. When a conflict arises, the
  constitution wins.
- Amendments MUST be proposed through a pull request that updates this file, states the
  reason, and is approved by both team members.
- Versioning follows semantic versioning:
  - MAJOR: removal or backward-incompatible redefinition of a principle.
  - MINOR: a new principle or section, or materially expanded guidance.
  - PATCH: clarifications and wording fixes with no change in meaning.
- Every plan MUST include a Constitution Check; any violation MUST be documented with a
  justification and a simpler alternative that was rejected.
- Compliance is reviewed on every pull request as part of the Quality Gates.

**Version**: 1.0.0 | **Ratified**: 2026-10-26 | **Last Amended**: 2026-10-26
