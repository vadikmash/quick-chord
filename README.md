# QuickChord

A tiny, no-build **online chord arranging app**. Drag chords onto a timeline to
build a simple backing track, choose an instrument and playing style, then hit
**Play**. Everything runs client-side using the Web Audio API — no server, no
sign-in, nothing to install.

## Features

- **Drag-and-drop timeline** — drag chord chips into bars, reorder by dragging,
  double-click or `×` to clear a bar.
- **Chord palette** — common diatonic chords plus a builder for any root +
  quality (major, minor, 7ths, sus, dim, aug, add9…).
- **Instruments** — Grand Piano, Electric Piano, Nylon Guitar (Karplus–Strong
  pluck), Drawbar Organ and a Warm Synth Pad.
- **Playing styles** — block chords, strum, arpeggio up/down, quarter-note
  pulse and a bass-and-chord waltz.
- **Transport** — adjustable tempo (50–200 BPM), loop, optional bass line,
  metronome click, master volume, and `Space` to play/stop.
- **Save / Load** — projects persist in your browser via `localStorage`, plus a
  one-click demo progression.

## Run it

It's a static site — just open `index.html`, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Project structure

```
index.html      # markup and layout
css/styles.css  # styling
js/chords.js    # note names, chord qualities, voicing helpers
js/audio.js     # Web Audio synth engine + bar sequencer
js/app.js       # UI, drag-and-drop timeline, transport, persistence
```
