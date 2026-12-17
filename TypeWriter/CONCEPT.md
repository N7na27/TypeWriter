# TypeWriter — Long-Distance Desk (Concept Spec v0.2)

Two people, two desks, one slot in the wall between them.

## Scene
- Seated, front-facing view of a desk against a wall. Bright daylight from a side window; desk lamp is an accent and presence signal.
- Lighting follows each person's **own local time** (morning → golden hour → lamp-lit night).
- Palette: warm white wall, pale oak/white desk, brushed aluminium hardware, off-white paper. Accents: red, powder blue, mint, muted rose.
- Wall: recessed aluminium print slot + indicator light, embossed "with love" plaque (initials).

## Core loop: type → send → print → tear → collect
- **Typewriter** with paper types: receipt roll (note), sticky pad, journal page, letter paper (arrives folded in envelope).
- Optional **honest mode**: no backspace, strikeouts only. Ribbon: black / red.
- Carriage-return lever = send.
- Receiver: slot light blinks → printer whir → paper feeds out and hangs → drag to tear (zig-zag edge).
- Uncollected prints stay dangling from the slot.
- Receipt header: from/to cities, distance, receipt no., sent + arrived times in both time zones, days until next meeting.

## Photos
- Desk camera (original design). Formats: photobooth strip (4 frames), Polaroid (develops; shake to speed up), contact sheet.
- Duet photobooth: both shoot at once → one interleaved strip.

## Video notes (replaces phone handset)
- Record a short clip; it arrives as an **MP4 printed as a film strip / ticket** with a thumbnail. Tap to play on a small screen on the desk.

## Collection box
- Transparent acrylic box; items stack physically.
- Folder-tab dividers: Notes · Photos · Video · Journal · Letters · Tickets · Stamps.
- Views: timeline (one endless receipt), by sender (tinted paper), calendar (monthly).
- Pin favourites to a wall strip. Search by word / date / stamp.

## Presence & connection
- Desk lamp: on when partner is in the app. Pull chain = "thinking of you" pulse on their slot light.
- Faint typewriter clacks through the slot while partner is typing.
- Window / framed view of **partner's current sky** (their time of day + weather).
- Two clocks + awake-hours overlap hint.
- "With love" plaque: press-and-hold together → glow + heartbeat haptic.

## Rituals
- Daily prompt printed at both desks each morning (each person's local morning); answers reveal when both reply.
- Tear-off countdown calendar to next meeting.
- Coffee-date mugs: tap within the same window → steam on both desks + receipt.

## Slow & special mail
- Slow mail: delivery delay scaled by distance.
- "Open when…" envelopes (lace / wax seal), time- or mood-locked.
- Jar of notes: one random pull per day.
- Rubber stamps (MISS YOU, SORRY, URGENT, GOOD NIGHT, OBJETS TROUVÉS) — also act as tags.

## Tickets, postcards, milestones
- Date plans print as train/plane tickets to the other's city.
- Travel postcards stamped with current city.
- Monthly statement receipt; anniversary foil receipt.

## Sound
Printer whir, typewriter clack + carriage ding, paper tear, lamp click, acrylic tap, time-of-day room tone.

## Realtime backend — location & time zone
Each person's desk stays in sync with where they actually are.

- **Per-user live profile** (`presence` table/channel):
  - `timezone` (IANA, from device, e.g. `Europe/London`)
  - `city`, `country`, `lat/lng` rounded to city level (~10 km)
  - `online`, `typing`, `last_seen`
- **Update triggers:** app open, app foreground, every ~15 min while open, and when the device time zone changes (travel). Location uses OS permission; fallback = time zone only + manually set city.
- **Derived on the fly (never stored stale):**
  - Your room lighting ← your local time; partner window/sky ← their local time + weather API for their city
  - Both clocks, awake-overlap, "their morning" prompt delivery
  - Receipt headers (cities, distance, dual timestamps) — snapshotted at send time so history stays accurate
  - Slow-mail delay ← distance at send time
  - Postcards when city changes
- **Privacy:** city-level only, never exact coordinates; shared only with the paired partner; "freeze location" toggle.
- **Stack:** Supabase (Postgres + Realtime channels for presence/typing + Storage for photos/MP4 + scheduled functions for prompts, slow mail, unlocks) or Firebase equivalent. Push: "Something's printing at your desk…"
- **Pairing:** invite code; exactly two users per "room".

## Removed
- ~~Plant~~
- ~~iPod-style music player / song tickets~~
- ~~Phone handset voice notes~~ → replaced by MP4 video notes

## Build phases
1. **MVP:** desk scene, typewriter → receipt, slot print + tear, collection box (timeline + tabs), photobooth strip, pairing, live time zone/location.
2. Presence (lamp, typing clacks, partner sky), daily prompt, slow mail, video notes.
3. Envelopes, jar, stamps, mugs, plaque hold, tickets/postcards, milestones.
