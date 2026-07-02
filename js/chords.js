/* Music theory helpers: note names, chord qualities, and voicing. */
(function (global) {
  'use strict';

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // Interval sets (semitones from the root) for each chord quality.
  const QUALITIES = {
    maj:  { label: 'Major',        suffix: '',     intervals: [0, 4, 7] },
    min:  { label: 'Minor',        suffix: 'm',    intervals: [0, 3, 7] },
    dom7: { label: 'Dominant 7',   suffix: '7',    intervals: [0, 4, 7, 10] },
    maj7: { label: 'Major 7',      suffix: 'maj7', intervals: [0, 4, 7, 11] },
    min7: { label: 'Minor 7',      suffix: 'm7',   intervals: [0, 3, 7, 10] },
    dim:  { label: 'Diminished',   suffix: 'dim',  intervals: [0, 3, 6] },
    aug:  { label: 'Augmented',    suffix: 'aug',  intervals: [0, 4, 8] },
    sus2: { label: 'Suspended 2',  suffix: 'sus2', intervals: [0, 2, 7] },
    sus4: { label: 'Suspended 4',  suffix: 'sus4', intervals: [0, 5, 7] },
    add9: { label: 'Add 9',        suffix: 'add9', intervals: [0, 4, 7, 14] }
  };

  // Chords shown as quick-pick chips: the C-major family plus a few colours.
  const COMMON = [
    { root: 0,  quality: 'maj' },  // C
    { root: 2,  quality: 'min' },  // Dm
    { root: 4,  quality: 'min' },  // Em
    { root: 5,  quality: 'maj' },  // F
    { root: 7,  quality: 'maj' },  // G
    { root: 9,  quality: 'min' },  // Am
    { root: 7,  quality: 'dom7' }, // G7
    { root: 0,  quality: 'maj7' }, // Cmaj7
    { root: 9,  quality: 'min7' }, // Am7
    { root: 2,  quality: 'dom7' }, // D7
    { root: 5,  quality: 'maj7' }, // Fmaj7
    { root: 4,  quality: 'dom7' }  // E7
  ];

  // Convert a MIDI note number to frequency in Hz (A4 = 69 = 440 Hz).
  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function chordName(root, quality) {
    const q = QUALITIES[quality];
    return NOTE_NAMES[root % 12] + (q ? q.suffix : '');
  }

  // Build the MIDI notes for a chord, voiced around a base octave.
  // Returns { notes: [...midi], bass: midi }.
  function voicing(root, quality, baseOctave) {
    const q = QUALITIES[quality] || QUALITIES.maj;
    const octave = typeof baseOctave === 'number' ? baseOctave : 4;
    const rootMidi = (octave + 1) * 12 + (root % 12); // C4 = 60
    const notes = q.intervals.map((iv) => rootMidi + iv);
    return { notes: notes, bass: rootMidi - 12 };
  }

  global.Music = {
    NOTE_NAMES: NOTE_NAMES,
    QUALITIES: QUALITIES,
    COMMON: COMMON,
    midiToFreq: midiToFreq,
    chordName: chordName,
    voicing: voicing
  };
})(window);
