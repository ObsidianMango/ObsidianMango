const CHORDS = [[48, 55, 63, 69], [51, 58, 63, 67], [53, 60, 63, 68], [43, 53, 59, 68]];
const MELODY = [[72, 0, 75, 77], [79, 0, 75, 70], [72, 77, 80, 0], [77, 74, 71, 67]];

export function createSound() {
  let context;
  let master;
  let noise;
  let audible = false;
  let nextBeat = 0;
  let beat = 0;
  let scene = 0;

  function setAudible(value) {
    audible = value;
    if (value && !context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate * 0.5, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (!context) return;
    if (value && context.state !== "running") context.resume().catch(() => {});
    master.gain.setTargetAtTime(value ? 0.44 : 0, context.currentTime, 0.035);
    nextBeat = context.currentTime + 0.03;
  }

  function tone(note, at, duration, volume, wave = "sine") {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + 0.009);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(envelope).connect(master);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.01);
  }

  function brush(at, duration, frequency, volume, playbackRate = 1) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = playbackRate;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = frequency;
    band.Q.value = 1.1;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(volume, at);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(band).connect(envelope).connect(master);
    source.start(at, Math.random() * 0.08);
    source.stop(at + duration);
  }

  function piano(note, at, amplitude, decay) {
    tone(note, at, decay, amplitude, "triangle");
    tone(note + 12.04, at, decay * 0.48, amplitude * 0.11);
    tone(note + 19, at, decay * 0.31, amplitude * 0.065);
  }

  function pump() {
    if (!audible || context?.state !== "running") return;
    if (nextBeat < context.currentTime) nextBeat = context.currentTime + 0.02;
    if (nextBeat > context.currentTime + 0.095) return;

    const chordIndex = Math.floor(beat / 8) % CHORDS.length;
    const eighth = beat % 8;
    const chord = CHORDS[chordIndex];
    const transpose = [0, 2, -2, -4, 0][scene];
    if (eighth === 0 || eighth === 4) piano(chord[eighth === 0 ? 0 : 1] + transpose, nextBeat, 0.032, 0.52);
    if (eighth === 2 || eighth === 6) {
      for (const [i, note] of chord.slice(1).entries()) piano(note + transpose, nextBeat + i * 0.014, 0.011, 0.5);
      brush(nextBeat, 0.08, 1800, 0.016);
    }
    const melody = MELODY[chordIndex][Math.floor(eighth / 2)];
    if (melody && (eighth === 1 || eighth === 3 || eighth === 6)) piano(melody + transpose, nextBeat, 0.022, 0.65);
    nextBeat += eighth % 2 === 0 ? 0.37 : 0.22;
    beat = (beat + 1) % 32;
  }

  function effect(name) {
    if (!audible || context?.state !== "running") return;
    const now = context.currentTime;
    if (name === "foot") {
      brush(now, 0.09, 290 + Math.random() * 180, 0.047);
      tone(39, now, 0.055, 0.027, "triangle");
    }
    if (name === "plate") {
      brush(now, 0.06, 1030, 0.070);
      tone(63, now, 0.16, 0.027, "triangle");
    }
    if (name === "cut") {
      for (let i = 0; i < 7; i += 1) brush(now + i * 0.032, 0.09, 2300 - i * 285, 0.095 - i * 0.009, 1.8 - i * 0.14);
      tone(44, now, 0.22, 0.069, "triangle");
    }
    if (name === "win") {
      for (const [i, n] of [60, 67, 72, 76, 81].entries()) piano(n, now + i * 0.09, 0.090, 0.94);
    }
  }

  return { effect, pump, setAudible, setScene: (index) => { scene = index; beat = 0; } };
}
