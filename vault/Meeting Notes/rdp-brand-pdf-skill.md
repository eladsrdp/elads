# RDP Brand PDF Skill + Distribution Interface Demo

## Overview
Skill `rdp-brand-pdf` builds 1280x720 Hebrew RTL PDFs in RDP brand style (orange #F65415, Heebo, logo from rdpri.com) using HTML + headless Chrome. It is installed at `~/.claude/skills/rdp-brand-pdf/`. First use: a 7-page client demo PDF "ממשק הפצה" showing the Make side of a distribution interface (Priority → Make → carrier → back to Priority). The demo must stay generic: no carrier names, customer names, field names, URLs or tokens.

## Open Questions
- Make price for higher plans (1,000 and 5,000 shipments per month).
- Measure real cost of the single merged scenario (current numbers are estimates).
- Priority screenshots for page 6 (maybe page 4).
- Make scenario 5888203 has a plain-text Bearer token in an HTTP module header. Move it to a Make connection and rotate it.
- Website deck: who owns the URL→SKU conversion table? Policy for unidentified customer? Need an opportunity screenshot for page 7.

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

### 2026-12-16 — Playful redesign + website-to-Priority deck [shipped]
- **What was done:** Restyled the distribution deck with `fun.css` v2 (archetype A7 on RDP brand: pastel lanes, dot grid, orange squiggle under key word, stickers). Built a second 7-page deck "ממשק מהאתר לפריוריטי" from 6 Make blueprints of another client (lead form → log → customer lookup by tax id then phone → create customer/contact → task). Output in `Output/website-to-priority/`.
- **Decisions:** No client names, webhook URLs, sheet IDs, emails or tenant names in the deck. Cost figures are estimates (10–14 ops per lead; Priority API module ~300 NIS/month from a call, to verify).
- **Notes / Caveats:** Blueprint has plain-text webhook URL, hardcoded personal user login in task creation, and OData `$filter` built by string concatenation from form input. Class name `.p` is the page class: never reuse it for colors (use `pk`).
- **Related:** [[personal-design-skill]], [[make-issues-dashboard]], [[kramer-pnp-integration]]

### 2026-12-16 — Website deck v2: different direction (Dark Data) [shipped]
- **What was done:** User said the website deck looked like the distribution deck. Rebuilt it as `pages/dark.html` + `assets/dark.css` (archetype A5: dark ink, hairline borders, Secular One titles, stage columns, timeline, datasheet cards). Logo kept on a white chip.
- **Decisions:** Changed palette, fonts, shapes, skeleton and texture versus the playful decks, as the skill's variance engine requires. Old playful version kept at `pages/demo.html`.
- **Notes / Caveats:** Dark background needs the logo on a white chip (logo text is black, never recolor it).
- **Related:** [[personal-design-skill]]

### 2026-12-16 — Website deck v3: light editorial direction [shipped]
- **What was done:** User rejected the dark version ("not dark"). Rebuilt as `pages/paper.html` + `assets/paper.css` (archetype A2: warm paper, ink rules, Suez One + Assistant, orange accent). This is the final website deck; dark version kept as `pages/dark.html`, playful as `pages/demo.html`.
- **Decisions:** Light but different from the playful decks: no cards or pastels, ruled columns instead.
- **Related:** [[personal-design-skill]]

### 2026-12-17 — Website deck v4: sales opportunities + URL→SKU mapping [shipped]
- **What was done:** Rebuilt the website deck as `Output/website-to-priority/pages/opps.html` (9 pages, paper style). It opens a sales opportunity, not a task. The opportunity goes on a SKU or a SKU family, based on the page URL of the form. Page 3 says RDP gives a webhook; the website developer must put a form on each page and send the full page URL.
- **Decisions:** Webhook URL is delivered separately as a secret. Mapping uses a URL→SKU/family conversion table (exact match, then prefix, then general). Unknown customer: open on "unidentified customer" or create new (client decides). Estimates: 11–15 ops per lead; Priority API module ~300 NIS/month, to verify.
- **Notes / Caveats:** Estimates not measured. Page 7 has a placeholder for an opportunity screenshot. No client names, URLs or IDs in the deck.
- **Related:** [[personal-design-skill]], [[kramer-pnp-integration]]
