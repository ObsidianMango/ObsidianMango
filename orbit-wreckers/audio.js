export function createAudio(initiallyEnabled) {
  let enabled = initiallyEnabled;
  let context;
  let master;
  let noise;

  function wake() {
    if (!enabled) return;
    if (!context) {
      const AudioClass = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioClass) return;
      try {
        context = new AudioClass();
      } catch {
        return;
      }
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.ratio.value = 9;
      master = context.createGain();
      master.gain.value = .36;
      master.connect(limiter).connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (context.state !== "running") context.resume().catch(() => {});
  }

  function setEnabled(value) {
    enabled = value;
    if (master) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(value ? .36 : 0, context.currentTime, .02);
    }
    wake();
  }

  function tone(from, to, duration, volume, wave = "sine", delay = 0) {
    const time = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, time);
    oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .008);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(time);
    oscillator.stop(time + duration + .015);
  }

  function texture(duration, volume, frequency, filterType) {
    const time = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, time);
    filter.frequency.exponentialRampToValueAtTime(frequency * .32, time + duration);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(time, Math.random() * .25, duration);
  }

  function play(event) {
    if (!enabled || context?.state !== "running") return;
    switch (event.type) {
      case "launch":
        tone(102 + event.power * 35, 54, .19, .46, "triangle");
        texture(.13, .27, 1400, "lowpass");
        break;
      case "rail":
        tone(400, 219, .069, .17, "triangle");
        break;
      case "bumper":
        tone(320, 990, .17, .22, "sine");
        tone(193, 76, .12, .25, "triangle");
        break;
      case "chip":
        tone(215, 83, .11, .29, "triangle");
        texture(.10, .24, 1820, "bandpass");
        break;
      case "break": {
        const note = 287 * 2 ** (Math.min(event.combo - 1, 7) * 2 / 12);
        tone(note, note * .93, .22, .21, "triangle");
        tone(note * 2.01, note * 1.96, .12, .12);
        texture(.16, .34, 3650, "bandpass");
        break;
      }
      case "blast":
        tone(84, 31, .40, .57);
        texture(.40, .55, 840, "lowpass");
        break;
      case "recall":
        tone(620, 213, .14, .12);
        break;
      case "settled":
        if (event.phase === "cleared") {
          [392, 494, 587, 784].forEach((note, i) => tone(note, note * .996, .35, .19, "triangle", .23 + i * .09));
        } else if (event.phase === "exhausted") {
          tone(190, 113, .40, .14, "triangle");
        }
        break;
    }
  }

  return { wake, setEnabled, play };
}

