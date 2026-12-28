# Designing for a quick check-in

A person between sets has seconds to log a weight. The same person planning on Sunday needs room to compare routines. Keep the common action in the day view and move structural changes into an editor.

## Navigation and state

The [eight-card interface](README.md) is shared by the demo and the self-hosted app. See the [product guide](PRODUCT.md) for daily workflows.

| Surface | Primary question | Interaction rule |
| --- | --- | --- |
| Home | What is on this day? | Open on today. Show the week range and two arrows. Leave a new week unselected until someone picks a date. |
| Plan activity | What belongs here? | A card’s plus opens that category. Keep running out of the strength picker. Offer the general picker on Home. |
| Log | What happened? | Use a dated feed with category filters. Provide a clear path from a completed day. Keep planning controls on Home. |
| Progress | What has changed? | Keep the date range and metric visible. Distinguish completed activity counts from minutes and personal records. |
| Apps | Where can I manage reusable content? | Group templates and libraries in the nine-dot menu. Place preferences beside it. |

## Card behavior

Use the same restrained line artwork on all eight cards. A pill opens one planned item. Show the name and status in text so color is never the only clue.

- **Strength and Cardio** — Keep separate sessions distinct. Show weight once per lifting set and time for timed exercises. Changing a target belongs in Edit.
- **Supplements** — Keep the five windows on one card. Distinguish a partially checked list from a completed window.
- **Mobility** — Keep Pilates, Yoga, Stretch, Tai Chi and Step Mobility together. Show the exercise guide for home sessions. Tai Chi and Step Mobility are home only.
- **Recovery** — Open the activity picker directly from the card. Schedule consecutive activities in one save. Keep earlier grouped entries together, including their completion status.
- **Sleep** — Open the log directly from the plus button. Show time asleep separately from exercise. Treat quality, depth and interruptions as self-reported observations.
- **Meditation and Journal** — Use direct actions without an extra plus. Let someone write without first naming an entry or choosing a timestamp.

## Visual and interaction standards

Use Manrope for headings and DM Sans for controls and body text. The server’s dark palette starts with charcoal `#0e0f11`, panels `#191a1e` and lime `#c0f962`. Keep category tints secondary to the selected date, focus and primary action.

At wide widths show two columns of daily cards and up to four exercise cards per row. On phones stack cards, wrap pills and keep the date strip readable. Avoid nested horizontal scrolling. Use the same equipment tag wherever a movement appears. Selecting multiple pieces of equipment should show exercises matching any selected piece.

## Review before merging UI changes

1. Try 390, 768 and 1360 pixel widths with long exercise names, an empty day and multiple sessions. Check the phone keyboard leaves the active field and save state accessible.
2. Use keyboard-only navigation. Verify focus enters a dialog, Escape closes it and focus returns to the triggering control. Provide accessible names for icon-only actions and keyboard alternatives to dragging.
3. Check contrast, visible focus, reduced motion and 200% zoom. Inspect selected pills without color. Target WCAG 2.2 AA and record failures before claiming conformance.
4. Simulate a delayed save, a failed request and a stale edit. Show success only after acknowledgment. Preserve unsent text and offer a recovery action. Verify reload behavior in both persistent and demo modes.

These are review criteria. See [validation](VALIDATION.md) for checks actually run.
