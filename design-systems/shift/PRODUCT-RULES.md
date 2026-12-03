# Product screen rules

Rules for every FairShift product screen (the employer prototype in `app/app`: setup, dashboard, team, roster, statements, worker pages, staff console). They come from Ivan's review comments on the prototype, so they override the marketing-led defaults in `DESIGN.md` where the two differ. Follow them on every new screen and workflow, and check a screen against them before calling it done.

## Structure: no long pages

1. **Split by tabs, not by scrolling.** When a screen holds more than one kind of content or more than one set of actions, give each its own tab, the way the dashboard has Needs you, All records, Roster and Statements. A page that only scrolls through section after section is wrong. This applies inside sheets and panels too: a person's panel or a settings screen with status, history and actions gets tabs.
2. **Tabs look like the dashboard's.** Icon on the left in a small tinted tile (`--paper-2`, icon turns blue when active), label, then a count chip set close to the label. The selected indicator is blue, never black. On phones the tab bar scrolls sideways; it never wraps.
3. **One primary action per view.** Secondary and rarely used actions go into a "more" menu or the business menu, not a row of buttons. Example: Edit roster and Edit business profile live in the business menu, and the band keeps one Export record button.
4. **Collapse long lists.** Rows that hold detail expand and collapse in place, with a chevron (never + / ×) that animates noticeably, not instantly. The row's status chip sits on the right, with space before the chevron. Each item stands on its own (each concern has its own note and its own "mark addressed").

## Scroll and sticky behaviour

5. **The tab bar sticks.** It is full width, sits on the same background as the band above it, and pins under the header. The mesh band is sticky too, so 16px of its gradient stays visible above the pinned tab bar. Setup steps and the dashboard behave the same way. Any new screen with tabs or steps does the same.
6. **No seams.** Nothing may show through between the band, the tab bar and the header while scrolling. Use exact heights and tuck layers under each other rather than rounding.
7. **Page actions join the tab bar when it pins.** An action from the band (Export record) appears at the far right of the pinned tab bar, at the same width as before. It appears only once the band copy is fully covered, so the two never show at once.
8. **Column headers stick** under the pinned tab bar, with a solid background and a hairline under them so rows never show through.

## Say less

9. **Cut lines that repeat what the screen already shows.** No helper line that restates a heading, no "Choose one to read", no text summary next to marks that already show the answer, no event counts or "Read only" labels nobody needs.
10. **Secondary detail goes in a tooltip,** attached to the icon or element it explains. Hide only the secondary line; keep the primary one visible.
11. **Long notes hide behind a note icon** on the same line as the title, which opens a pop-over on click. Answers show as tooltips on hover or focus of their marks.
12. **Every line must be true from the reader's point of view.** Don't imply someone knows what they can't (a crew lead doesn't know another worker's answer). Rewrite any line that makes Ivan ask "what does this mean?".
13. **Use real dates.** A heading that groups by payday shows the payday date, not a generic label.
14. **The record reads like a ledger** (Stripe's or Mercury's event log): every entry dated, numbered, read only, and every thread and reply retrievable as evidence.
15. **Prototype-only controls say so.** An info icon with a tooltip, attached to that control, explains it won't be in the product.

## Look

16. **White page, warm tones.** The page is white. Bands and tab bars use the header tone, not grey. Greys are light and warm; borders and dividers are soft (ink at 9%). If a grey looks harsh or dated, it is wrong, here and in the design system.
17. **No borders on cards or sections.** Separate a raised surface from the white page with the soft warm shadow (`--shadow-soft`, tinted toward the brand), never a grey or black shadow. A subtle divider is fine between a header and a conversation.
18. **Fields** are white with a soft edge and a 1px contact shadow (`bg-field`). Focus rings must never be clipped: leave room for them. Text areas can be resized by dragging.
19. **Controls in a row line up.** Buttons, switches and selects next to each other are the same height, counting their borders. Make buttons taller without making the row taller.
20. **Design-system menus only.** Dropdowns use the Select or Menu component, never native selects, with 3px padding inside and between items. Menu triggers show the current selection (the business menu shows only the location).
21. **Status colours:** addressed is a modern lime green at 10% with a brighter check in the same hue; open is amber; urgent is red.
22. **All-clear states are alive:** an animated mesh gradient that complements the blue, with blobs that actually blend into each other, never a flat grey box.
23. **Icons are real Hugeicons** and read clearly. Event types get an icon with a tooltip naming the type.
24. **Progress:** the step name sits above its progress line.
25. **Every screen works in dark mode** (`html.dark`), in English and Spanish, and at phone width with no sideways page scroll.

## Header

26. The header carries the global search (people's records), the EN/ES switch (it must switch every string), the dark mode toggle and the business menu with a visible stroke. Don't add more there without a reason.

## Figma

27. Mirror new screens in the Figma file with simple auto-layout. Don't wrap every group and section in auto-layout; keep components easy to customise.

## Workers

28. Workers never log in or create accounts. Every worker page works from a personal link.
