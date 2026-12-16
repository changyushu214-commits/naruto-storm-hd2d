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
class SoundEngineLegacy {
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


/* =====================================================================
 * SoundEngine v12 — punchy arcade-fighter layer on top of the legacy engine.
 *  - All sounds are ORIGINAL WebAudio synthesis (no samples, no game/anime audio).
 *  - Mixer: sfx / voice / bgm / top buses -> master compressor -> brickwall
 *    limiter -> soft clipper -> master gain.  Ducking during supers.
 *  - Per-character synthesized voices: SFX_V12.voice(charId, kind).
 *  Legacy API (play/tone/noise/modTone/toggleBgm/ensure/sfxOn/bgmOn) preserved.
 * ===================================================================== */
const V12_SFX_IDS = [
  'hit_light','hit','heavy','counter','swing','swing_heavy','slash','blade_clash','kunai_ring',
  'guard','guard_break','dash','jump','land','fastfall','super_flash','super',
  'charge_fire','release_fire','charge_water','release_water','charge_wind','release_wind',
  'charge_lightning','release_lightning','charge_earth','release_earth',
  'charge_ice','release_ice','charge_sand','release_sand','charge_lava','release_lava',
  'charge_ink','release_ink','charge_chakra','release_chakra',
  'explode','explode_big','ko','awaken','select'
];
// per-sound loudness trim so light hits stay audible next to supers (all still pass the limiter)
const V12_LEVEL = { hit_light: 4.2, hit: 3.0, heavy: 1.7, swing: 1.8, swing_heavy: 1.8, guard: 2.6, dash: 1.9, jump: 2.6, land: 3.2, select: 3.8, charge_ink: 1.8, charge_wind: 1.3, charge_water: 1.3, release_fire: 1.2 };
const V12_ELEMENTS = ['fire','water','wind','lightning','earth','ice','sand','lava','ink','chakra'];
const V12_VOICE_KINDS = ['attack','super','hurt','victory','guardbreak'];

function _v12hash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function _v12rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Vowel formants (F1,F2,F3) for an average adult male tract; scaled per character.
const V12_VOWELS = {
  a: [800, 1200, 2500], e: [520, 1850, 2500], i: [300, 2250, 3000], o: [500, 900, 2450], u: [350, 750, 2350],
  A: [700, 1500, 2600] // open "uh/ah" shout
};
// Syllable patterns [consonant, vowel, dur, pitchStartMul, pitchEndMul]
const V12_CRIES = [
  [['h','a',.17,1.25,.92]],
  [['y','a',.11,1,1.15],['h','a',.17,1.3,.9]],
  [['t','o',.10,1,1.05],['r','a',.18,1.2,.88]],
  [['s','e',.10,1,1.1],['h','a',.18,1.25,.9]],
  [['d','a',.12,1.1,1.0],['r','a',.12,1.15,1.0],['',  'A',.17,1.3,.85]],
  [['h','o',.12,1,1.1],['',  'a',.19,1.3,.88]],
  [['k','i',.10,1.05,1.2],['y','a',.18,1.3,.9]],
  [['','u',.10,.95,1.1],['r','a',.20,1.25,.85]]
];
const V12_ARCH = {
  female: /sakura|hinata|tsunade|konan|^ino|tenten|temari|^mei$|sarada|kaguya|haku/,
  kid: /_kid$/,
  elder: /hiruzen|onoki|jiraiya/,
  rasp: /orochimaru|hidan|kakuzu|zabuza|kimimaro/,
  big: /choji|kisame|raikage|killerbee|juubidara|baryon|madara|momoshiki|kurama/,
  ethereal: /kaguya|momoshiki|isshiki|toneri|indra|ashura|juubito|rinne|sixpaths|juubidara/,
  puppet: /sasori|kabuto|sai$|mitsuki/,
  calm: /shikamaru|shino|itachi|neji|shisui|sai$|yamato|kabuto|obito|kakashi|tobirama|gaara/,
  hot: /naruto|guy|rocklee|lee|kiba|boruto|kawaki|killerbee|asuma|hidan|deidara/
};
const V12_AWAKENED_RE = /gate|kcm|sage_|valley|war_|edo_|dms|ems_|cm2|taka_|rinne|kurama_|sixpaths|karma|sixtails|hokage_naruto|baryon|juubidara|juubito/;

class SoundEngine extends SoundEngineLegacy {
  constructor() {
    super();
    this._mixed = false;
    this._voiceLive = [];
    this._profiles = {};
    this._recent = [];
    this._lastVoice = {};
    this.vol = { master: 0.8, sfx: 0.9, voice: 0.95, bgm: 0.42, top: 1.0 };
    SFX_V12._engine = this; // auto-bind for SFX_V12.* helpers
  }

  /* ---------------- Mixer ---------------- */
  ensure() {
    const ctx = super.ensure();
    if (!ctx || this._mixed) return ctx;
    this._mixed = true;
    const t = ctx.currentTime;
    // disconnect legacy chain
    try { this.sfxGain.disconnect(); this.bgmGain.disconnect(); this.compressor.disconnect(); this.masterGain.disconnect(); } catch (e) {}
    const mk = (v) => { const g = ctx.createGain(); g.gain.setValueAtTime(v, t); return g; };
    this.voiceGain = mk(this.vol.voice);
    this.topGain = mk(this.vol.top);
    this.sfxDuck = mk(1); this.bgmDuck = mk(1); this.voiceDuck = mk(1);
    this.sfxGain.gain.setValueAtTime(this.vol.sfx, t);
    this.bgmGain.gain.setValueAtTime(this.bgmOn ? this.vol.bgm : 0.0001, t);
    this.sfxGain.connect(this.sfxDuck); this.bgmGain.connect(this.bgmDuck); this.voiceGain.connect(this.voiceDuck);
    // bus sum (pre-dynamics headroom trim)
    this.busSum = mk(0.7);
    this.sfxDuck.connect(this.busSum); this.bgmDuck.connect(this.busSum); this.voiceDuck.connect(this.busSum); this.topGain.connect(this.busSum);
    // glue compressor
    const c = this.compressor;
    c.threshold.setValueAtTime(-16, t); c.knee.setValueAtTime(14, t); c.ratio.setValueAtTime(5, t);
    c.attack.setValueAtTime(0.002, t); c.release.setValueAtTime(0.14, t);
    this.busSum.connect(c);
    // brickwall limiter
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.setValueAtTime(-5, t); this.limiter.knee.setValueAtTime(0, t);
    this.limiter.ratio.setValueAtTime(20, t); this.limiter.attack.setValueAtTime(0.001, t); this.limiter.release.setValueAtTime(0.08, t);
    c.connect(this.limiter);
    // soft clipper (tanh) — mathematically can never exceed +-1
    this.clip = ctx.createWaveShaper();
    const N = 1024, cv = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; cv[i] = Math.tanh(x * 1.1) / Math.tanh(1.1); }
    this.clip.curve = cv;
    this.limiter.connect(this.clip);
    this.masterGain.gain.setValueAtTime(this.vol.master * 0.9, t);
    this.clip.connect(this.masterGain);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 1024;
    this.masterGain.connect(this.analyser);
    this.masterGain.connect(ctx.destination);
    this._drive = {};
    return ctx;
  }
  _dest(bus) {
    if (bus === 'bgm') return this.bgmGain;
    if (bus === 'voice') return this.voiceGain;
    if (bus === 'top') return this.topGain;
    return this.sfxGain;
  }
  setVolume(o) {
    Object.assign(this.vol, o || {});
    if (!this.ensure()) return;
    const t = this.ctx.currentTime, k = 0.02;
    this.masterGain.gain.setTargetAtTime(this.vol.master * 0.9, t, k);
    this.sfxGain.gain.setTargetAtTime(this.vol.sfx, t, k);
    this.voiceGain.gain.setTargetAtTime(this.vol.voice, t, k);
    if (this.bgmOn) this.bgmGain.gain.setTargetAtTime(this.vol.bgm, t, k);
  }
  toggleBgm(on) { super.toggleBgm(on); if (on && this.bgmGain && this.ctx) this.bgmGain.gain.setTargetAtTime(this.vol.bgm, this.ctx.currentTime, 0.03); }
  /** Duck sfx/bgm/voice under a super. Super sounds use the un-ducked 'top' bus. */
  duck(dur = 1.3, depth = 0.4) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime;
    const dk = (g, d) => { const p = g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(d, t + 0.04); p.setValueAtTime(d, t + dur); p.linearRampToValueAtTime(1, t + dur + 0.45); };
    dk(this.sfxDuck, depth); dk(this.bgmDuck, depth * 0.5); dk(this.voiceDuck, Math.min(1, depth + 0.2));
  }
  getPeak() {
    if (!this.analyser) return 0;
    const a = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(a);
    let m = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; } return m;
  }

  /* ---------------- synthesis helpers ---------------- */
  _shaper(amt) {
    if (!this._drive) this._drive = {};
    const key = amt | 0;
    if (this._drive[key]) return this._drive[key];
    const ws = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; ws[i] = Math.tanh(x * (1 + amt)); }
    return (this._drive[key] = ws);
  }
  /** oscillator layer: type, f0, f1, dur, vol, delay, {lp,lpEnd,hp,q,drive,bus,a,fm:[ratio,depth],pan} */
  _o(type, f0, f1, d, v, at = 0, x = {}) {
    if (!this.ctx) return;
    v *= (this._lvl || 1);
    const ctx = this.ctx, t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    const a = x.a !== undefined ? x.a : Math.min(0.006, d * 0.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.001, v), t + a);
    if (x.swell) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * x.swell); g.gain.linearRampToValueAtTime(0.0005, t + d); }
    else g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    let n = o;
    if (x.fm) { const m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.setValueAtTime(f0 * x.fm[0], t); if (f1 && f1 !== f0) m.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * x.fm[0]), t + d); mg.gain.value = f0 * x.fm[1]; m.connect(mg); mg.connect(o.frequency); m.start(t); m.stop(t + d + 0.03); }
    if (x.drive) { const w = ctx.createWaveShaper(); w.curve = this._shaper(x.drive); n.connect(w); n = w; }
    if (x.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(x.lp, t); if (x.lpEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, x.lpEnd), t + d); f.Q.value = x.q || 0.8; n.connect(f); n = f; }
    if (x.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = x.hp; n.connect(f); n = f; }
    n.connect(g); let out = g;
    if (x.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = x.pan; g.connect(p); out = p; }
    out.connect(this._dest(x.bus || 'sfx'));
    o.start(t); o.stop(t + d + 0.04);
  }
  /** noise layer: dur, vol, f0, f1, filterType, q, delay, {a,swell,bus,drive} */
  _n(d, v, f0, f1, ft = 'bandpass', q = 1, at = 0, x = {}) {
    if (!this.ctx || !this.noiseBuf) return;
    v *= (this._lvl || 1);
    const ctx = this.ctx, t = ctx.currentTime + at;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = d > 1.2;
    const f = ctx.createBiquadFilter(); f.type = ft; f.frequency.setValueAtTime(Math.max(40, f0), t);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + d);
    f.Q.value = q;
    const g = ctx.createGain(); const a = x.a !== undefined ? x.a : 0.003;
    g.gain.setValueAtTime(0.0001, t);
    if (x.swell) { g.gain.linearRampToValueAtTime(v, t + d * x.swell); g.gain.linearRampToValueAtTime(0.0005, t + d); }
    else { g.gain.linearRampToValueAtTime(Math.max(0.001, v), t + a); g.gain.exponentialRampToValueAtTime(0.0006, t + d); }
    s.connect(f); let n = f;
    if (x.drive) { const w = ctx.createWaveShaper(); w.curve = this._shaper(x.drive); f.connect(w); n = w; }
    n.connect(g); g.connect(this._dest(x.bus || 'sfx'));
    s.start(t, Math.random() * 0.4); s.stop(t + d + 0.04);
  }
  /** metallic inharmonic ring (blade/shield/crystal) */
  _ring(base, d, v, at = 0, bus = 'sfx', ratios = [1, 2.76, 5.4, 8.93, 11.34]) {
    ratios.forEach((r, i) => this._o('sine', base * r, base * r * 0.995, d / (1 + i * 0.35), v / (1 + i * 0.5), at, { a: 0.001, bus }));
  }
  _crackles(n, span, v, f, at = 0, bus = 'sfx') {
    for (let i = 0; i < n; i++) this._n(0.012 + Math.random() * 0.02, v * (0.4 + Math.random() * 0.6), f * (0.6 + Math.random() * 1.2), 0, 'bandpass', 3, at + Math.random() * span, { bus, a: 0.001 });
  }

  /* ---------------- SFX ---------------- */
  play(id) {
    if (!this.sfxOn) return;
    if (!this.ensure() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const prev = (id in this.lastPlayTime) ? this.lastPlayTime[id] : -1;
    if (now - prev < 0.02 && id !== 'select') return;
    // polyphony budget: shed low-priority sounds in dense moments
    this._recent = this._recent.filter(t => now - t < 0.12);
    const low = id === 'hit_light' || id === 'swing' || id === 'land' || id === 'jump' || id === 'select' || id === 'dash';
    if (this._recent.length > 14 && low) return;
    if (this._recent.length > 28) return;
    this._recent.push(now);
    this.lastPlayTime[id] = now;
    let m;
    if (V12_SFX_IDS.indexOf(id) >= 0 || (m = /^(charge|release)_(\w+)$/.exec(id)) || V12_ELEMENTS.indexOf(id) >= 0) {
      this._lvl = V12_LEVEL[id] || 1; const ok = this._sfx(id); this._lvl = 1; if (ok) return;
    }
    // legacy-only keys (rasengan, chidori, gentle_fist, paper_bomb ...) still work
    super.play(id);
  }
  jutsu(element, phase) { this.play((phase === 'charge' ? 'charge_' : 'release_') + element); }

  _sfx(id) {
    const o = (...a) => this._o(...a), n = (...a) => this._n(...a);
    switch (id) {
      case 'hit_light':
        o('sine', 240, 62, 0.09, 0.55, 0, { drive: 2 }); n(0.035, 0.4, 3600, 1600, 'bandpass', 1.1); n(0.07, 0.25, 1000, 260, 'lowpass', 0.8);
        o('triangle', 520, 170, 0.055, 0.2); return true;
      case 'hit':
        o('sine', 190, 48, 0.16, 0.7, 0, { drive: 3 }); o('sawtooth', 340, 90, 0.09, 0.2, 0, { lp: 1400, drive: 2 });
        n(0.04, 0.5, 4200, 1200, 'bandpass', 1.1); n(0.12, 0.3, 1400, 200, 'lowpass', 0.8); o('triangle', 620, 200, 0.06, 0.2); return true;
      case 'heavy':
        o('sine', 120, 30, 0.38, 0.95, 0, { drive: 4 }); o('sawtooth', 280, 55, 0.2, 0.3, 0, { lp: 1000, lpEnd: 150, drive: 5 });
        n(0.05, 0.65, 5200, 900, 'bandpass', 0.9); n(0.22, 0.45, 2000, 160, 'lowpass', 0.8); n(0.5, 0.2, 260, 70, 'lowpass', 0.7, 0.03);
        this._ring(380, 0.3, 0.07, 0.01, 'sfx', [1, 1.6, 2.3]); return true;
      case 'counter':
        n(0.14, 0.3, 500, 6000, 'highpass', 0.8, 0, { swell: 0.9 });
        o('sine', 130, 30, 0.42, 1.0, 0.1, { drive: 5 }); n(0.06, 0.7, 5000, 1000, 'bandpass', 0.9, 0.1); n(0.25, 0.45, 2200, 150, 'lowpass', 0.8, 0.1);
        this._ring(1100, 0.5, 0.16, 0.1); o('sawtooth', 2200, 400, 0.18, 0.12, 0.1, { lp: 5000 }); return true;
      case 'swing':
        n(0.13, 0.26, 700, 2800, 'bandpass', 1.8, 0, { swell: 0.55 }); o('triangle', 420, 160, 0.07, 0.07, 0.03); return true;
      case 'swing_heavy':
        n(0.24, 0.38, 300, 2200, 'bandpass', 1.4, 0, { swell: 0.6 }); n(0.2, 0.15, 150, 600, 'lowpass', 1, 0, { swell: 0.5 }); o('sawtooth', 200, 80, 0.2, 0.1, 0.02, { lp: 900 }); return true;
      case 'slash':
        n(0.09, 0.35, 2000, 9000, 'highpass', 0.8, 0, { swell: 0.4 }); n(0.06, 0.25, 4000, 1800, 'bandpass', 2, 0.07);
        this._ring(2100, 0.28, 0.12, 0.07, 'sfx', [1, 2.4, 3.9]); o('sawtooth', 900, 3000, 0.08, 0.08, 0, { lp: 5000 }); return true;
      case 'blade_clash': case 'kunai_ring':
        n(0.035, 0.5, 6000, 2500, 'bandpass', 1, 0); o('sine', 150, 70, 0.1, 0.4, 0, { drive: 2 });
        this._ring(1400, 0.6, 0.2, 0); this._ring(1850, 0.5, 0.12, 0.03, 'sfx', [1, 2.9, 4.7]);
        this._crackles(6, 0.1, 0.18, 7000); return true;
      case 'guard':
        o('sine', 200, 90, 0.12, 0.55, 0, { drive: 2 }); n(0.05, 0.4, 3500, 1200, 'bandpass', 1.3);
        this._ring(1200, 0.22, 0.12, 0.005, 'sfx', [1, 2.3, 4.1]); n(0.1, 0.2, 700, 250, 'lowpass'); return true;
      case 'guard_break':
        o('sine', 100, 26, 0.5, 0.95, 0, { drive: 4 }); n(0.07, 0.7, 6500, 2000, 'highpass', 0.8); n(0.4, 0.3, 4000, 900, 'bandpass', 1.5, 0.02);
        for (let i = 0; i < 16; i++) { const f = 2200 + Math.random() * 6800; o('sine', f, f * 0.97, 0.12 + Math.random() * 0.25, 0.1, Math.random() * 0.28, { a: 0.001 }); }
        this._crackles(14, 0.35, 0.22, 6000); n(0.5, 0.25, 220, 60, 'lowpass', 0.8, 0.05); return true;
      case 'dash':
        n(0.17, 0.3, 350, 4200, 'bandpass', 1.6, 0, { swell: 0.35 }); o('sine', 260, 1100, 0.1, 0.12, 0, { a: 0.01 }); n(0.04, 0.2, 2500, 800, 'bandpass', 1, 0.0); return true;
      case 'jump':
        o('triangle', 230, 520, 0.1, 0.18); n(0.07, 0.15, 900, 2400, 'bandpass', 1.4, 0, { swell: 0.5 }); o('sine', 120, 70, 0.08, 0.2); return true;
      case 'land':
        o('sine', 100, 40, 0.14, 0.6, 0, { drive: 2 }); n(0.09, 0.28, 600, 180, 'lowpass', 0.8); n(0.05, 0.15, 2500, 1000, 'bandpass', 1); return true;
      case 'fastfall':
        o('sawtooth', 1500, 180, 0.25, 0.1, 0, { lp: 2500, lpEnd: 300 }); n(0.25, 0.28, 5000, 700, 'highpass', 0.8, 0, { swell: 0.3 }); o('sine', 700, 120, 0.22, 0.12); return true;
      case 'super_flash': case 'super':
        this.duck(1.4, 0.35);
        o('sawtooth', 140, 1700, 0.55, 0.16, 0, { lp: 600, lpEnd: 6000, bus: 'top', swell: 0.9 }); o('sine', 440, 1760, 0.55, 0.14, 0, { bus: 'top', swell: 0.9 });
        n(0.5, 0.25, 800, 9000, 'bandpass', 2, 0, { bus: 'top', swell: 0.95 });
        o('sine', 90, 24, 0.7, 1.0, 0.52, { bus: 'top', drive: 4 }); n(0.08, 0.7, 7000, 1500, 'highpass', 0.8, 0.52, { bus: 'top' });
        this._ring(880, 1.0, 0.18, 0.52, 'top', [1, 1.5, 2, 3, 4.2]); n(0.7, 0.28, 3000, 400, 'bandpass', 1, 0.52, { bus: 'top' });
        [659.3, 987.8, 1318.5].forEach((f, i) => o('triangle', f, f, 0.8, 0.07, 0.55 + i * 0.04, { bus: 'top' })); return true;
      case 'explode':
        o('sine', 90, 24, 0.6, 1.0, 0, { drive: 5 }); n(0.06, 0.7, 5000, 800, 'bandpass', 0.8); n(0.55, 0.55, 3000, 120, 'lowpass', 0.8, 0.01);
        this._crackles(10, 0.5, 0.2, 2500, 0.1); n(0.8, 0.2, 180, 50, 'lowpass', 0.7, 0.08); return true;
      case 'explode_big':
        this.duck(0.8, 0.5);
        o('sine', 70, 18, 1.1, 1.0, 0, { drive: 6, bus: 'top' }); n(0.08, 0.8, 4500, 600, 'bandpass', 0.8, 0, { bus: 'top' }); n(1.0, 0.6, 2500, 70, 'lowpass', 0.8, 0.01, { bus: 'top' });
        o('sawtooth', 180, 30, 0.7, 0.25, 0, { lp: 800, lpEnd: 90, drive: 5, bus: 'top' }); this._crackles(20, 1.0, 0.2, 2200, 0.15); n(1.4, 0.2, 140, 40, 'lowpass', 0.7, 0.1); return true;
      case 'ko':
        this.duck(1.6, 0.4);
        o('sine', 100, 22, 0.8, 1.0, 0, { drive: 5, bus: 'top' }); n(0.3, 0.6, 4000, 300, 'lowpass', 0.8, 0, { bus: 'top' });
        o('sawtooth', 500, 60, 1.0, 0.14, 0.05, { lp: 1800, lpEnd: 120, bus: 'top' }); this._ring(330, 1.6, 0.14, 0.12, 'top', [1, 2.01, 2.99, 4.2]); return true;
      case 'awaken':
        this.duck(1.6, 0.4);
        o('sawtooth', 90, 540, 1.1, 0.16, 0, { lp: 500, lpEnd: 5000, bus: 'top', swell: 0.85 }); n(1.0, 0.3, 300, 6000, 'bandpass', 1.5, 0, { bus: 'top', swell: 0.9 });
        o('sine', 70, 20, 0.7, 0.95, 1.0, { bus: 'top', drive: 4 }); this._ring(660, 1.2, 0.15, 1.0, 'top'); [0, 1, 2, 3].forEach(i => o('triangle', 220 * Math.pow(1.5, i % 2) * (1 + (i >> 1)), 0, 0.9, 0.06, 1.0 + i * 0.05, { bus: 'top' })); return true;
      case 'select':
        o('triangle', 700, 1050, 0.05, 0.12); o('sine', 1400, 1600, 0.04, 0.06, 0.012); return true;
    }
    const m = /^(charge|release)_(\w+)$/.exec(id);
    if (m) { this._element(m[2], m[1]); return true; }
    if (V12_ELEMENTS.indexOf(id) >= 0) { this._element(id, 'release'); return true; }
    return false;
  }

  _element(el, ph) {
    const o = (...a) => this._o(...a), n = (...a) => this._n(...a);
    const C = ph === 'charge';
    switch (el) {
      case 'fire':
        if (C) { n(0.7, 0.4, 250, 1100, 'lowpass', 1.2, 0, { swell: 0.85 }); o('sawtooth', 70, 130, 0.7, 0.1, 0, { lp: 300, swell: 0.8 }); this._crackles(18, 0.65, 0.16, 3000); }
        else { o('sine', 150, 38, 0.45, 0.8, 0, { drive: 3 }); n(0.5, 0.55, 1800, 220, 'lowpass', 0.9, 0, { a: 0.02 }); n(0.25, 0.3, 4000, 800, 'bandpass', 1, 0); this._crackles(14, 0.5, 0.18, 2800, 0.05); }
        break;
      case 'water':
        if (C) { n(0.7, 0.25, 600, 1800, 'bandpass', 3, 0, { swell: 0.8 }); for (let i = 0; i < 9; i++) { const f = 300 + Math.random() * 500; o('sine', f, f * 2.2, 0.07, 0.12, i * 0.07 + Math.random() * 0.03); } }
        else { n(0.45, 0.5, 5000, 700, 'highpass', 0.8, 0, { a: 0.01 }); n(0.5, 0.4, 1500, 300, 'bandpass', 1.2); o('sine', 130, 45, 0.35, 0.7, 0, { drive: 2 }); for (let i = 0; i < 7; i++) { const f = 500 + Math.random() * 900; o('sine', f, f * 1.8, 0.06, 0.1, 0.05 + i * 0.05); } }
        break;
      case 'wind':
        if (C) { n(0.75, 0.35, 400, 2600, 'bandpass', 4, 0, { swell: 0.85 }); o('sine', 700, 1500, 0.75, 0.07, 0, { swell: 0.8, fm: [2.01, 0.04] }); }
        else { n(0.35, 0.55, 7000, 600, 'bandpass', 1.6, 0, { a: 0.005 }); n(0.3, 0.3, 3000, 8000, 'highpass', 0.8, 0.02, { swell: 0.3 }); o('sine', 1800, 300, 0.25, 0.1); o('sine', 90, 40, 0.2, 0.4); }
        break;
      case 'lightning':
        if (C) { o('sawtooth', 55, 55, 0.7, 0.12, 0, { lp: 600, swell: 0.7, fm: [8, 0.5] }); o('square', 120, 240, 0.7, 0.05, 0, { lp: 1200, swell: 0.8 }); for (let i = 0; i < 20; i++) { const tt = Math.pow(i / 20, 0.6) * 0.65; n(0.014, 0.2 + i * 0.01, 5000 + Math.random() * 4000, 0, 'highpass', 1, tt, { a: 0.0008 }); } }
        else { o('sawtooth', 3200, 120, 0.16, 0.35, 0, { drive: 6, lp: 6000 }); n(0.18, 0.6, 3000, 8000, 'highpass', 0.8, 0, { a: 0.001 }); this._crackles(12, 0.3, 0.3, 6000, 0.03); o('sine', 100, 30, 0.7, 0.8, 0.06, { drive: 3 }); n(0.8, 0.3, 300, 60, 'lowpass', 0.7, 0.08); }
        break;
      case 'earth':
        if (C) { n(0.8, 0.5, 140, 90, 'lowpass', 1, 0, { swell: 0.85 }); o('sawtooth', 42, 55, 0.8, 0.2, 0, { lp: 200, swell: 0.8, fm: [0.5, 0.3] }); for (let i = 0; i < 6; i++) o('triangle', 130 + Math.random() * 120, 60, 0.05, 0.14, 0.1 + i * 0.11 + Math.random() * 0.05); }
        else { o('sine', 80, 28, 0.55, 1.0, 0, { drive: 4 }); n(0.3, 0.55, 900, 120, 'bandpass', 0.9, 0); for (let i = 0; i < 8; i++) { o('triangle', 140 + Math.random() * 200, 50, 0.08, 0.2, 0.03 + Math.random() * 0.3); n(0.04, 0.2, 700 + Math.random() * 900, 0, 'bandpass', 2, 0.03 + Math.random() * 0.3); } n(0.7, 0.25, 250, 60, 'lowpass', 0.8, 0.04); }
        break;
      case 'ice':
        if (C) { n(0.7, 0.18, 5000, 9000, 'highpass', 1, 0, { swell: 0.8 }); for (let i = 0; i < 10; i++) o('sine', 2500 + Math.random() * 4500, 0, 0.18, 0.07, i * 0.065, { a: 0.001 }); o('sine', 900, 1300, 0.7, 0.05, 0, { swell: 0.8 }); }
        else { n(0.05, 0.55, 7000, 3000, 'highpass', 0.8); this._ring(2400, 0.5, 0.14, 0, 'sfx', [1, 1.5, 2.2, 3.1]); for (let i = 0; i < 10; i++) o('sine', 3000 + Math.random() * 5000, 0, 0.1, 0.1, Math.random() * 0.2); o('sine', 110, 40, 0.2, 0.5, 0, { drive: 2 }); }
        break;
      case 'sand':
        if (C) { n(0.8, 0.4, 2500, 1200, 'bandpass', 0.7, 0, { swell: 0.8 }); n(0.8, 0.25, 6000, 4000, 'highpass', 0.6, 0, { swell: 0.7 }); }
        else { n(0.55, 0.55, 3000, 500, 'bandpass', 0.6, 0, { a: 0.02 }); n(0.5, 0.3, 7000, 2000, 'highpass', 0.6); o('sine', 95, 40, 0.3, 0.5, 0, { drive: 2 }); }
        break;
      case 'lava':
        if (C) { n(0.8, 0.45, 120, 300, 'lowpass', 1.5, 0, { swell: 0.85 }); for (let i = 0; i < 6; i++) { const f = 90 + Math.random() * 80; o('sine', f, f * 2.4, 0.12, 0.2, 0.05 + i * 0.12); } this._crackles(10, 0.7, 0.12, 2200); }
        else { o('sine', 90, 25, 0.6, 0.95, 0, { drive: 4 }); n(0.6, 0.5, 1400, 120, 'lowpass', 1.2); this._crackles(14, 0.6, 0.18, 2000, 0.05); for (let i = 0; i < 4; i++) o('sine', 110, 260, 0.14, 0.2, 0.1 + i * 0.12); }
        break;
      case 'ink':
        if (C) { for (let i = 0; i < 12; i++) n(0.05, 0.18, 2500 + Math.random() * 2500, 1200, 'bandpass', 4, i * 0.055 + Math.random() * 0.02, { a: 0.01 }); n(0.7, 0.15, 400, 900, 'bandpass', 2, 0, { swell: 0.7 }); }
        else { n(0.2, 0.4, 3000, 600, 'bandpass', 2, 0, { a: 0.004 }); o('sine', 300, 90, 0.18, 0.4, 0, { drive: 2 }); for (let i = 0; i < 5; i++) o('sine', 400 + Math.random() * 300, 150, 0.06, 0.12, 0.05 + i * 0.05); n(0.3, 0.2, 5000, 2000, 'highpass', 1, 0.05); }
        break;
      case 'chakra': default:
        if (C) { o('sine', 220, 880, 0.75, 0.15, 0, { swell: 0.85, fm: [2, 1.2] }); o('triangle', 330, 1320, 0.75, 0.07, 0.03, { swell: 0.85 }); n(0.7, 0.18, 800, 4000, 'bandpass', 3, 0, { swell: 0.8 }); }
        else { o('sine', 140, 40, 0.4, 0.8, 0, { drive: 3 }); o('sine', 880, 440, 0.4, 0.15, 0, { fm: [3, 1.5] }); n(0.3, 0.4, 5000, 900, 'bandpass', 1.4); this._ring(740, 0.5, 0.1, 0); }
        break;
    }
  }

  /* ---------------- Voices ---------------- */
  profile(charId) {
    const id = String(charId || 'unknown');
    if (this._profiles[id]) return this._profiles[id];
    const r = _v12rng(_v12hash('v12voice:' + id));
    const aw = (typeof window !== 'undefined' && window.V12_AWAKEN_MAP) ? Object.values(window.V12_AWAKEN_MAP).indexOf(id) >= 0 : false;
    const awakened = aw || V12_AWAKENED_RE.test(id);
    const base = id.replace(/_kid$/, '');
    const A = {}; for (const k in V12_ARCH) A[k] = V12_ARCH[k].test(id);
    let f0 = 105 + r() * 40, fs = 0.95 + r() * 0.1, rough = 0.05 + r() * 0.12, breath = 0.1 + r() * 0.15, vib = 0.004 + r() * 0.01, bright = 3000 + r() * 2500, speed = 0.92 + r() * 0.2, sub = 0, aura = 0, nasal = r() * 0.3;
    if (A.female) { f0 = 205 + r() * 70; fs = 1.12 + r() * 0.12; breath += 0.08; rough *= 0.5; }
    if (A.kid || /kid$/.test(id)) { f0 = Math.max(f0, 250) + r() * 60; fs = 1.18 + r() * 0.1; speed += 0.12; rough *= 0.4; if (!A.female) f0 = 250 + r() * 70; }
    if (A.elder) { f0 = 92 + r() * 22; vib = 0.018; rough += 0.22; breath += 0.1; speed -= 0.1; }
    if (A.rasp) { rough += 0.3; breath += 0.12; }
    if (A.big) { f0 *= 0.78; fs *= 0.9; sub += 0.4; }
    if (A.ethereal) { aura = 0.6; vib += 0.006; breath += 0.05; }
    if (A.puppet) { rough += 0.12; nasal += 0.3; vib = 0.001; }
    if (A.calm) { speed -= 0.07; rough *= 0.6; }
    if (A.hot) { speed += 0.1; bright += 800; rough += 0.05; }
    if (awakened) { f0 *= 0.9; rough += 0.22; sub += 0.35; aura = Math.max(aura, 0.55); speed += 0.04; bright += 600; }
    const p = { id, f0, fs, rough: Math.min(0.85, rough), breath: Math.min(0.5, breath), vib, vibRate: 4.5 + r() * 2.5, bright, speed: Math.max(0.75, speed), sub: Math.min(0.8, sub), aura, nasal: Math.min(0.6, nasal), awakened, cry: Math.floor(r() * V12_CRIES.length), cry2: Math.floor(r() * V12_CRIES.length), laugh: r() < 0.5, hurtVowel: ['a', 'o', 'A', 'e'][Math.floor(r() * 4)], archetype: Object.keys(A).filter(k => A[k]).join('+') || 'neutral' };
    return (this._profiles[id] = p);
  }

  _cons(p, c, vg, t, f2, bus) {
    // consonant onset noise burst
    if (!c) return;
    const spec = { h: [f2, 0.05, 'bandpass', 1.2, 0.02], s: [6500, 0.07, 'highpass', 0.8, 0.03], t: [3200, 0.03, 'bandpass', 1.4, 0.004], k: [1800, 0.035, 'bandpass', 1.4, 0.004], d: [900, 0.03, 'lowpass', 1, 0.004], r: [1500, 0.03, 'bandpass', 2, 0.005], y: null, g: [500, 0.04, 'lowpass', 1, 0.004] }[c];
    if (!spec) return;
    this._n(spec[1], c === 'h' || c === 's' ? 0.22 : 0.32, spec[0], 0, spec[2], spec[3], t - this.ctx.currentTime - 0.005, { a: spec[4], bus });
  }

  /** one syllable of glottal source -> 3 formant resonators */
  _syl(p, vg, cons, vow, t0, dur, fa, fb, vol, x = {}) {
    const ctx = this.ctx, t = t0;
    const F = (V12_VOWELS[vow] || V12_VOWELS.a).map(f => f * p.fs);
    const rough = Math.min(0.9, p.rough + (x.rough || 0));
    const out = ctx.createGain();
    const atk = cons === 'h' ? 0.02 : 0.007;
    out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(vol, t + atk);
    out.gain.setValueAtTime(vol * 0.9, t + dur * 0.7); out.gain.exponentialRampToValueAtTime(0.001, t + dur);
    // source: two detuned saws + optional aura (chorus) and sub
    const srcMix = ctx.createGain(); srcMix.gain.value = 0.5;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = p.vibRate; lg.gain.value = fa * (p.vib + (x.vib || 0)); lfo.connect(lg);
    const oscs = [];
    const mkOsc = (type, det, g) => { const o = ctx.createOscillator(); o.type = type; o.detune.value = det; o.frequency.setValueAtTime(fa, t); o.frequency.linearRampToValueAtTime(fb, t + dur * 0.92); lg.connect(o.frequency); const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(srcMix); oscs.push(o); };
    mkOsc('sawtooth', 0, 1); mkOsc('square', 6 + rough * 25, 0.45);
    if (p.aura > 0) { mkOsc('sawtooth', 18, 0.5 * p.aura); mkOsc('sawtooth', -18, 0.5 * p.aura); }
    if (p.sub > 0) { const so = ctx.createOscillator(); so.type = 'sine'; so.frequency.setValueAtTime(fa / 2, t); so.frequency.linearRampToValueAtTime(fb / 2, t + dur * 0.92); const sg = ctx.createGain(); sg.gain.value = p.sub * 0.9; so.connect(sg); sg.connect(out); oscs.push(so); }
    // roughness: amplitude modulation / growl
    const am = ctx.createGain(); am.gain.value = 1 - rough * 0.5;
    const alfo = ctx.createOscillator(), ag = ctx.createGain(); alfo.frequency.value = 38 + (p.id.length % 5) * 7 + rough * 20; ag.gain.value = rough * 0.5; alfo.connect(ag); ag.connect(am.gain);
    srcMix.connect(am);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(9000, p.bright * (x.bright || 1)); am.connect(lp);
    // formants (glide in from 'i' for y-onset)
    const from = cons === 'y' ? V12_VOWELS.i.map(f => f * p.fs) : F;
    const gains = [1, 0.75 + p.nasal * 0.3, 0.4];
    const fsum = ctx.createGain(); fsum.gain.value = 0.9;
    for (let i = 0; i < 3; i++) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = [6, 9, 12][i];
      bp.frequency.setValueAtTime(from[i], t); bp.frequency.linearRampToValueAtTime(F[i], t + Math.min(0.05, dur * 0.4));
      const g = ctx.createGain(); g.gain.value = gains[i] * (i === 0 ? 1.4 : 1.1);
      lp.connect(bp); bp.connect(g); g.connect(fsum);
    }
    fsum.connect(out);
    // breath
    if (p.breath > 0 && this.noiseBuf) {
      const ns = ctx.createBufferSource(); ns.buffer = this.noiseBuf; const nb = ctx.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = F[1]; nb.Q.value = 1.5;
      const ng = ctx.createGain(); ng.gain.value = p.breath * 0.5 * (x.breath || 1); ns.connect(nb); nb.connect(ng); ng.connect(out); ns.start(t, Math.random() * 0.5); ns.stop(t + dur + 0.04);
    }
    let node = out;
    if (rough > 0.3) { const w = ctx.createWaveShaper(); w.curve = this._shaper(2 + rough * 6); out.connect(w); node = w; }
    node.connect(vg);
    lfo.start(t); alfo.start(t); lfo.stop(t + dur + 0.05); alfo.stop(t + dur + 0.05);
    oscs.forEach(o => { o.start(t); o.stop(t + dur + 0.05); });
    this._cons(p, cons, vg, t, F[1], x.bus);
  }

  /**
   * Original synthesized per-character voice. kind: attack|super|hurt|victory|guardbreak
   * Returns duration in seconds (0 when muted/throttled).
   */
  voice(charId, kind = 'attack', opts = {}) {
    if (!this.sfxOn) return 0;
    if (!this.ensure() || !this.ctx) return 0;
    const ctx = this.ctx, now = ctx.currentTime, p = this.profile(charId);
    const key = p.id + kind;
    if (now - (this._lastVoice[key] || -1) < 0.09 && kind !== 'super') return 0;
    this._lastVoice[key] = now;
    const isSuper = kind === 'super';
    const bus = isSuper ? 'top' : 'voice';
    // voice cap: max 3 live non-super voices; fade out the oldest
    this._voiceLive = this._voiceLive.filter(v => v.end > now);
    const nonSuper = this._voiceLive.filter(v => !v.top);
    if (!isSuper && nonSuper.length >= 3) { const v = nonSuper[0]; try { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0.0001, now, 0.01); v.end = now; } catch (e) {} }
    if (isSuper) this._voiceLive.forEach(v => { try { v.g.gain.setTargetAtTime(0.0001, now, 0.02); v.end = now; } catch (e) {} });
    const vg = ctx.createGain(); vg.gain.value = 1; vg.connect(this._dest(bus));
    const t0 = now + 0.005, j = 1 + (Math.random() - 0.5) * 0.08, F0 = p.f0 * j * (opts.pitch || 1), S = p.speed;
    let total = 0;
    const sylls = (list, vol, extra = {}) => { let t = t0; list.forEach(s => { const d = s[2] / S; this._syl(p, vg, s[0], s[1], t, d, F0 * s[3], F0 * s[4], vol * (s[5] || 1), Object.assign({ bus }, extra)); t += d * 0.92; }); total = Math.max(total, t - t0); return t; };
    if (kind === 'attack') {
      sylls(V12_CRIES[p.cry], 0.5, { bright: 1.15 });
    } else if (kind === 'super') {
      this.duck(2.2, 0.35);
      const pre = ctx.createBufferSource(); pre.buffer = this.noiseBuf; const pf = ctx.createBiquadFilter(); pf.type = 'bandpass'; pf.frequency.setValueAtTime(900, t0); pf.frequency.linearRampToValueAtTime(2600, t0 + 0.18); pf.Q.value = 1.2;
      const pg = ctx.createGain(); pg.gain.setValueAtTime(0.0001, t0); pg.gain.linearRampToValueAtTime(0.12 + p.breath * 0.2, t0 + 0.15); pg.gain.linearRampToValueAtTime(0.0005, t0 + 0.2); pre.connect(pf); pf.connect(pg); pg.connect(vg); pre.start(t0); pre.stop(t0 + 0.22);
      const a = V12_CRIES[p.cry], b = V12_CRIES[p.cry2];
      let t = sylls(a.map(s => [s[0], s[1], s[2] * 1.3, s[3] * 0.95, s[4] * 1.05]), 0.55, { bright: 1.2, rough: 0.1 });
      // second chant phrase, slightly higher, then a long held shout with vibrato
      const shift = t - t0 + 0.08; let tt = t0 + shift;
      b.forEach(s => { const d = s[2] * 1.4 / S; this._syl(p, vg, s[0], s[1], tt, d, F0 * s[3] * 1.12, F0 * s[4] * 1.18, 0.6, { bus, bright: 1.25, rough: 0.12 }); tt += d * 0.92; });
      const held = 0.55 / S; const v = b[b.length - 1][1];
      this._syl(p, vg, '', v === 'A' ? 'a' : v, tt, held, F0 * 1.3, F0 * 1.55, 0.7, { bus, bright: 1.3, rough: 0.18, vib: 0.02 });
      this._syl(p, vg, '', v === 'A' ? 'a' : v, tt + held * 0.55, held * 0.6, F0 * 1.55, F0 * 1.0, 0.55, { bus, bright: 1.1, rough: 0.2, vib: 0.03 });
      total = tt + held * 1.15 - t0;
      // low aura sweep underneath
      this._o('sine', F0 * 0.5, F0 * 0.25, total, 0.18, 0, { bus: 'top', swell: 0.5 });
    } else if (kind === 'hurt') {
      const v = p.hurtVowel;
      this._syl(p, vg, 'g', v, t0, 0.2 / S, F0 * 1.35, F0 * 0.75, 0.55, { bus, rough: 0.2, breath: 1.6 });
      if (Math.random() < 0.5) this._syl(p, vg, '', 'u', t0 + 0.17 / S, 0.16 / S, F0 * 0.8, F0 * 0.6, 0.3, { bus, rough: 0.3, breath: 2 });
      total = 0.34 / S;
    } else if (kind === 'victory') {
      if (p.laugh) {
        sylls([['h', 'a', .1, 1.0, 1.0], ['h', 'a', .1, 1.1, 1.1], ['h', 'a', .1, 1.2, 1.2], ['h', 'a', .26, 1.35, 1.25]], 0.48, { bright: 1.1, vib: 0.01 });
      } else {
        sylls([['y', 'o', .12, 0.95, 1.1], ['s', 'a', .1, 1.15, 1.2], ['', 'A', .34, 1.3, 1.05]], 0.5, { bright: 1.05, vib: 0.012 });
      }
    } else if (kind === 'guardbreak') {
      this._syl(p, vg, '', 'A', t0, 0.1 / S, F0 * 1.2, F0 * 1.75, 0.55, { bus, rough: 0.35, breath: 1.4 });
      this._syl(p, vg, 'g', 'a', t0 + 0.09 / S, 0.2 / S, F0 * 1.7, F0 * 0.9, 0.55, { bus, rough: 0.4, breath: 1.8 });
      total = 0.3 / S;
    } else { vg.disconnect(); return 0; }
    this._voiceLive.push({ g: vg, end: now + total + 0.15, top: isSuper });
    return total;
  }
}

/* Public facade: SFX_V12 (auto-binds to the engine the game creates, or lazily creates one). */
var SFX_V12 = {
  _engine: null,
  engine() { if (!this._engine) new SoundEngine(); return this._engine; },
  attach(e) { this._engine = e; return this; },
  play(id) { this.engine().play(id); },
  jutsu(el, phase) { this.engine().jutsu(el, phase); },
  voice(charId, kind) { return this.engine().voice(charId, kind); },
  profile(charId) { return this.engine().profile(charId); },
  duck(d, depth) { this.engine().duck(d, depth); },
  setVolume(o) { this.engine().setVolume(o); },
  getPeak() { return this.engine().getPeak(); },
  SFX_IDS: V12_SFX_IDS, ELEMENTS: V12_ELEMENTS, VOICE_KINDS: V12_VOICE_KINDS
};

/* Optional state watcher: derives voices/land/fast-fall from fighter state transitions so the game
 * only needs one hook:  SFX_V12.watch(() => [p1, p2] | null). Uses documented f.state names. */
SFX_V12.voiceId = function (f) {
  const d = f && f.def || {}; if (!f) return 'unknown';
  if (f.awakened) return d.awakenSpriteId || (window.V12_AWAKEN_MAP && window.V12_AWAKEN_MAP[d.id]) || d.id;
  return d.id || 'unknown';
};
SFX_V12.watch = function (getFighters) {
  if (this._watching) { this._getF = getFighters; return; }
  this._watching = true; this._getF = getFighters; const mem = new WeakMap();
  const SUPER = { super: 1, upSuper: 1, downSuper: 1 }, AIR = { jump: 1, fall: 1, airAtk: 1, airAtk2: 1, airAtk3: 1, airDownAtk: 1, airSpec: 1 };
  const BIG = { atk3: 1, atk4: 1, fwdAtk: 1, upAtk: 1, upAtk2: 1, upAtk3: 1, downAtk: 1, downAtk2: 1, downAtk3: 1, airAtk3: 1, airDownAtk: 1, spec: 1, upSpec: 1, subSpec: 1, airSpec: 1 };
  const self = this;
  (function loop() {
    try {
      const e = self._engine, list = self._getF && self._getF();
      if (e && e.ctx && list) for (const f of list) {
        if (!f) continue; const m = mem.get(f) || {}; const st = f.state, id = SFX_V12.voiceId(f);
        if (m.st !== st) {
          if (SUPER[st]) e.voice(id, 'super');
          else if (st === 'awaken') e.voice(id, 'super');
          else if (st === 'guardBreak') e.voice(id, 'guardbreak');
          else if (st === 'victory') e.voice(id, 'victory');
          else if (st === 'hurt' || st === 'knockdown') { if (Math.random() < 0.7) e.voice(id, 'hurt'); }
          else if (BIG[st]) { if (Math.random() < 0.6) e.voice(id, 'attack'); }
          if (m.st && AIR[m.st] && !AIR[st] && st !== 'hurt' && st !== 'knockdown' && st !== 'guardBreak') e.play('land');
          m.st = st;
        }
        if (f.fastFall && !m.ff) e.play('fastfall'); m.ff = !!f.fastFall;
        mem.set(f, m);
      }
    } catch (err) {}
    (typeof requestAnimationFrame === 'function') && requestAnimationFrame(loop);
  })();
};
if (typeof window !== 'undefined') { window.SFX_V12 = SFX_V12; window.SoundEngineV12 = SoundEngine; }
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SoundEngine, SoundEngineLegacy, SFX_V12 };
}
