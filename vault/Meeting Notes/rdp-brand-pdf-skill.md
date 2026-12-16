# RDP Brand PDF Skill + Distribution Interface Demo

## Overview
Skill `rdp-brand-pdf` builds 1280x720 Hebrew RTL PDFs in RDP brand style (orange #F65415, Heebo, logo from rdpri.com) using HTML + headless Chrome. It is installed at `~/.claude/skills/rdp-brand-pdf/`. First use: a 7-page client demo PDF "ממשק הפצה" showing the Make side of a distribution interface (Priority → Make → carrier → back to Priority). The demo must stay generic: no carrier names, customer names, field names, URLs or tokens.

## Open Questions
- Make price for higher plans (1,000 and 5,000 shipments per month).
- Measure real cost of the single merged scenario (current numbers are estimates).
- Priority screenshots for page 6 (maybe page 4).
- Make scenario 5888203 has a plain-text Bearer token in an HTTP module header. Move it to a Make connection and rotate it.

## Session Log

### 2026-12-16 — Install skill from handoff zip [shipped]
- **What was done:** Extracted `rdp-handoff.zip` (HANDOFF.md, skill, last PDF). Copied the skill to `~/.claude/skills/rdp-brand-pdf/`. Changed `build_pdf.sh` to find Chrome on Windows and to work without `pdfinfo`. Built the example HTML to PDF as a test (works).
- **Decisions:** Skill installed globally (user request). Script change kept small and backward compatible.
- **Notes / Caveats:** `pdftoppm` is not installed, so PDF pages cannot be rendered to images here. Page checks need another method.
- **Related:** [[kramer-pnp-integration]], [[skills-dev]]

### 2026-12-16 — Demo PDF v2: 6 pages, Rubik, single-interface cost [shipped]
- **What was done:** Removed the "what goes out and what comes back" page. Switched fonts to Rubik (from personal-design assets, OFL) through `assets/fun.css`. Merged cost rows into one scenario. Files in `Output/distribution-demo/`.
- **Decisions:** Cost is an estimate: about 12 ops / 10 credits per shipment creation, 20–22 ops / 18–20 credits total per shipment. User approved it. Screenshots page (page 6) stays empty until user sends images.
- **Notes / Caveats:** Estimate not measured in a real run. Page checks done with Chrome headless screenshots (pages 1, 2, 5 checked; 3, 4, 6 not).
- **Related:** [[personal-design-skill]], [[kramer-pnp-integration]]
