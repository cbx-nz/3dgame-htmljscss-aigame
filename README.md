# DEAD AIR — Station Kestrel

A no-dependency first-person sci-fi investigation built with vanilla HTML, CSS, and JavaScript. The scene is rendered by a custom triangle rasterizer into a 320×180 2D canvas `ImageData` buffer; no WebGL, external assets, libraries, or network access are used.

## Run

- Easiest: open `index.html` in a current desktop browser. It works directly from `file://`.
- Optional local server: from this folder run `python3 -m http.server 8000`, then open `http://localhost:8000`.

Click **Enter the Station** to start audio and mouse look. Use WASD to move, E to inspect nearby records, and click the canvas to recapture pointer lock. Arrow keys provide a movement/look fallback. Press Escape to release the mouse. Collect three records to unlock the relay and choose an ending. Save files can be downloaded and imported using the upper-right controls; a quick-save is also attempted in `localStorage`.
