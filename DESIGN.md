# SFR Stays design system

Short reference for the sfrstays.co.uk redesign and the Tigh na Beinn booking app, so the two match. Based on the preview at `/preview/` (1 January 2027). Standard: premium boutique stay, "£250k website and app". Keep the real lodge photos, the logo and the brand colours.

## 1. Type

- Family: **Jost**, self-hosted, weights 400, 500 and 600, `font-display: swap`. Fallback: "Avenir Next", "Segoe UI", sans-serif.
- No serif and no italics for headings or quotes. Reviews are set upright.
- Files: `assets/jost-latin-400-normal-q-RKOgPK.woff2`, `assets/jost-latin-500-normal-41lBe9I9.woff2`, `assets/jost-latin-600-normal-C497H-z9.woff2`.

| Role | Size | Weight | Line height | Tracking |
|---|---|---|---|---|
| Display (hero h1) | clamp(2.6rem, 7.2vw, 5.4rem) | 500 | 1.0 | -0.035em |
| H2 section title | clamp(1.9rem, 3.6vw, 3rem) | 500 | 1.08 | -0.025em |
| H3 card title | 1.15–1.3rem | 600 | 1.25 | -0.01em |
| Lede | clamp(1.05rem, 1.4vw, 1.25rem) | 400 | 1.55 | 0 |
| Body | 1.0625rem | 400 | 1.6 | 0 |
| Small / meta | 0.8–0.95rem | 400–500 | 1.5 | 0 |
| Kicker (eyebrow) | 0.78rem, uppercase | 600 | 1.2 | 0.18em |
| Feature review quote | clamp(1.7rem, 3.6vw, 3rem) | 400 | 1.18 | -0.025em |

Use `text-wrap: balance` on headings. Sentence case for headings and buttons in running copy; uppercase only for kickers and small labels.

## 2. Colour

| Token | Hex | Use |
|---|---|---|
| `--pine` | #1e3a2f | Headings, primary dark buttons, selected calendar days |
| `--pine-deep` | #12241c | Header when solid, reviews band, footer, menu sheet |
| `--pine-soft` | #2b4d3e | Hover on pine buttons |
| `--gold` | #c9a96e | Main call-to-action fill, stars, accents on dark, focus ring |
| `--gold-deep` | #6e5428 | Kickers and small gold labels on light backgrounds (passes 4.5:1) |
| `--gold-soft` | #e6d3ad | Accent words in the hero headline, captions on dark |
| `--paper` | #fbf8f3 | Page background, calendar day background |
| `--cream` / `--stone` | #f4efe6 / #f5f0e7 | Soft panels, idea cards, date boxes |
| `--ink` | #142018 | Strong body text |
| Body text | #3d4a43 | Paragraphs |
| Lines | rgba(30,58,47,.12) and rgba(30,58,47,.22) | Card borders, dividers |

Rules: gold is an accent, never body text on cream. White text on photos always sits on a dark gradient (rgba(10,22,17,.55–.85)). Text contrast at least 4.5:1.

## 3. Spacing and layout

- Base unit 4px. Scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 88, 120.
- Page gutter: clamp(18px, 4vw, 40px). Content width max 1200px.
- Section padding: clamp(64px, 9vw, 120px) top and bottom. Guide sections clamp(48px, 7vw, 88px).
- Card gaps: 12–16px on phones, 18–22px on desktop.
- Breakpoints: phone under 700px, tablet 700–999px, desktop 1000px and up. Booking two-column layout from 980px.
- Corner radius: 10px small controls, 12–16px inputs and calendar days, 24px cards and panels, 999px pills and buttons.

## 4. Buttons

All buttons are pills, minimum height 52px (44px for small), padding 0 26px, weight 600, letter spacing 0.04em. Hover lifts 1px. Focus ring: 2px gold, 3px offset.

| Style | Look | Use |
|---|---|---|
| Gold primary | gold fill, pine-deep text | One main action per view: "Check Availability & Prices", "Continue to secure payment" |
| Pine | pine fill, white text | Secondary strong action, small card actions |
| Ghost on dark | transparent, white text, white 45% border | Secondary action on photos or dark bands |
| Line | transparent, pine text, pine 22% border | Tertiary, "Map" links |
| Icon button | 44×44 circle, 1px border | WhatsApp, Instagram, menu |

Tap targets are at least 44×44px, including header icons, calendar days and carousel controls.

## 5. Cards

- **Photo card** (Explore your stay): 4:5 image, 24px radius, bottom gradient, white title 1.45rem/500, small description, gold-soft uppercase link with arrow. Image zooms to 1.035–1.04 on hover over 0.8s.
- **Magazine gallery**: asymmetric grid, 16px radius on phones and desktop, clean photos with no overlaid caption or gradient; descriptions go in image alt text, and the full-screen lightbox may show a small caption. Desktop: one large image spanning two rows, two stacked beside it, then a row of three.
- **Place card** (guide): white, 1px line, 24px radius, soft shadow. 112px square thumbnail on phones; on desktop the first card in a section becomes a wide feature with a large image.
- **Idea card**: standalone photo cards in the guide's "Ideas for your stay" section, before the section chips. Clean photo, title, one-line idea and existing text link. Phones: vertical stack with a photo on the left and text on the right. Desktop: three-column grid.
- Avoid sideways-scrolling carousels on phones; stack cards vertically instead. The guide's section chip bar may scroll sideways.
- **Review card**: on pine-deep, rgba(255,255,255,.05) fill, rgba(255,255,255,.1) border, 24px radius, gold stars, quote 1.12rem upright. One large feature quote above the cards.
- **Summary panel** (booking): white panel, 24px radius, stone date boxes with uppercase gold-deep labels, price lines, total 1.25rem/600 pine.

## 6. Navigation and booking patterns

- Header: transparent over the hero, solid pine-deep with blur after scrolling. Logo left, links centre on desktop, WhatsApp, Instagram and gold "Book direct" right. Phones: logo, WhatsApp, menu; the menu opens a full-screen pine sheet with large links and a gold booking button.
- Sticky book bar: appears after the hero on phones (full width, bottom) and as a floating pill bottom-right on desktop. Shows the price ("From £255 a night", or the chosen total), WhatsApp and the booking button. Never covers form fields: pages add bottom padding.
- Booking flow: pick arrival, pick departure, price appears instantly, details on the same screen, then secure payment. No separate Continue step and no repeated date fields.
- Motion: subtle only. Hero slow zoom, fade-up on scroll, 0.18–0.3s transitions. Respect `prefers-reduced-motion`.

## 7. Wording

Keep existing wording. In selling lines, do not mention the electric stove; factual amenity lists and photo captions may say "electric stove". Never imply a real fire.
