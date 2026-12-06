# Decisions

Everything here was decided on 30 Nov 2026 unless it says otherwise. Numbers like (62) point to mockups (see [mockups](../mockups/README.md)).

## The app

- **Name:** Fuwa Cards.
- **What it's for:** a general app. It's being made with languages, school and music in mind.
- **Cards:** text, pictures and sound.
- **Directions:** plain cards can be seen one way or both ways, using a switch on the make-card screen. The last choice is remembered for the next card. The two sides of a two-way card never come up on the same day.
- **Folders:** decks live in folders, nested as deep as you like.
- **Sync:** the same device-to-device Wi-Fi sync as the other Fuwa apps (fuwa-core). Check the fuwa-core README for the next free port pair (likely 47325/47326).
- **Other Fuwa apps:** no ties to them.
- **Anki .apkg:** import and export are planned for later, once the app is further along.
- **Scope and code:** the first version's scope will be decided after planning is finished.

## Studying

- **Scheduler:** FSRS (approved). Start on the default parameters with a fixed 90% target, then re-tune quietly on the device once there's enough history. There are no study settings. See [research.md](research.md).
- **Buttons:** two, named **Again** and **Good**.
- **New cards:** 10 a day by default, with no cap on reviews. New cards pause while overdue reviews pile up.
- **Review flow:** the front shows with a Show answer button. Tapping it, or anywhere on the card, flips the card in 3D, and the button turns into Again and Good (58).
- **Card back (62):** the answer is shown big. There's no flip icon and no "front" chip, because tapping anywhere on the card flips it back.
- **Cram:** practice on any cards you pick. It never changes the schedule.
- **Fill in the blank:** typing `[[word]]` in any text makes that part a blank. While studying you type the missing word. Blank cards are only shown front first.

## Screens

- **Home:** Home 1 (Today first). Folders open as tiles, in the Home 3 style.
- **Deck page (49, 49b):** search plus filters, with text-first rows that never depend on a picture.
  - The chips are New (today's new cards), Due, Learned and Unlearned (not started).
  - With no chip on, every card shows, newest first, each tagged.
  - Search matches the front and the back, and highlights the side that matched.
- **Templates (78):** you drag parts (text, picture, sound, line) anywhere on the card, including the sound button. Add a part means picking a kind and **naming** it, for example "Definition". That name labels its box.
- **Making a card (65 + 79):**
  - A live card preview sits on top, with a fill-out list of the template's named parts below.
  - A small lock icon (no text) sits in the card's top-right corner. Unlocking it lets you add, remove and move parts right there (81, 82).
  - There are no labels like "Editing template" and no counts.
  - A part left empty shows **nothing** on the card.
- **Sound (88):**
  - A sheet that opens on the **File** tab, named "File" rather than MP3. Record is the second tab: hold to record.
  - It accepts MP3, M4A, AAC, WAV, OGG, OPUS and FLAC.
  - The sound plays by itself when its side shows.
- **Selecting:** hold to start selecting.
  - Folders and decks (90): tiles with checks, and Cram, Move, Copy, More and Delete along the bottom.
  - Cards on the deck page (95, 97): check circles on the left. Search works while picking, and picks stay when the search changes. More holds Start over, Change direction, Change template and Export.
- **Done screen (100):**
  - A green outline circle with the number of cards done, then "Done for today" and a line like "9 min · 31 cards tomorrow".
  - One bar per deck, sized by how many cards it had, split blue (learned), green (Good) and red (Again), with the counts under each bar.
  - A floating Done button goes back to Home.
- **Widgets:** 43 Small, 44 Medium, 45 Thin bar and 47 Week ahead. 46 (study on the widget) was dropped.

## Still open

- First-version scope.

## Chosen for the first version (6 December 2026)

- **Stats:** 94, coming days for each deck. 12 was not used.
- **Hana or petals:** no companion and no reward.
- **Settings:** 106, one short list. Sync is a row on that list. Study stays as it is: ten new cards a day, Again and Good, and nothing to switch.
- **Cram:** 110–113 as a practice sitting. Again comes back in the pile. Good leaves. The schedule is not written.
- **Widgets:** 43, 44, 45 and 47 are one Android home-screen widget. The launcher chooses the size. It shows how many cards are waiting and a short line for reviews and new cards. 46 stays dropped.
- **New folder and deck:** the add button asks which, then asks for the name (the simplest of 102–105).
