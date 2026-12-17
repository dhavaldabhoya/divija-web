# Divija Web: Design Review (nothing applied yet)

Checked on the home page at `localhost:8765`, against the UI UX Pro Max and AI Design Skills guidance. Tick what you approve; I will only change approved items.

## Strong already
- Luxury type pairing: Cormorant Garamond (headings) + Manrope (body).
- Clean white and cream palette, one H1, meta description, `lang="en"`, no horizontal scroll.

## Fixes found

| # | Issue | Evidence | Proposed fix | Approve |
|---|-------|----------|--------------|---------|
| 1 | Gold labels hard to read ("01 — PRECISION", etc.) | Contrast 1.87:1 on cream (needs 4.5:1), 10.5px | Darken to a deeper gold (about #8a6a1f) and raise to 12px | [ ] |
| 2 | Grey body text just under the limit | #6b7280 on cream = 4.41:1 (needs 4.5:1) | Change grey to #5b626e | [ ] |
| 3 | Tiny text | Trust badges ("Hallmarked", "Certified") at 10.5px | Raise to 12px | [ ] |
| 4 | 19 images have no alt text | 19 of 155 images | Add descriptive alt text | [ ] |
| 5 | Too many images load at once | 26 of 155 not lazy-loaded; page HTML about 1 MB | Add `loading="lazy"` below the fold | [ ] |
| 6 | Small tap targets | 25 links or buttons under 24px | Pad icons and links to 44px tap area | [ ] |
| 7 | Mobile not fully checked | Browser window can't go narrower than about 670px | Review on a real phone width after fixes | [ ] |

## Optional upgrades
- [ ] Port 2 to 3 React Bits-style effects (headline word reveal, sparkle on diamonds) into plain JS.
- [ ] Add the new motion to `rings.html`, `collections.html` and product pages.
- [ ] Install the two skills (`npx skills add elayadesign/ai-design-skills`, and the UI UX Pro Max plugin) for future design work.
