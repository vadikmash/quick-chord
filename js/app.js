/* UI wiring: chord palette, drag-and-drop timeline, transport and persistence. */
(function () {
  'use strict';

  const M = window.Music;
  const engine = new window.SynthEngine();

  // --- App state -----------------------------------------------------------
  // timeline is an array of "bars". Each bar is either null (rest) or
  // { root, quality }.
  let timeline = [];
  let dragData = null;      // { root, quality, fromIndex }
  const STORAGE_KEY = 'quickchord.project.v1';

  // --- Element refs --------------------------------------------------------
  const el = {
    rootSelect: document.getElementById('rootSelect'),
    qualitySelect: document.getElementById('qualitySelect'),
    chordGrid: document.getElementById('chordGrid'),
    addChord: document.getElementById('addChord'),
    timeline: document.getElementById('timeline'),
    addBar: document.getElementById('addBar'),
    clearTimeline: document.getElementById('clearTimeline'),
    instrumentList: document.getElementById('instrumentList'),
    patternSelect: document.getElementById('patternSelect'),
    volume: document.getElementById('volume'),
    tempo: document.getElementById('tempo'),
    tempoOut: document.getElementById('tempoOut'),
    playBtn: document.getElementById('playBtn'),
    loop: document.getElementById('loop'),
    bass: document.getElementById('bass'),
    metronome: document.getElementById('metronome'),
    saveBtn: document.getElementById('saveBtn'),
    loadBtn: document.getElementById('loadBtn'),
    demoBtn: document.getElementById('demoBtn'),
    status: document.getElementById('status')
  };

  // --- Setup selects -------------------------------------------------------
  function populateSelects() {
    M.NOTE_NAMES.forEach((name, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = name;
      el.rootSelect.appendChild(o);
    });
    el.rootSelect.value = '0';

    Object.keys(M.QUALITIES).forEach((key) => {
      const o = document.createElement('option');
      o.value = key;
      o.textContent = M.QUALITIES[key].label;
      el.qualitySelect.appendChild(o);
    });
    el.qualitySelect.value = 'maj';

    Object.keys(window.PATTERNS).forEach((key) => {
      const o = document.createElement('option');
      o.value = key;
      o.textContent = window.PATTERNS[key].label;
      el.patternSelect.appendChild(o);
    });
    el.patternSelect.value = engine.pattern;
  }

  function buildInstrumentButtons() {
    const insts = window.INSTRUMENTS;
    Object.keys(insts).forEach((key) => {
      const btn = document.createElement('button');
      btn.className = 'inst-btn' + (key === engine.instrument ? ' active' : '');
      btn.dataset.inst = key;
      btn.innerHTML = '<span class="inst-icon">' + insts[key].icon + '</span>' +
                      '<span class="inst-name">' + insts[key].label + '</span>';
      btn.addEventListener('click', function () {
        engine.instrument = key;
        document.querySelectorAll('.inst-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        previewChord({ root: 0, quality: 'maj' });
      });
      el.instrumentList.appendChild(btn);
    });
  }

  // --- Chord chips (palette) ----------------------------------------------
  function makeChip(root, quality, opts) {
    const chip = document.createElement('div');
    chip.className = 'chord-chip';
    chip.draggable = true;
    chip.dataset.root = String(root);
    chip.dataset.quality = quality;
    chip.textContent = M.chordName(root, quality);
    chip.title = 'Drag to timeline · click to hear';

    chip.addEventListener('dragstart', function (e) {
      dragData = { root: root, quality: quality, fromIndex: -1 };
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', M.chordName(root, quality));
      chip.classList.add('dragging');
    });
    chip.addEventListener('dragend', function () {
      chip.classList.remove('dragging');
      dragData = null;
    });
    chip.addEventListener('click', function () {
      previewChord({ root: root, quality: quality });
    });
    return chip;
  }

  function buildPalette() {
    el.chordGrid.innerHTML = '';
    M.COMMON.forEach((c) => el.chordGrid.appendChild(makeChip(c.root, c.quality)));
  }

  function previewChord(bar) {
    const v = M.voicing(bar.root, bar.quality);
    const now = 0.02;
    v.notes.forEach((n, i) => engine.playNote(n, engine._ensureCtx().currentTime + now + i * 0.02, 1.0));
  }

  // --- Timeline rendering --------------------------------------------------
  function render() {
    el.timeline.innerHTML = '';
    timeline.forEach((bar, index) => {
      el.timeline.appendChild(makeBarSlot(bar, index));
    });
    // trailing add-zone
    const add = document.createElement('button');
    add.className = 'bar-add';
    add.title = 'Add a bar';
    add.textContent = '+';
    add.addEventListener('click', function () {
      timeline.push(null);
      render();
    });
    el.timeline.appendChild(add);
  }

  function makeBarSlot(bar, index) {
    const slot = document.createElement('div');
    slot.className = 'bar' + (bar ? ' filled' : ' empty');
    slot.dataset.index = String(index);

    const num = document.createElement('span');
    num.className = 'bar-num';
    num.textContent = index + 1;
    slot.appendChild(num);

    if (bar) {
      const label = document.createElement('div');
      label.className = 'bar-chord';
      label.draggable = true;
      label.textContent = M.chordName(bar.root, bar.quality);
      slot.appendChild(label);

      label.addEventListener('dragstart', function (e) {
        dragData = { root: bar.root, quality: bar.quality, fromIndex: index };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', label.textContent);
        slot.classList.add('dragging');
      });
      label.addEventListener('dragend', function () {
        slot.classList.remove('dragging');
        dragData = null;
      });

      const del = document.createElement('button');
      del.className = 'bar-del';
      del.textContent = '×';
      del.title = 'Clear bar';
      del.addEventListener('click', function (e) {
        e.stopPropagation();
        timeline[index] = null;
        render();
      });
      slot.appendChild(del);

      slot.addEventListener('click', function () {
        previewChord(bar);
      });
    } else {
      const ph = document.createElement('div');
      ph.className = 'bar-placeholder';
      ph.textContent = 'drop chord';
      slot.appendChild(ph);
    }

    slot.addEventListener('dblclick', function () {
      timeline[index] = null;
      render();
    });

    // Drop handling
    slot.addEventListener('dragover', function (e) {
      e.preventDefault();
      slot.classList.add('drop-hover');
      e.dataTransfer.dropEffect = dragData && dragData.fromIndex >= 0 ? 'move' : 'copy';
    });
    slot.addEventListener('dragleave', function () {
      slot.classList.remove('drop-hover');
    });
    slot.addEventListener('drop', function (e) {
      e.preventDefault();
      slot.classList.remove('drop-hover');
      if (!dragData) return;
      if (dragData.fromIndex >= 0) {
        // Moving/reordering an existing bar: swap contents.
        const from = dragData.fromIndex;
        const moved = timeline[from];
        timeline[from] = timeline[index];
        timeline[index] = moved;
      } else {
        timeline[index] = { root: dragData.root, quality: dragData.quality };
      }
      dragData = null;
      render();
    });

    return slot;
  }

  // --- Transport -----------------------------------------------------------
  function chordToVoicing(bar) {
    if (!bar) return null;
    return M.voicing(bar.root, bar.quality);
  }

  function setPlayingUI(on) {
    el.playBtn.classList.toggle('playing', on);
    el.playBtn.querySelector('.play-icon').textContent = on ? '■' : '▶';
    el.playBtn.querySelector('.play-label').textContent = on ? 'Stop' : 'Play';
  }

  function clearBarHighlight() {
    document.querySelectorAll('.bar.active').forEach((b) => b.classList.remove('active'));
  }

  function togglePlay() {
    if (engine.playing) {
      engine.stop();
      return;
    }
    const voiced = timeline.map(chordToVoicing);
    if (!voiced.some(Boolean)) {
      setStatus('Add a chord to the timeline first.');
      return;
    }
    engine.play(voiced, {
      loop: el.loop.checked,
      onBar: function (idx) {
        clearBarHighlight();
        const barEl = el.timeline.querySelector('.bar[data-index="' + idx + '"]');
        if (barEl) barEl.classList.add('active');
      },
      onStop: function () {
        setPlayingUI(false);
        clearBarHighlight();
      }
    });
    setPlayingUI(true);
  }

  let statusTimer = null;
  function setStatus(msg) {
    el.status.textContent = msg;
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { el.status.textContent = ''; }, 2500);
  }

  // --- Persistence ---------------------------------------------------------
  function currentProject() {
    return {
      timeline: timeline,
      instrument: engine.instrument,
      pattern: engine.pattern,
      bpm: engine.bpm,
      volume: engine.volume,
      loop: el.loop.checked,
      bass: el.bass.checked,
      metronome: el.metronome.checked
    };
  }

  function applyProject(p) {
    timeline = Array.isArray(p.timeline) ? p.timeline : [];
    if (p.instrument && window.INSTRUMENTS[p.instrument]) {
      engine.instrument = p.instrument;
      document.querySelectorAll('.inst-btn').forEach((b) =>
        b.classList.toggle('active', b.dataset.inst === p.instrument));
    }
    if (p.pattern) { engine.pattern = p.pattern; el.patternSelect.value = p.pattern; }
    if (p.bpm) { engine.bpm = p.bpm; el.tempo.value = p.bpm; el.tempoOut.textContent = p.bpm + ' BPM'; }
    if (typeof p.volume === 'number') { engine.setVolume(p.volume); el.volume.value = Math.round(p.volume * 100); }
    if (typeof p.loop === 'boolean') el.loop.checked = p.loop;
    if (typeof p.bass === 'boolean') { el.bass.checked = p.bass; engine.playBass = p.bass; }
    if (typeof p.metronome === 'boolean') { el.metronome.checked = p.metronome; engine.metronome = p.metronome; }
    render();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentProject()));
      setStatus('Project saved.');
    } catch (e) {
      setStatus('Could not save (storage blocked).');
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) { setStatus('No saved project found.'); return; }
      applyProject(JSON.parse(raw));
      setStatus('Project loaded.');
    } catch (e) {
      setStatus('Could not load saved project.');
    }
  }

  function loadDemo() {
    // A classic I–V–vi–IV progression in C, twice.
    const prog = [
      { root: 0, quality: 'maj' },  // C
      { root: 7, quality: 'maj' },  // G
      { root: 9, quality: 'min' },  // Am
      { root: 5, quality: 'maj' },  // F
      { root: 0, quality: 'maj' },  // C
      { root: 7, quality: 'maj' },  // G
      { root: 5, quality: 'maj' },  // F
      { root: 7, quality: 'dom7' }  // G7
    ];
    timeline = prog.slice();
    engine.instrument = 'epiano';
    engine.pattern = 'strum';
    engine.bpm = 96;
    el.patternSelect.value = 'strum';
    el.tempo.value = 96;
    el.tempoOut.textContent = '96 BPM';
    document.querySelectorAll('.inst-btn').forEach((b) =>
      b.classList.toggle('active', b.dataset.inst === 'epiano'));
    render();
    setStatus('Demo progression loaded — hit Play!');
  }

  // --- Events --------------------------------------------------------------
  function bindEvents() {
    el.addChord.addEventListener('click', function () {
      timeline.push({ root: Number(el.rootSelect.value), quality: el.qualitySelect.value });
      render();
    });

    el.addBar.addEventListener('click', function () {
      timeline.push(null);
      render();
    });

    el.clearTimeline.addEventListener('click', function () {
      if (!timeline.length || confirm('Clear the whole timeline?')) {
        timeline = [];
        render();
      }
    });

    el.playBtn.addEventListener('click', togglePlay);

    el.tempo.addEventListener('input', function () {
      engine.bpm = Number(el.tempo.value);
      el.tempoOut.textContent = el.tempo.value + ' BPM';
    });

    el.patternSelect.addEventListener('change', function () {
      engine.pattern = el.patternSelect.value;
    });

    el.volume.addEventListener('input', function () {
      engine.setVolume(Number(el.volume.value) / 100);
    });

    el.loop.addEventListener('change', function () {
      engine._loop = el.loop.checked;
    });
    el.bass.addEventListener('change', function () {
      engine.playBass = el.bass.checked;
    });
    el.metronome.addEventListener('change', function () {
      engine.metronome = el.metronome.checked;
    });

    el.saveBtn.addEventListener('click', save);
    el.loadBtn.addEventListener('click', load);
    el.demoBtn.addEventListener('click', loadDemo);

    // Spacebar toggles playback (unless typing in a control).
    document.addEventListener('keydown', function (e) {
      if (e.code === 'Space' && !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) {
        e.preventDefault();
        togglePlay();
      }
    });

    // Dropping onto empty area of the timeline appends a new bar.
    el.timeline.addEventListener('dragover', function (e) {
      if (e.target === el.timeline) e.preventDefault();
    });
    el.timeline.addEventListener('drop', function (e) {
      if (e.target === el.timeline && dragData && dragData.fromIndex < 0) {
        e.preventDefault();
        timeline.push({ root: dragData.root, quality: dragData.quality });
        dragData = null;
        render();
      }
    });
  }

  // --- Init ----------------------------------------------------------------
  function init() {
    populateSelects();
    buildInstrumentButtons();
    buildPalette();
    bindEvents();

    engine.bpm = Number(el.tempo.value);
    engine.setVolume(Number(el.volume.value) / 100);
    engine.playBass = el.bass.checked;
    engine.metronome = el.metronome.checked;

    // Start with a short empty timeline so there's an obvious drop target.
    timeline = [null, null, null, null];
    render();
  }

  init();
})();
