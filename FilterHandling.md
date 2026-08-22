# Summary: Conditional inputs on operator change in a Teams bot Adaptive Card

## The problem

You have a filter card with ~10 operators (Equals, Not Equals, IN, NOT IN, Less/Greater Than, etc., plus BETWEEN and NOT BETWEEN). BETWEEN/NOT BETWEEN need two inputs (From, To); everything else needs one. You want the inputs to change the moment the dropdown changes — no extra Apply button.

## The core limitation

Adaptive Cards in Teams have **no onChange event for dropdowns** (`Input.ChoiceSet`). The card is static JSON rendered by the Teams client; no library, schema version, or npm package changes this. `valueChangedAction` exists but only resets other inputs — it can't toggle visibility. So a dropdown selection alone can never show/hide anything inside a card.

## Solutions evaluated

**1. Card refresh (Apply button)** — user picks operator, taps Apply, bot rebuilds the card via `Action.Execute` + `updateActivity` with 1 or 2 inputs. Works, but has the extra tap you rejected. Must preserve typed values and the selected operator when rebuilding.

**2. Dialog (task module) with your own web page** — a "Set filter" button opens a popup hosting your React + Fluent UI v9 form. There you have real onChange: `{isRange && <Input label="To" />}` swaps inputs instantly. This is how the Jira Data Center app does its create/edit forms (open source at atlassian-labs/msteams-jira-server): cards for display and quick actions, hosted web forms in dialogs for anything with dependent fields. Best UX overall, but it's a popup, not inline.

**3. `Action.ToggleVisibility` — the chosen approach.** It can't be triggered by a dropdown, but it *can* be triggered by buttons. So restructure: since your 10 operators split naturally into two groups (8 single-value, 2 range), use **two mode buttons** — "Single" and "Range" — each instantly revealing its own section containing a filtered operator dropdown plus the right inputs. Fully inline, instant, no bot round-trip until final submit.

**4. No toggling at all** — always show both inputs ("To — BETWEEN only"), or one smart input that parses "10, 100" for ranges and "a, b, c" for IN. Simplest to ship; validation happens server-side on submit.

## The final card design (option 3)

Layout:

- **Row 1 (ColumnSet):** filter name (e.g. "Price", stretch width) | Single / Range buttons (auto width)
- **Tapping Single reveals `singleSection`:** one row with operator dropdown (8 choices) | value input, then Submit
- **Tapping Range reveals `rangeSection`:** one row with operator dropdown (BETWEEN / NOT BETWEEN, width 2) | From (1) | To (1), then Submit

Key implementation rules:

1. **Explicit visibility** — each button's `targetElements` sets `isVisible: true` on its section and `false` on the other, so repeated clicks never desync.
2. **Separate input IDs per section** (`singleOperator`/`singleValue` vs `rangeOperator`/`fromValue`/`toValue`) plus a `mode` field in each Submit's `data` — on the bot side, read `data.mode` first and only trust that section's fields, since hidden inputs can still submit on some clients.
3. **Layout** — ColumnSets put multiple elements on one row (any number of columns; 3 is fine, use ratio widths like 2/1/1); `placeholder` instead of `label` keeps rows compact; `verticalContentAlignment: "center"` aligns the name with the buttons.
4. **Bot handler:**

```javascript
if (data.mode === "single") {
  filter = { op: data.singleOperator, value: data.singleValue };
} else {
  filter = { op: data.rangeOperator, from: data.fromValue, to: data.toValue };
}
```

## Decision guide

- **Must stay inline in chat with instant toggling** → the two-button ToggleVisibility card (final JSON in my previous message)
- **Want a true dropdown that reacts on change** → dialog with Fluent UI page (one "Set filter" tap; Jira's pattern)
- **Want minimum code** → always-visible inputs or single smart input, validate on submit

Test the card in the Adaptive Card Designer (adaptivecards.io/designer, host = Microsoft Teams) and on mobile, since column widths get tight on phones.
