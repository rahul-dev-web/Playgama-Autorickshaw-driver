# Auto Rickshaw Driver: City Rush

A lightweight, top-down HTML5 arcade driving game. Pick up passengers, navigate a busy Indian city, avoid traffic, collect coins and deliver passengers before time runs out.

## Play

- **Desktop:** W / ↑ accelerate, S / ↓ brake or reverse, A / ← steer left, D / → steer right, E / Enter interact, H horn, C toggle cruise control, P pause.
- **Mobile:** rotate to landscape; use the on-screen steer, GO, BRAKE and PICK UP / DROP OFF controls.
- **Navigation:** the player-up minimap keeps your marker pointing forward while nearby streets rotate with your heading. A live direction arrow and distance readout guide each pickup and drop-off.
- Complete one short first passenger ride, then three passenger rides per shift. Earn fares, collect coins and keep your auto healthy.

## Run locally

Use a local HTTP server (do not open index.html as a file):

```bash
python -m http.server 8000
```

Open http://localhost:8000.

## V1.2 quality update

- First-run contextual tutorial with a persistent completion flag in Bridge Storage.
- Beginner shift: two short guided rides, a 220-second timer, lighter traffic and reduced collision damage. Later shifts keep the existing three-ride progression.
- Playgama Bridge custom analytics for first movement, pickups, deliveries, shift outcomes, tutorial steps and ad lifecycle states.
- Interstitial preloading between shifts plus a timeout fallback so a missing ad callback does not trap the player on the result screen.
- Destination bearing and distance readouts, with a player-up rotating minimap.
- Static city geometry is cached once and reused by the world renderer and minimap to reduce repeated draw work.

## Playgama

- HTML5 Canvas 2D, vanilla JavaScript; no game engine build step.
- Official Playgama Bridge v2 loads from the required SDK CDN.
- Bridge Storage is used for persistent progress. The game does not directly call localStorage, sessionStorage, IndexedDB or cookies.
- Interstitial ads are requested only between shifts; rewarded video is optional and doubles the completed shift fare only after Bridge reports the rewarded state. Ad request/open/close/failure events are tracked through Bridge analytics.
- Bridge's automatic `gameplay_30s` and `gameplay_60s` milestones are measured from `GAME_READY`; custom `first_move` records when the player actually starts driving.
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

Run npm run check with Node.js installed. GitHub Actions runs the same checks on pushes, including V1.2 onboarding, analytics, ad lifecycle, navigation and render-cache assertions.

## Audio licenses

See [audio/CREDITS.md](audio/CREDITS.md) for individual sources and license notes.

## V1.3.0

- Bridge initialization completes before the game script and first scene load; `game_ready` is sent after the first playable frame.
- The first shift is one short, guided passenger delivery. Later shifts retain the three-delivery progression.
- A failed shift can offer one optional rewarded repair-and-retry with 45 extra seconds per attempt.
- Interstitial timing uses Playgama Bridge defaults, and active-play performance samples are recorded every 30 seconds.

- First-shift pickup is close to the spawn point, and touch/keyboard hints now follow the Bridge device type.

- Bridge lifecycle messages use the documented host names; custom analytics avoid duplicating platform ad and ready events.


## V1.4.0 — GPS Minimap Route

- Added a GTA-style cyan GPS route line from the auto to the active passenger or destination.
- The route follows the orthogonal city street grid, uses rounded high-contrast strokes, and stays clipped inside the rotating minimap.
- Added a destination-edge pointer when the active goal is outside the minimap viewport.


## V1.4.1 — Minimap Readability Patch

- Zoomed the minimap to keep the first pickup and nearby route leg readable at spawn.
- Route outline, cyan core and highlight now use screen-space stroke widths so they remain consistent across viewport sizes and minimap zoom levels.


## V1.4.2 — Platform Fullscreen Compatibility

- Removed the in-game fullscreen button and its custom fullscreen API handlers. Fullscreen is controlled by the Playgama platform UI.
- Starting a shift no longer requests fullscreen directly; keyboard, touch controls, minimap routing and gameplay flow remain unchanged.


## V1.4.3 — GPS Route Visibility

- Draws the road-network GPS route in minimap screen space so the line remains visible above the map at every zoom level.
- Uses dynamic close-range zoom to make the first pickup route easier to read, while zooming out smoothly for farther destinations.
- Redraws the destination marker above the route so the endpoint stays distinct.
