'use strict';

// Add a soundtrack by placing its MP3 in audioDirectory and appending an entry here; `card` entries open a message dialog instead.
const soundtrackThemes = [
  { id: 'melody-01', label: 'The Usual Suspect', description: 'Apparently, Ossu knows this one very well.', icon: '♡', file: 'melody-01.mp3' },
  { id: 'melody-02', label: 'Another Usual Suspect', description: 'Yes, this one too. What a surprise.', icon: '☾', file: 'melody-02.mp3' },
  { id: 'melody-03', label: 'A Little Something from You', description: 'Someone introduced me to this melody.', icon: '♥', file: 'melody-03.mp3' },
  { id: 'melody-04', label: 'Beyond Words', description: 'Because not everything needs to be said.', icon: '✧', file: 'melody-04.mp3' },
  { id: 'missing-melody', label: 'The Missing Melody', description: 'Reserved for a recommendation from you. ♡', icon: '♪♡', card: 'missing-card' },
  { id: 'silent-bloom', label: 'Silent Bloom', description: "Some moments don't need music.", icon: '❀' }
];
const defaultSoundtrack = 'melody-01';
const guessingGame = { answer: 'melody-03', options: ['melody-01', 'melody-02', 'melody-03', 'melody-04'] };
const audioDirectory = './assets/audio/music/';
const crossfadeSeconds = 1.5;
const audioCues = {
  transition: [62, 69, 74],
  reveal: [60, 67, 72, 76],
  bloom: [69, 76, 81, 84],
  petal: [76, 81],
  heart: [67, 72, 76, 79],
  playful: [74, 77, 72],
  chocolate: [69, 72, 74, 69],
  chime: [84, 88, 91]
};
const sceneTone = { mystery: .42, explanation: .46, leaving: .52, form: .57, hold: .56, explore: .38 };
const localPreferences = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { /* The experience still works with storage blocked. */ }
  }
};

class RoseAudio {
  constructor() {
    const saved = localPreferences.read('eternal-rose-sound-v3', {});
    this.theme = soundtrackThemes.some(theme => theme.id === saved.theme && !theme.card) ? saved.theme : defaultSoundtrack;
    this.volume = typeof saved.volume === 'number' ? Math.max(0, Math.min(1, saved.volume)) : .25;
    this.effects = saved.effects !== false;
    this.invited = false;
    this.enabled = false;
    this.desired = false;
    this.scene = 'mystery';
    this.intensity = sceneTone.mystery;
    this.error = '';
    this.tracks = new Set();
    this.offsets = new Map();
    this.previewOrigin = null;
    this.onchange = () => {};
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        for (const track of [...this.tracks]) if (track !== this.active) this.remove(track);
        this.active?.audio.pause();
      } else if (this.desired && this.active && !this.error) {
        this.context?.resume().catch(() => {});
        this.active.audio.play().catch(() => { this.desired = false; this.onchange(); });
      }
    });
  }

  save() {
    localPreferences.write('eternal-rose-sound-v3', {
      theme: this.previewOrigin ? this.previewOrigin.theme : this.theme, volume: this.volume, effects: this.effects
    });
    this.onchange();
  }

  unlock() {
    this.invited = true;
    this.enabled = true;
    if (!this.context) {
      const AudioEngine = window.AudioContext || window.webkitAudioContext;
      if (AudioEngine) {
        try {
          this.context = new AudioEngine();
          this.context.addEventListener('statechange', () => this.onchange());
          this.musicBus = this.context.createGain();
          this.effectsBus = this.context.createGain();
          this.musicBus.gain.value = 0;
          this.effectsBus.gain.value = 0;
          this.musicBus.connect(this.context.destination);
          this.effectsBus.connect(this.context.destination);
        } catch { this.context = null; }
      }
    }
    this.context?.resume().then(() => this.onchange()).catch(() => {});
    this.mix();
  }

  get playing() {
    return Boolean([...this.tracks].some(track => track.started && !track.audio.paused) &&
      this.volume > 0 && !document.hidden && (!this.context || this.context.state === 'running'));
  }

  ramp(param, value, duration) {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, duration);
  }

  mix() {
    if (this.context) {
      this.ramp(this.musicBus.gain, this.volume * this.intensity, .095);
      this.ramp(this.effectsBus.gain, this.effects ? this.volume * .75 : 0, .065);
    } else {
      for (const track of this.tracks) track.audio.volume = this.volume * this.intensity;
    }
  }

  setScene(scene) {
    this.scene = scene;
    this.intensity = sceneTone[scene] ?? .42;
    this.mix();
  }

  bloom(progress) {
    const level = sceneTone.hold + .21 * progress;
    if (Math.abs(level - this.intensity) < .018) return;
    this.intensity = level;
    this.mix();
  }

  remove(track) {
    if (!this.tracks.delete(track)) return;
    if (track.started) this.offsets.set(track.theme, track.audio.currentTime);
    track.audio.pause();
    track.audio.removeAttribute('src');
    track.audio.load();
    track.gain?.disconnect();
    track.source?.disconnect();
    if (track === this.active) this.active = null;
  }

  fadeOut(track) {
    if (!track) return;
    if (!track.gain || track.audio.paused) {
      this.remove(track);
      return;
    }
    this.ramp(track.gain.gain, 0, crossfadeSeconds / 3);
    setTimeout(() => { if (this.active !== track) this.remove(track); }, crossfadeSeconds * 1000 + 200);
  }

  select(id) {
    if (!soundtrackThemes.some(theme => theme.id === id && !theme.card)) return;
    if (id === this.theme && (id === 'silent-bloom' || this.desired)) return;
    this.theme = id;
    this.error = '';
    if (id === 'silent-bloom') {
      this.unlock();
      this.pause();
    } else {
      this.start();
    }
    this.save();
  }

  start() {
    const theme = soundtrackThemes.find(theme => theme.id === this.theme);
    this.unlock();
    this.error = '';
    this.describeMedia(theme);
    if (!theme.file) { this.onchange(); return; }
    this.desired = true;
    if (this.active?.theme === theme.id) {
      const track = this.active;
      this.playCurrent(track);
      return;
    }
    const old = this.active;
    for (const track of [...this.tracks]) if (track !== old) this.remove(track);
    const audio = new Audio();
    audio.preload = 'none';
    audio.loop = true;
    audio.playsInline = true;
    const track = { theme: theme.id, audio, started: false };
    if (this.context) {
      track.gain = this.context.createGain();
      track.gain.gain.value = 0;
      track.source = this.context.createMediaElementSource(audio);
      track.source.connect(track.gain);
      track.gain.connect(this.musicBus);
    }
    this.tracks.add(track);
    this.active = track;
    audio.addEventListener('loadedmetadata', () => {
      const previous = this.offsets.get(theme.id) ?? 0;
      if (previous > 0 && previous < audio.duration) audio.currentTime = previous;
    }, { once: true });
    audio.addEventListener('playing', () => {
      track.started = true;
      if (track === this.active && this.desired) {
        if (track.gain) this.ramp(track.gain.gain, 1, crossfadeSeconds / 3);
        this.fadeOut(old);
      }
      this.onchange();
    });
    audio.addEventListener('pause', () => this.onchange());
    audio.addEventListener('waiting', () => {
      track.started = false;
      this.onchange();
    });
    audio.addEventListener('error', () => {
      console.warn('Soundtrack failed to load:', theme.file, audio.error && audio.error.code);
      this.fail(track);
    }, { once: true });
    audio.src = audioDirectory + theme.file;
    this.mix();
    if (!track.gain && old) this.remove(old);
    this.playCurrent(track);
    this.onchange();
  }

  playCurrent(track) {
    track.audio.play().catch(error => {
      if (track !== this.active || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        document.addEventListener('pointerdown', () => {
          if (this.desired && this.active === track && !track.started) this.start();
        }, { once: true });
        return;
      }
      console.warn('Soundtrack could not play:', track.theme, error.name, track.audio.error && track.audio.error.code);
      this.fail(track);
    });
  }

  fail(track) {
    if (!track || track !== this.active) return;
    this.desired = false;
    this.error = 'This soundtrack is unavailable. You can choose another theme or keep it quiet.';
    for (const source of [...this.tracks]) this.remove(source);
    this.onchange();
  }

  pause() {
    this.desired = false;
    const active = this.active;
    this.active = null;
    for (const track of [...this.tracks]) if (track !== active) this.remove(track);
    this.fadeOut(active);
    this.onchange();
  }

  quiet() {
    this.invited = true;
    this.enabled = false;
    this.pause();
  }

  describeMedia(theme) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = theme.file && typeof MediaMetadata === 'function'
      ? new MediaMetadata({ title: theme.label, artist: 'Ossu', album: 'The Eternal Rose' })
      : null;
  }

  beginPreview() {
    if (!this.previewOrigin) this.previewOrigin = { theme: this.theme, desired: this.desired };
  }

  preview(id) {
    this.beginPreview();
    this.theme = id;
    this.start();
  }

  endPreview() {
    const origin = this.previewOrigin;
    if (!origin) return;
    this.previewOrigin = null;
    this.theme = origin.theme;
    if (origin.desired) this.start();
    else this.pause();
    this.save();
  }

  cue(name) {
    if (!this.enabled || !this.effects || !this.context ||
        this.context.state !== 'running' || document.hidden) return;
    const now = this.context.currentTime;
    audioCues[name].forEach((pitch, i) => {
      const time = now + i * .093;
      const tone = this.context.createOscillator();
      const envelope = this.context.createGain();
      tone.type = i === 0 && name === 'playful' ? 'triangle' : 'sine';
      tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
      envelope.gain.setValueAtTime(.0001, time);
      envelope.gain.exponentialRampToValueAtTime(name === 'petal' ? .115 : .15, time + .035);
      envelope.gain.exponentialRampToValueAtTime(.0001, time + .51);
      tone.connect(envelope);
      envelope.connect(this.effectsBus);
      tone.start(time);
      tone.stop(time + .53);
      tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
    });
  }
}

const roseAudio = new RoseAudio();
