/**
 * Naruto Storm HD-2D — SoundEngine v2
 * Multi-layered WebAudio synthesizer for authentic Naruto shinobi SFX & Japanese Rock BGM.
 *
 * Drop-in replacement for `class SoundEngine` in naruto_storm_30_hd2d.html (L675-827).
 * Backward compatible with all existing `sfx.play(id)` keys, `sfx.sfxOn`, `sfx.bgmOn`,
 * `sfx.toggleBgm(on)`, `sfx.ensure()`, `sfx.tone(...)`, and `sfx.noise(...)`.
 *
 * Anti-clipping: All audio routes through a master DynamicsCompressorNode + masterGain.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.compressor = null;
    this.noiseBuf = null;

    this.sfxOn = true;
    this.bgmOn = false;
    this.bgmTimer = null;
    this.step = 0;
    this.lastPlayTime = {};
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      // Master dynamics compressor & limiter chain — prevents clipping during frantic combos
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.82, this.ctx.currentTime);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.92, this.ctx.currentTime);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.setValueAtTime(0.42, this.ctx.currentTime);

      this.sfxGain.connect(this.compressor);
      this.bgmGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-allocate reusable 1.5s white noise buffer (zero per-hit GC spikes at 60fps)
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 1.5);
      this.noiseBuf = this.ctx.createBuffer(1, len, sr);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _dest(bus) {
    return bus === 'bgm' ? this.bgmGain : this.sfxGain;
  }

  tone(freq, dur, type = 'square', vol = 0.12, endFreq = null, delay = 0, opts = {}) {
    const bus = opts.bus || 'sfx';
    if (bus === 'sfx' && !this.sfxOn) return;
    if (bus === 'bgm' && !this.bgmOn) return;
    if (!this.ensure() || !this.ctx) return;

    const t0 = this.ctx.currentTime + Math.max(0, delay);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    o.type = type;
    const fStart = Math.max(20, freq);
    o.frequency.setValueAtTime(fStart, t0);
    if (endFreq !== null && endFreq !== undefined) {
      o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + Math.max(0.01, dur));
    }
    if (opts.detune) o.detune.setValueAtTime(opts.detune, t0);

    const atk = opts.attack !== undefined ? opts.attack : Math.min(0.008, dur * 0.2);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t0 + Math.max(0.002, atk));
    if (opts.sustain) {
      g.gain.setValueAtTime(Math.max(0.001, vol * 0.8), t0 + dur * 0.65);
    }
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + Math.max(0.015, dur));

    if (opts.filterFreq) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = opts.filterType || 'lowpass';
      flt.frequency.setValueAtTime(opts.filterFreq, t0);
      if (opts.filterEndFreq) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEndFreq), t0 + dur);
      }
      flt.Q.value = opts.filterQ || 1.2;
      o.connect(flt);
      flt.connect(g);
    } else {
      o.connect(g);
    }

    g.connect(this._dest(bus));
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  noise(dur, vol = 0.14, freq = 350, ftype = 'highpass', q = 1.0, delay = 0, opts = {}) {
    const bus = opts.bus || 'sfx';
    if (bus === 'sfx' && !this.sfxOn) return;
    if (bus === 'bgm' && !this.bgmOn) return;
    if (!this.ensure() || !this.ctx || !this.noiseBuf) return;

    const t0 = this.ctx.currentTime + Math.max(0, delay);
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = dur > 1.2;
    const offset = Math.random() * 0.35;

    const f = this.ctx.createBiquadFilter();
    f.type = ftype;
    f.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (opts.endFreq) {
      f.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), t0 + dur);
    }
    f.Q.value = q;

    const g = this.ctx.createGain();
    const atk = opts.attack !== undefined ? opts.attack : 0.004;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + Math.max(0.015, dur));

    s.connect(f);
    f.connect(g);
    g.connect(this._dest(bus));
    s.start(t0, offset);
    s.stop(t0 + dur + 0.03);
  }

  // Optional FM / LFO-modulated layer for swirling chakra, beast growls, or metallic vibrato
  modTone(carrierFreq, modFreq, modDepth, dur, type = 'sine', vol = 0.12, endCarrier = null, delay = 0, bus = 'sfx') {
    if (bus === 'sfx' && !this.sfxOn) return;
    if (bus === 'bgm' && !this.bgmOn) return;
    if (!this.ensure() || !this.ctx) return;

    const t0 = this.ctx.currentTime + Math.max(0, delay);
    const car = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modG = this.ctx.createGain();
    const g = this.ctx.createGain();

    car.type = type;
    car.frequency.setValueAtTime(Math.max(20, carrierFreq), t0);
    if (endCarrier) car.frequency.exponentialRampToValueAtTime(Math.max(20, endCarrier), t0 + dur);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(Math.max(1, modFreq), t0);
    modG.gain.setValueAtTime(modDepth, t0);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t0 + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);

    mod.connect(modG);
    modG.connect(car.frequency);
    car.connect(g);
    g.connect(this._dest(bus));

    car.start(t0);
    mod.start(t0);
    car.stop(t0 + dur + 0.03);
    mod.stop(t0 + dur + 0.03);
  }

  play(id) {
    if (!this.sfxOn) return;
    if (!this.ensure() || !this.ctx) return;

    // Micro anti-spam throttle (18ms per identical key) so multi-hits stay punchy, never muddy
    const now = this.ctx.currentTime;
    const prev = this.lastPlayTime[id] || 0;
    if (now - prev < 0.018 && id !== 'select') return;
    this.lastPlayTime[id] = now;

    switch (id) {
      case 'swing': // Crisp shinobi air-whip
        this.noise(0.07, 0.12, 1650, 'bandpass', 2.4, 0, { endFreq: 720 });
        this.tone(460, 0.055, 'triangle', 0.075, 165);
        break;

      case 'slash': // Sharp kunai/katana blade cut + steel shimmer
        this.noise(0.095, 0.16, 2600, 'highpass', 1.2, 0, { endFreq: 1200 });
        this.tone(2150, 0.075, 'sine', 0.095, 1080);
        this.tone(3320, 0.055, 'triangle', 0.05, 1890, 0.008);
        this.tone(760, 0.09, 'sawtooth', 0.07, 210);
        break;

      case 'kunai_ring': // Crisp metallic kunai / shuriken clang with bright inharmonic overtones
        this.tone(2280, 0.16, 'sine', 0.11, 2190);
        this.tone(3640, 0.13, 'triangle', 0.085, 3520, 0.004);
        this.tone(5480, 0.09, 'sine', 0.055, 5200, 0.006);
        this.noise(0.045, 0.13, 3800, 'highpass', 1.6);
        break;

      case 'hit': // Punchy Naruto taijutsu impact (sub-bass thump + body slap + crisp crack)
        this.tone(210, 0.09, 'sine', 0.25, 44);
        this.tone(145, 0.065, 'triangle', 0.19, 50);
        this.noise(0.055, 0.22, 1050, 'bandpass', 1.5);
        this.noise(0.025, 0.14, 2900, 'highpass', 1.0);
        break;

      case 'heavy': // Devastating anime smash (deep taiko boom + bone-crunch + impact ring)
        this.tone(165, 0.20, 'sine', 0.30, 28);
        this.tone(102, 0.16, 'sawtooth', 0.18, 26, 0, { filterFreq: 420 });
        this.noise(0.15, 0.28, 460, 'lowpass', 1.1);
        this.noise(0.075, 0.22, 2100, 'bandpass', 2.2, 0.008);
        this.tone(920, 0.08, 'triangle', 0.08, 320, 0.01);
        break;

      case 'guard': // Sharp kunai-parry metallic clang
        this.tone(1740, 0.10, 'triangle', 0.13, 1180);
        this.tone(2640, 0.08, 'sine', 0.095, 1920, 0.005);
        this.tone(4120, 0.05, 'sine', 0.045, 3400, 0.008);
        this.noise(0.045, 0.11, 2800, 'highpass');
        break;

      case 'guard_break': // Shattering shield glass/crystal crunch + heavy bass crack!
        this.tone(180, 0.22, 'sawtooth', 0.24, 38, 0, { filterFreq: 680 });
        this.noise(0.16, 0.26, 2600, 'bandpass', 1.4, 0, { endFreq: 900 });
        for (let i = 0; i < 5; i++) {
          const f = 1900 + ((i * 613) % 2400);
          this.tone(f, 0.09, 'triangle', 0.08, f * 0.72, i * 0.022);
        }
        this.tone(92, 0.26, 'sine', 0.26, 28, 0.015);
        break;

      case 'jump': // Agile ninja air kick-off
        this.noise(0.055, 0.07, 1300, 'bandpass', 2.0, 0, { endFreq: 2100 });
        this.tone(250, 0.09, 'sine', 0.075, 540);
        break;

      case 'dash': // Shunshin high-speed body-flicker zip
        this.noise(0.12, 0.15, 1850, 'bandpass', 2.6, 0, { endFreq: 3400 });
        this.tone(540, 0.095, 'triangle', 0.085, 1080);
        this.tone(1120, 0.06, 'sine', 0.045, 620, 0.025);
        break;

      case 'sub':
      case 'sub_wood': // Iconic Kawarimi wooden log "KATA/PON!" + smoke "BOFU!"
        // Crisp hollow wooden clack double-knock
        this.tone(520, 0.042, 'sine', 0.24, 210);
        this.tone(790, 0.032, 'triangle', 0.16, 360, 0.012);
        this.tone(380, 0.045, 'sine', 0.18, 170, 0.038);
        this.noise(0.025, 0.14, 1450, 'bandpass', 4.0);
        // Low-mid smoke poof "ボフッ"
        this.noise(0.18, 0.22, 560, 'bandpass', 0.9, 0.028, { endFreq: 210 });
        this.tone(125, 0.12, 'sine', 0.16, 48, 0.03);
        break;

      case 'seal': // Iconic Naruto hand-seal double clap + chakra chime
        this.noise(0.032, 0.16, 1600, 'bandpass', 2.8);
        this.tone(920, 0.065, 'triangle', 0.11, 1380, 0.02);
        this.noise(0.028, 0.12, 1950, 'bandpass', 3.2, 0.06);
        this.tone(1380, 0.12, 'sine', 0.10, 1840, 0.07);
        break;

      case 'rasengan': // High-RPM swirling wind-turbine howl + deep chakra core hum
        this.noise(0.32, 0.20, 950, 'bandpass', 4.2, 0, { endFreq: 2400 });
        this.modTone(340, 26, 75, 0.30, 'sawtooth', 0.12, 920);
        this.tone(680, 0.26, 'sine', 0.11, 1480, 0.035);
        this.tone(118, 0.28, 'sine', 0.17, 165, 0); // Low-frequency energy core
        break;

      case 'rasenshuriken': // Ultra-high-frequency wind-blade shriek + nuclear sub-bass drop
        this.noise(0.42, 0.24, 1900, 'bandpass', 5.5, 0, { endFreq: 4400 });
        this.modTone(1580, 42, 180, 0.38, 'sawtooth', 0.11, 3100);
        this.tone(760, 0.34, 'triangle', 0.11, 1620, 0.025);
        this.tone(95, 0.40, 'sine', 0.22, 34, 0.04); // Nuclear bass core
        break;

      case 'chidori': // Iconic "1,000 chirping birds" rapid high-freq chirps + electric crackle
        this.noise(0.32, 0.18, 3100, 'highpass', 1.6);
        for (let c = 0; c < 9; c++) {
          const f1 = 2350 + ((c * 577) % 2100);
          const f2 = 1450 + ((c * 823) % 1750);
          this.tone(f1, 0.038, 'sine', 0.09, f2, c * 0.031);
        }
        this.modTone(230, 58, 95, 0.28, 'sawtooth', 0.095, 165);
        break;

      case 'sharingan': // Classic Sharingan "Wub—Shing!" deep phase resonance + crystalline spin
        this.tone(160, 0.32, 'sine', 0.18, 92);
        this.tone(165, 0.32, 'triangle', 0.14, 98, 0, { detune: 14 }); // Phase-beating resonance
        this.modTone(820, 18, 90, 0.15, 'sine', 0.14, 1760, 0.03);
        this.tone(1680, 0.18, 'sine', 0.12, 620, 0.11);
        this.tone(2420, 0.14, 'triangle', 0.075, 1980, 0.14);
        break;

      case 'byakugan': // Crisp pure high-frequency Byakugan ocular pulse + air shock
        this.tone(1320, 0.14, 'sine', 0.13, 2640);
        this.tone(1980, 0.18, 'sine', 0.10, 2960, 0.03);
        this.tone(3520, 0.22, 'triangle', 0.07, 3120, 0.06);
        this.noise(0.11, 0.13, 2200, 'bandpass', 3.5, 0.01, { endFreq: 4200 });
        this.tone(140, 0.15, 'sine', 0.16, 58, 0);
        break;

      case 'gentle_fist': // Hyuga pinpoint Tenketsu rapid palm strikes
        for (let i = 0; i < 3; i++) {
          const d = i * 0.052;
          this.tone(310 + i * 55, 0.055, 'sine', 0.20, 72, d);
          this.tone(1480 + i * 240, 0.045, 'triangle', 0.09, 920, d + 0.004);
          this.noise(0.032, 0.14, 1700, 'bandpass', 2.4, d);
        }
        break;

      case 'shadow_bind': // Nara eerie low-frequency shadow stretch & tether
        this.modTone(115, 12, 24, 0.34, 'sawtooth', 0.15, 58, 0, 'sfx');
        this.tone(220, 0.28, 'triangle', 0.11, 155, 0.04, { filterFreq: 520 }); // Tritone creep
        this.noise(0.30, 0.16, 360, 'bandpass', 3.0, 0.02, { endFreq: 160 });
        break;

      case 'fang_drill': // Fang Over Fang high-speed spinning wind drill + beastly growl
        this.modTone(125, 34, 48, 0.32, 'sawtooth', 0.17, 190); // Beastly growl
        this.noise(0.34, 0.22, 720, 'bandpass', 3.6, 0, { endFreq: 2600 }); // Drilling vortex
        this.tone(420, 0.28, 'triangle', 0.10, 1180, 0.03);
        break;

      case 'bug_swarm': // Aburame dense fluttering insect buzz (filtered noise + AM drone)
        this.noise(0.38, 0.19, 1350, 'bandpass', 2.8, 0, { endFreq: 2100 });
        this.modTone(290, 44, 65, 0.36, 'sawtooth', 0.09, 340);
        this.modTone(435, 52, 80, 0.34, 'square', 0.055, 490, 0.02);
        break;

      case 'boulder_roll': // Choji heavy Human Boulder rolling rumble + rhythmic thuds
        this.noise(0.40, 0.24, 240, 'lowpass', 1.4);
        for (let i = 0; i < 4; i++) {
          this.tone(112 - i * 8, 0.11, 'sine', 0.24, 34, i * 0.085);
          this.tone(78, 0.09, 'triangle', 0.14, 28, i * 0.085 + 0.01);
        }
        break;

      case 'gates_open': // Eight Gates pressurized steam eruption + double heartbeat sub-bass!
        // Heartbeat lub-dub
        this.tone(96, 0.10, 'sine', 0.28, 32, 0);
        this.tone(118, 0.14, 'sine', 0.30, 28, 0.095);
        // High-pressure emerald/crimson steam burst
        this.noise(0.42, 0.26, 980, 'bandpass', 1.8, 0.08, { endFreq: 3200 });
        this.tone(190, 0.36, 'sawtooth', 0.16, 960, 0.08, { filterFreq: 1800 });
        this.tone(380, 0.32, 'triangle', 0.12, 1420, 0.12);
        break;

      case 'sand_wave': // Gaara coarse granular surging sand wall
        this.noise(0.38, 0.24, 620, 'bandpass', 1.1, 0, { endFreq: 1450 });
        this.noise(0.34, 0.16, 2200, 'highpass', 0.9, 0.02); // Coarse sand grit
        this.tone(115, 0.32, 'sine', 0.19, 48);
        break;

      case 'paper_bomb': // Kibaku Fuda sizzling fuse hiss + violent chain detonation!
        this.noise(0.12, 0.16, 4200, 'highpass', 1.5, 0, { endFreq: 5600 }); // Fuse sizzle
        this.tone(1450, 0.09, 'sawtooth', 0.07, 2200, 0.01);
        // Detonation boom
        this.noise(0.36, 0.30, 220, 'lowpass', 1.0, 0.10);
        this.tone(130, 0.32, 'sawtooth', 0.24, 24, 0.10, { filterFreq: 520 });
        this.tone(76, 0.38, 'sine', 0.28, 22, 0.10);
        break;

      case 'scroll_summon': // Twin scroll unfurl snap + Kuchiyose summoning slam "PON!"
        this.noise(0.06, 0.16, 2600, 'bandpass', 2.2, 0, { endFreq: 1400 }); // Scroll snap
        this.tone(760, 0.05, 'triangle', 0.10, 1240, 0.02);
        // Heavy Kuchiyose ground slam + white smoke eruption
        this.tone(145, 0.24, 'sine', 0.30, 28, 0.08);
        this.noise(0.28, 0.24, 480, 'lowpass', 1.1, 0.08);
        this.tone(360, 0.12, 'triangle', 0.14, 120, 0.09);
        break;

      case 'fire': // Roaring Katon fireball surge
        this.noise(0.34, 0.25, 360, 'lowpass', 1.4, 0, { endFreq: 160 });
        this.noise(0.26, 0.14, 1100, 'bandpass', 1.6, 0.02);
        this.tone(148, 0.26, 'sawtooth', 0.13, 66, 0, { filterFreq: 480 });
        break;

      case 'water': // Pressurized Suiton torrent wave
        this.noise(0.34, 0.22, 880, 'bandpass', 1.3, 0, { endFreq: 1850 });
        this.tone(210, 0.26, 'sine', 0.11, 420);
        this.noise(0.22, 0.12, 2400, 'highpass', 1.0, 0.05);
        break;

      case 'shinra': // Almighty Push / Gravity bass drop + sonic shockwave
        this.tone(300, 0.14, 'sine', 0.22, 42);
        this.tone(98, 0.42, 'sawtooth', 0.22, 24, 0.055, { filterFreq: 440 });
        this.noise(0.34, 0.27, 280, 'lowpass', 1.1, 0.055);
        this.tone(62, 0.44, 'sine', 0.26, 22, 0.06);
        break;

      case 'beam':
        this.noise(0.26, 0.17, 620, 'bandpass', 1.9, 0, { endFreq: 1400 });
        this.tone(270, 0.25, 'sawtooth', 0.12, 720, 0, { filterFreq: 1500 });
        break;

      case 'super':
        this.play('seal');
        this.tone(260, 0.22, 'sawtooth', 0.14, 960, 0.06, { filterFreq: 1800 });
        this.tone(520, 0.28, 'triangle', 0.12, 1260, 0.12);
        break;

      case 'awaken': // Dramatic shinobi awakening chakra surge
        this.tone(140, 0.40, 'sawtooth', 0.18, 780, 0, { filterFreq: 1400 });
        this.tone(280, 0.36, 'triangle', 0.14, 1180, 0.05);
        this.tone(72, 0.42, 'sine', 0.24, 40, 0);
        this.noise(0.32, 0.22, 380, 'lowpass', 1.2);
        break;

      case 'charge':
        this.tone(290, 0.085, 'sine', 0.06, 540);
        this.noise(0.07, 0.04, 1200, 'bandpass', 2.4);
        break;

      case 'explode':
        this.noise(0.42, 0.30, 180, 'lowpass');
        this.tone(110, 0.38, 'sawtooth', 0.25, 22, 0, { filterFreq: 460 });
        this.tone(68, 0.44, 'sine', 0.28, 22);
        this.noise(0.18, 0.16, 1200, 'bandpass', 1.2, 0.02);
        break;

      case 'ko':
        this.noise(0.48, 0.30, 150, 'lowpass');
        this.tone(155, 0.50, 'sawtooth', 0.24, 26, 0, { filterFreq: 520 });
        this.tone(82, 0.58, 'sine', 0.28, 22, 0.04);
        break;

      case 'bijuu_roar': // Six-Tails Skeletal Kyuubi ferocious guttural roar + dark Bijuu-dama charge!
        this.modTone(86, 22, 34, 0.52, 'sawtooth', 0.24, 44);
        this.modTone(164, 31, 56, 0.46, 'sawtooth', 0.16, 78, 0.02);
        this.tone(58, 0.56, 'sine', 0.28, 26, 0.04); // Deep seismic sub-bass roar
        this.noise(0.48, 0.24, 320, 'bandpass', 1.4, 0.02, { endFreq: 130 });
        this.tone(420, 0.26, 'triangle', 0.09, 145, 0.06, { filterFreq: 900 });
        break;

      case 'ult_finish': // Iconic Storm-style ULTIMATE FINISH dramatic gong + time-stop drop + heroic chord!
        // Time-stop sub-bass drop
        this.tone(190, 0.55, 'sine', 0.30, 26);
        this.tone(95, 0.65, 'sawtooth', 0.20, 22, 0.03, { filterFreq: 420 });
        this.noise(0.45, 0.26, 240, 'lowpass', 1.0, 0.02);
        // Dramatic Japanese gong / heroic brass resonance (E minor pentatonic chord shimmer)
        this.tone(329.6, 0.72, 'triangle', 0.12, 327.0, 0.08, { sustain: true });
        this.tone(493.9, 0.72, 'sine', 0.10, 491.0, 0.10, { sustain: true });
        this.tone(659.3, 0.76, 'triangle', 0.09, 656.0, 0.12, { sustain: true });
        this.tone(1318.5, 0.45, 'sine', 0.06, 1290.0, 0.14);
        break;

      case 'select':
        this.tone(660, 0.045, 'triangle', 0.08, 990);
        this.tone(1320, 0.035, 'sine', 0.04, 1480, 0.015);
        break;

      default:
        this.tone(440, 0.06, 'triangle', 0.08, 320);
        break;
    }
  }

  /**
   * Energetic Naruto-style Japanese Pentatonic Rock BGM:
   * - Shamisen plucked pentatonic riff (E - G - A - B - D - E)
   * - Taiko low boom + crisp rim-click / shime-daiko syncopated percussion
   * - Shakuhachi airy sustained flute phrases
   * - Tight rock bassline
   * Routed through bgmGain -> DynamicsCompressor -> masterGain (zero clipping, instant toggle).
   */
  toggleBgm(on) {
    this.bgmOn = !!on;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (!this.bgmOn) {
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.02);
      }
      return;
    }
    if (!this.ensure() || !this.ctx) return;
    this.bgmGain.gain.setTargetAtTime(0.42, this.ctx.currentTime, 0.03);

    // 32-step (2-bar 16th-note) energetic Japanese rock pentatonic motif (E minor / In-Yo pentatonic)
    // 0 = rest
    const shamisen = [
      329.6, 0, 392.0, 440.0,  493.9, 0, 440.0, 392.0,
      329.6, 392.0, 440.0, 0,  587.3, 493.9, 440.0, 392.0,
      329.6, 0, 493.9, 587.3,  659.3, 0, 587.3, 493.9,
      440.0, 493.9, 587.3, 493.9, 440.0, 392.0, 329.6, 293.7
    ];
    // Driving rock bass (changes every 2 steps)
    const bass = [
      82.4, 82.4, 82.4, 98.0,  110.0, 110.0, 98.0, 82.4,
      82.4, 82.4, 123.5, 110.0, 146.8, 123.5, 110.0, 98.0
    ];
    // Shakuhachi long soaring notes on bar accents (every 8 steps)
    const shakuhachi = [659.3, 587.3, 784.0, 659.3];

    const stepMs = 138; // ~108.7 BPM 16th-note pulse — upbeat Naruto battle tempo
    this.bgmTimer = setInterval(() => {
      if (!this.bgmOn || !this.ctx || this.ctx.state !== 'running') return;
      const st = this.step % 32;

      // 1. Shamisen sharp percussive pluck
      const sm = shamisen[st];
      if (sm > 0) {
        this.tone(sm, 0.11, 'sawtooth', 0.055, sm * 0.992, 0, {
          bus: 'bgm',
          attack: 0.003,
          filterFreq: 2100,
          filterEndFreq: 680,
          filterQ: 2.2
        });
        this.tone(sm * 2, 0.045, 'triangle', 0.025, sm * 1.98, 0, { bus: 'bgm', attack: 0.002 });
      }

      // 2. Driving bass groove
      if (st % 2 === 0) {
        const b = bass[Math.floor(st / 2) % bass.length];
        this.tone(b, 0.18, 'triangle', 0.085, b * 0.97, 0, {
          bus: 'bgm',
          attack: 0.005,
          filterFreq: 420
        });
      }

      // 3. Taiko drums (deep O-daiko boom + crisp shime-daiko / wood rim clack)
      if (st % 8 === 0 || st % 8 === 3 || st === 14 || st === 30) {
        const strong = st % 8 === 0;
        this.tone(strong ? 112 : 96, strong ? 0.16 : 0.11, 'sine', strong ? 0.16 : 0.10, 38, 0, { bus: 'bgm' });
        this.noise(0.05, strong ? 0.065 : 0.04, 340, 'lowpass', 1.0, 0, { bus: 'bgm' });
      }
      if (st % 4 === 2 || st === 7 || st === 15 || st === 23 || st === 31) {
        // Shime-daiko / hi-hat crisp strike
        this.noise(0.038, st % 4 === 2 ? 0.055 : 0.032, 2400, 'bandpass', 2.4, 0, { bus: 'bgm' });
        if (st === 15 || st === 31) {
          this.tone(860, 0.032, 'triangle', 0.045, 520, 0, { bus: 'bgm' }); // Hyoshigi wood clack turnaround!
        }
      }

      // 4. Shakuhachi airy sustained Japanese flute phrase
      if (st % 8 === 0) {
        const fl = shakuhachi[Math.floor(st / 8) % shakuhachi.length];
        this.modTone(fl, 5.2, 7.5, 0.68, 'sine', 0.042, fl * 1.005, 0.02, 'bgm');
        this.noise(0.18, 0.022, fl * 2.1, 'bandpass', 5.0, 0.01, { bus: 'bgm', attack: 0.04 });
      }

      this.step = (this.step + 1) % 1024;
    }, stepMs);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SoundEngine };
}
