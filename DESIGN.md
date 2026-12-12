---
name: Nexus Decision Platform
description: Persian-first decision operations for BNPL providers, with a separate applicant journey.
colors:
  ink: "#172e4b"
  ink-soft: "#415a74"
  muted: "#5e7187"
  line: "#d6e0e9"
  line-strong: "#bac9d7"
  ground: "#f4f7fa"
  surface: "#ffffff"
  surface-soft: "#edf2f6"
  navy: "#173b66"
  navy-deep: "#122f52"
  teal: "#168078"
  teal-dark: "#0e655e"
  teal-pale: "#e5f3f1"
  amber: "#80580c"
  amber-pale: "#fbf3dd"
  red: "#a63d34"
  red-pale: "#faeae8"
typography:
  display:
    fontFamily: 'Tahoma, "Segoe UI", Arial, sans-serif'
    fontSize: "clamp(24px, 4vw, 32px)"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: 'Tahoma, "Segoe UI", Arial, sans-serif'
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: 'Tahoma, "Segoe UI", Arial, sans-serif'
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.5
  data:
    fontFamily: 'Tahoma, "Segoe UI", Arial, sans-serif'
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.5
rounded:
  sm: "4px"
  md: "5px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.teal-dark}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "40px"
  field-text:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    height: "42px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "20px"
  status-chip:
    backgroundColor: "{colors.surface-soft}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.sm}"
    padding: "4px 9px"
  active-navigation:
    backgroundColor: "{colors.teal-dark}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "8px 11px"
  decision-route:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "12px"
---

# Design System: Nexus Decision Platform

## Overview

**Creative North Star: "Decision Route"**

Nexus is an operational workspace, not a marketing dashboard. Cool light surfaces, a deep navy frame, and restrained status colors make dense decision evidence readable without turning every metric into an alert. Persian-first typography and right-to-left composition are the default; familiar forms, tables, filters, and charts keep provider work predictable.

The signature route makes a decision's progress and evidence legible as a sequence. Provider operations and the applicant experience share a visual language but remain separate products: the provider sees model, policy, and audit evidence; the applicant sees a concise, clearly simulated journey and plain-language next steps.

**Key Characteristics:**
- Cool, low-glare surfaces with crisp borders and restrained elevation.
- Navy anchors navigation; teal, amber, and red communicate distinct states.
- Dense provider data stays structured; applicant forms remain focused and mobile-ready.
- Persian-first, right-to-left layouts with explicit sample and simulation labels.

## Colors

The palette is cool and evidence-led. Navy establishes workspace structure, teal marks actions and completed states, and amber/red are reserved for review and decline signals.

### Primary
- **Workspace Navy** (#173b66): Provider navigation and core product framing.
- **Decision Teal** (#168078): Active navigation, completed route nodes, and progress.

### Secondary
- **Action Teal** (#0e655e): Primary actions and high-emphasis interactive states.

### Tertiary
- **Review Amber** (#80580c): Review states and simulation notices.
- **Decline Red** (#a63d34): Declined outcomes and errors only.

### Neutral
- **Deep Ink** (#172e4b): Main text and headings.
- **Soft Ink** (#415a74): Supporting text and secondary labels.
- **Muted Slate** (#5e7187): Lower-emphasis text and chart labels.
- **Cool Ground** (#f4f7fa): App background.
- **White Surface** (#ffffff): Panels, forms, and primary controls.
- **Soft Surface** (#edf2f6): Secondary fills and neutral badges.
- **Fine Line** (#d6e0e9): Panel borders and dividers.
- **Strong Line** (#bac9d7): Input and control borders.

### Named Rules
**The Evidence-First Rule.** Color marks state or action; it never substitutes for a decision reason, label, or evidence.

## Typography

- **Display Font:** Tahoma (with Segoe UI, Arial, sans-serif fallbacks)
- **Body Font:** Tahoma (with Segoe UI, Arial, sans-serif fallbacks)
- **Label/Mono Font:** The same system stack; numeric data uses tabular figures where appropriate.

**Character:** A crisp system stack keeps Persian script dependable across environments. Strong weight and clear size steps provide hierarchy; restrained labels support scanning without competing with values.

### Hierarchy
- **Display** (700, `clamp(24px, 4vw, 32px)`, 1.3): Page and applicant headings.
- **Headline** (700, 22–28px, 1.3): Provider page titles and primary section headings.
- **Title** (700, 15–19px, 1.4): Panel titles and compact subheads.
- **Body** (400, 15px, 1.65): Explanations, form guidance, and paragraphs.
- **Label** (600, 12px, 1.5): Controls, navigation, status labels, and metadata.
- **Data** (500, 12px, 1.5): Tables and compact numeric values; use tabular figures for measurements.

### Named Rules
**The Legible Label Rule.** Keep content-bearing interface labels at 11px or larger; use 12px as the default compact size.

## Layout

Use RTL as the document and layout direction. The provider workspace pairs a fixed right-side navigation rail with a flexible content column; at tablet widths the rail becomes a horizontal navigation area, and at narrow mobile widths it becomes a compact grid. The provider content is capped at 1500px. The applicant journey has its own centered, 720px maximum-width shell and never exposes provider navigation.

The base rhythm uses 4px increments, with 8–16px for tight groups and 19–29px between major sections. Forms use two columns when space permits, with consent, privacy notes, and primary actions spanning the full row. At 320px the page remains usable without horizontal document overflow; tables may scroll within their own container.

## Elevation & Depth

Depth is mostly tonal: white panels sit on a cool ground and use a thin border to define edges. A single soft shadow adds separation to applicant panels; it is not repeated on every dashboard section.

### Shadow Vocabulary
- **Applicant Panel** (`0 8px 22px rgba(23, 46, 75, 0.07)`): Separate the focused applicant form and result from the background.

### Named Rules
**The Quiet Surface Rule.** Keep provider panels flat by default; reserve the soft shadow for the applicant task surface.

## Shapes

Controls and status badges use compact 4px corners; panels use 5px corners. Borders are crisp and complete rather than decorative one-sided bars. Route nodes are circular because their geometry carries sequence and completion meaning. Inputs have a neutral border at rest and a visible teal focus treatment.

## Components

### Buttons
- **Shape:** Compact 4px corners.
- **Primary:** Deep teal with white text, 8px 14px padding, and a 40px minimum height.
- **Hover / Focus:** Darken the teal on hover; retain the shared high-visibility focus outline.
- **Secondary / Preview:** White surface, navy text, and a strong neutral border.

### Chips
- **Style:** Compact neutral fill and border; outcome chips use teal, amber, or red with matching pale fills.
- **State:** Pair every color with readable text; do not make color the only status cue.

### Cards / Containers
- **Corner Style:** 5px panels, 4px controls.
- **Background:** White panels on the cool ground; soft neutral fills for secondary groups.
- **Shadow Strategy:** Mostly flat; use the applicant panel shadow only where focused task separation helps.
- **Border:** Full 1px neutral outline.
- **Internal Padding:** 18–28px for primary panels; 12–16px for compact groups.

### Inputs / Fields
- **Style:** White fill, neutral 1px border, 4px corners, and right-aligned Persian labels.
- **Focus:** Teal border and a visible 2px focus treatment.
- **Error / Disabled:** Use clear inline error text and a restrained red fill; disabled controls remain visibly disabled.

### Navigation
- **Provider:** Navy right rail on desktop; horizontal and then grid-based navigation at narrower widths. Active items use teal fill, border, and stronger text.
- **Applicant:** Separate navy header with a clear link back to the provider workspace.

### Decision Route
- A thin sequence line and circular nodes show current, completed, and upcoming stages. Always pair nodes with stage labels; selected decision views distinguish model output, policy, input evidence, and audit state instead of collapsing them into one score.

## Do's and Don'ts

### Do:
- **Do** keep Persian-first content and RTL layout consistent across both product experiences.
- **Do** label synthetic values, simulated consent/OTP, and unavailable integrations plainly.
- **Do** distinguish model reasons, policy outcomes, and human-review evidence.
- **Do** preserve keyboard focus visibility and reduced-motion behavior.

### Don't:
- **Don't** imply synthetic queue or portfolio data is live customer performance.
- **Don't** imply that applicant identity, SMS, credit-bureau, or purchase-history checks are connected.
- **Don't** use color alone to communicate a decision state.
- **Don't** merge applicant-facing content with provider risk and audit controls.
