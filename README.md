# Auto Rickshaw Driver: City Rush

A lightweight, top-down HTML5 arcade driving game. Pick up passengers, navigate a busy Indian city, avoid traffic, collect coins and deliver passengers before time runs out.

## Play

- **Desktop:** W / ↑ accelerate, S / ↓ brake or reverse, A / ← steer left, D / → steer right, E / Enter interact, H horn, C toggle cruise control, P pause.
- **Mobile:** rotate to landscape; use the on-screen steer, GO, BRAKE and PICK UP / DROP OFF controls.
- **Navigation:** the minimap is player-up; your marker stays pointed forward while nearby streets rotate with your heading.
- Complete three passenger rides in each shift. Earn fares, collect coins and keep your auto healthy.

## Run locally

Use a local HTTP server (do not open index.html as a file):

```bash
python -m http.server 8000
```

Open http://localhost:8000.

## Playgama

- HTML5 Canvas 2D, vanilla JavaScript; no game engine build step.
- Official Playgama Bridge v2 loads from the required SDK CDN.
- Bridge Storage is used for persistent progress. The game does not directly call localStorage, sessionStorage, IndexedDB or cookies.
- Interstitial ads are requested only between shifts; rewarded video is optional and doubles the completed shift fare only after Bridge reports the rewarded state.
- Game resources and OGG audio files are included in the archive. The only runtime SDK request is the official Playgama Bridge script.
- See playgama-bridge-config.json and audio/CREDITS.md.

## Make the Playgama ZIP

1. Download and extract this repository.
2. Open the extracted repository folder.
3. Select index.html, game.js, style.css, playgama-bridge-config.json, README.md, the art folder and the audio folder.
4. Create the ZIP from those selected items, not from the enclosing repository folder.
5. Open the ZIP and confirm index.html is directly at its root.
6. Keep the ZIP under Playgama's 300 MB archive limit, then upload it in the Developer Cabinet.

## Validation

Run npm run check with Node.js installed. GitHub Actions runs the same checks on pushes.

## Audio licenses

See [audio/CREDITS.md](audio/CREDITS.md) for individual sources and license notes.