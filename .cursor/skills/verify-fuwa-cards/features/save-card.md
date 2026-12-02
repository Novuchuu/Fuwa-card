# Save a card

Save a card lets a person name a deck, put one text card in it, and see that card again after a reload.

## Sub-features

- `deck-open` opens a blank deck form.
- `deck-save` keeps the deck name.
- `card-save` keeps a front and a back on that deck.
- `card-reload` shows the same card after the page loads again.

## How to get to it (user POV)

- Choose **Add**, then **Deck**, on the home screen.
- Choose **Save deck**, then **New card** on the deck.
- Choose **Save card**.
- Reload the page and choose the deck name.

## Driving it with verify.mjs

Preconditions:

- Doctor reports `ok: true` for `http://127.0.0.1:1470/`.
- The profile `verify-evidence/profile` has no `fuwa-cards` value yet.
- No deck is named `Animals`.

- **Open the deck form.** Choose **Add**, then **Deck**. Run `node .cursor/skills/verify-fuwa-cards/scripts/verify.mjs drive` (this step and the ones below are that one command). A form shows the label `Deck name`, and **Save deck** is disabled until the name is filled.
- **Name the deck.** Type `Animals` and choose **Save deck**. The heading reads `Animals` and the status reads `Deck saved`.
- **Write the card.** Choose **New card**. Type `cat` in **Front** and `a small animal` in **Back**. Choose **Save card**. The status reads `Card saved`, and both lines are on the deck.
- **Reload.** Reload the page. The home screen lists **Animals**. Choose **Animals**. The front `cat` and the back `a small animal` are on the deck.
- **Proof.** The command writes `verify-evidence/save-card/before-reload.png`, `after-reload.png`, `stored.json`, and `report.json`. `report.json` has `ok: true`. `stored.json` contains the deck name and both sides of the card.

## Gotchas

- **Save deck** and **Save card** stay disabled while a required field is empty. Fill the field before clicking.
- Wait for `Card saved` before reload. The status appears after the write.
- The dev server stores the JSON in the Chrome profile under localStorage key `fuwa-cards`. It does not write `state.json`. The Tauri app writes `state.json` through `fuwa_core::state`. A browser pass does not prove that file.
- A status line alone is not proof. Reopen the deck after reload and read `stored.json`.
- Cleanup may delete `verify-evidence/profile`. It must not delete `verify-evidence/save-card/`.
