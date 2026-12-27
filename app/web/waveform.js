/* Only reported microphone levels are displayed. Nothing is sampled here. */
window.VoiceWave = (() => {
  function create() {
    const wave = document.createElement('span');
    wave.className = 'ac-wave';
    wave.setAttribute('aria-hidden', 'true');
    const samples = new Uint8Array(64);
    const bars = Array.from(samples, (_, i) => {
      const bar = document.createElement('span');
      bar.style.background = 'color-mix(in srgb, var(--accent), #83ffda ' +
        Math.round(100 * i / (samples.length - 1)) + '%)';
      wave.append(bar);
      return bar;
    });

    // Retain every sample for the history but touch the DOM at most once per
    // frame, even when queued level notifications arrive together.
    let frame = null;
    function paint() {
      frame = null;
      const level = samples[samples.length - 1];
      wave.dataset.level = String(level);
      wave.style.setProperty('--level', level + '%');
      for (let i = 0; i < bars.length; i++) {
        const height = samples[i] + '%';
        if (bars[i].style.height !== height) bars[i].style.height = height;
      }
    }
    wave.pushLevel = value => {
      const level = Number(value);
      if (!Number.isFinite(level)) return;
      samples.copyWithin(0, 1);
      samples[samples.length - 1] = Math.max(0, Math.min(100, Math.round(level)));
      if (frame === null) frame = requestAnimationFrame(paint);
    };
    wave.reset = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      samples.fill(0);
      paint();
    };
    wave.reset();
    return wave;
  }
  return {create};
})();
