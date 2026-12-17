# TypeWriter: a desk for two (MVP)

A long-distance correspondence desk. Type on the typewriter or take a photobooth strip; it prints out of the slot in your person's wall. Tear it off, and it goes into the acrylic box you share.

The full concept is in [CONCEPT.md](CONCEPT.md).

## Run it

No build step. Serve the folder over HTTP (ES modules don't load from `file://`):

```bash
python3 -m http.server 8642
```

Then open http://localhost:8642.

## Try both desks on one computer (local mode)

1. Enter your name, then **set up a new desk pair**. You get a code like `TW-4821`.
2. In the desk panel, click **open a partner desk in a new tab**, then join with another name.
3. In one tab, set **where you are → set by hand** to a different city (e.g. Tokyo). The clocks, the room light, the window sky and the receipt headers all follow each person's own place and time zone.
4. Type something and pull the lever. Watch it print in the other tab, then drag it down to tear it off.

In the room: drag to look around, Shift + drag (or right-drag) to slide the whole view, scroll or pinch to zoom, and click an object to glide in to it. Double-click empty space or press Esc to sit back.

Each person has their own desk. Anyone who joins as **Justin** gets the studio desk (white desk, monitor, LED bar lamp, drawers, headphones); everyone else gets the classic desk. You can switch under **desk → desk** in the settings panel.

In local mode, everything lives in this browser's `localStorage`.

## Go live between two devices (Supabase)

1. Create a Supabase project and run [supabase/schema.sql](supabase/schema.sql) in its SQL editor.
2. Put the project URL and anon key in [js/config.js](js/config.js).
3. Host the folder anywhere static (Netlify, Vercel, GitHub Pages…). Each person opens it on their own device.

Location and time zone:
- Each desk reports its IANA time zone and, with permission, its device location rounded to about 10 km and matched to the nearest city.
- It updates when the app opens or regains focus, every 15 minutes, and within 30 seconds of the device's time zone changing (travel).
- Nothing more precise than city level ever leaves the device, and **freeze my location** stops updates.
- Every sent item snapshots both places at send/arrival time, so old receipts stay accurate.

⚠️ The schema's access policies are wide open, for prototyping only. Add Supabase Auth and per-room policies before anyone real uses it. Photos are stored inline as small JPEGs; move them to Supabase Storage later.

## Files

| | |
|---|---|
| `index.html` | page shell, 3D canvas and all overlays |
| `css/style.css` | overlays and paper styles |
| `js/scene3d.js` | the 3D room (Three.js): desk, objects, sun and lamp light, zoom, printing and tearing |
| `js/details3d.js` | fine object detail: key legends, spools, lens markings, lamp springs, window, mug, books, pinned notes |
| `js/studio3d.js` | Justin's "studio" desk: white desk on black legs, drawers, monitor, LED bar lamp, headphones |
| `js/paper-canvas.js` | draws receipts, notes, envelopes and strips as textures for the 3D slot |
| `js/app.js` | desk logic: composer, photobooth, box, settings, presence |
| `js/geo.js` | time zones, city matching, distance |
| `js/sound.js` | synthesized typewriter / printer / tear sounds |
| `js/transport-local.js` | two-tab mode |
| `js/transport-supabase.js` | live mode |
