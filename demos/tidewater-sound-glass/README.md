# Tidewater sound and glass preview

Run these commands from this directory with Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:5276/>. To serve a production build, run `npm run build` and then `npm run preview`.

- **Sound.** The M.33 samples are from Prompt 06's engine render. The S.6B and M.C.72 samples were rendered from the same synthesizer for the preview. The Existing ambience tab plays recordings shipped with Tidewater. [Recording credits](public/sound/ambient/CREDITS.md)
- **Glass.** The Today, Log, and Ending screens use a snapshot of Prompt 07's components with sample session data and a standalone layout. The background is an in-game view of the original Tidewater island from the archipelago workstream.
