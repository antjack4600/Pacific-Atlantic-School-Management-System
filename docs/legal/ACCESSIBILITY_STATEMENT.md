# PASMS Accessibility Statement (draft)

> Version 0.1 · 2026-12-20 · Not legal advice.

**Goal:** WCAG 2.2 level AA for the website, desktop app and mobile app.

**What has been verified (automated, 2026-12-18/19):**
- No horizontal overflow at 375 / 768 / 1280 px.
- Color contrast: 0 failures after fixes (website pages, desktop themes, mobile shell).
- All images have alt text; all form fields are labelled; heading order is valid.
- Keyboard focus styles (`:focus-visible`), skip links, landmarks and `aria-live` regions.
- Touch targets: interactive elements are at least 44 px tall (inline links in sentences
  excepted, as WCAG 2.5.8 allows).
- No motion that cannot be disabled (`prefers-reduced-motion` respected).

**Known limitations:**
- Full screen-reader testing (NVDA / VoiceOver / TalkBack) has not been done yet.
- Some content is only available in English (Burmese is supported in textbooks, not the UI).
- Pixel-level visual review is still pending.

**Feedback:** contact AntJack4600@gmail.com or the school administrator. We aim to reply within
10 school days.

**Enforcement (where applicable):** the ADA (US) and the European Accessibility Act (EU,
from 2025) may apply to schools and to this product; this statement is a good-faith summary,
not a legal certification.
