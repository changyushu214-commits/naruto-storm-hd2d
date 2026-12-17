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


// Auto-generated from work/team6_audit/moves_audit_v12.md + work/_v132_audit/all94.json by work/team11_audio/build_jp_moves.py
// 7 DISTINCT canon Japanese move names (spec/upSpec/subSpec/super/upSuper/downSuper/airSuper) + awaken for all 99 forms.
const V12_JP_MOVES={"naruto":{"spec":"多重影分身連撃","upSpec":"昇天螺旋丸","subSpec":"クナイ乱舞","super":"螺旋丸!!","upSuper":"風遁・螺旋手裏剣!!","downSuper":"超大玉螺旋丸!!","airSuper":"大玉螺旋丸・急降!!","awaken":"九尾の力だ！"},"sasuke":{"spec":"火遁・豪火球の術","upSpec":"千鳥鋭槍","subSpec":"千鳥流し","super":"千鳥!!","upSuper":"麒麟!!","downSuper":"須佐能乎・炎雷!!","airSuper":"千鳥鋭槍・空貫!!","awaken":"写輪眼の力を見せてやる！"},"sakura":{"spec":"桜花衝","upSpec":"桜花衝・昇","subSpec":"しゃーんなろー砕撃・裏","super":"しゃーんなろー砕撃!!","upSuper":"忍法創造再生・百豪の術!!","downSuper":"桜花衝・極!!","airSuper":"しゃーんなろー・落下撃!!","awaken":"百豪の印、解放！"},"kakashi":{"spec":"雷遁・雷獣追牙・壱","upSpec":"雷切・昇","subSpec":"土遁・土流壁","super":"雷切!!","upSuper":"雷遁・雷獣追牙!!","downSuper":"神威!!","airSuper":"雷切・迅雷降!!","awaken":"万華鏡写輪眼！"},"shikamaru":{"spec":"影真似の術","upSpec":"影縫い・昇","subSpec":"起爆札トラップ","super":"影縫い!!","upSuper":"影首縛りの術!!","downSuper":"影首縛り・起爆葬!!","airSuper":"起爆札・連罠!!","awaken":"めんどくせぇな、本気出すか"},"hashirama":{"spec":"木遁・木龍の術・壱","upSpec":"木遁・花樹界降臨","subSpec":"仙法・明神門・裏","super":"木遁・木龍の術!!","upSuper":"木遁・木人の術!!","downSuper":"仙法・明神門!!","airSuper":"仙法・明神門落下!!","awaken":"仙人モード！"},"itachi":{"spec":"火遁・鳳仙花爪紅","upSpec":"烏分身の術","subSpec":"烏分身の術・裏","super":"天照!!","upSuper":"八坂ノ勾玉!!","downSuper":"月読!!","airSuper":"火遁・鳳仙花爪紅・空!!","awaken":"万華鏡写輪眼！"},"pain":{"spec":"輪廻・黒棒連撃","upSpec":"万象天引","subSpec":"神羅天征・裏","super":"神羅天征!!","upSuper":"修羅道・怪腕ノ火矢!!","downSuper":"地爆天星!!","airSuper":"神羅天征・空!!","awaken":"世界に痛みを！"},"konan":{"spec":"紙手裏剣","upSpec":"式紙の舞・昇","subSpec":"式紙の舞・裏","super":"式紙・紙槍!!","upSuper":"式紙の舞!!","downSuper":"神の紙者の術!!","airSuper":"式紙の舞・紙雨!!","awaken":"紙の天使、降臨！"},"deidara":{"spec":"起爆粘土・鳥","upSpec":"起爆粘土・鳥・昇","subSpec":"起爆粘土・蜘蛛","super":"起爆粘土・C2ドラゴン!!","upSuper":"起爆粘土・C3!!","downSuper":"C4・カルラ!!","airSuper":"起爆粘土・空中爆撃!!","awaken":"究極の芸術を見せてやる！うん！"},"kisame":{"spec":"水遁・水鮫弾の術","upSpec":"鮫肌・削り斬り","subSpec":"鮫肌・削り斬り・裏","super":"水遁・五食鮫!!","upSuper":"水遁・大爆水衝波!!","downSuper":"水遁・大鮫弾の術!!","airSuper":"鮫肌・瀑流斬!!","awaken":"鮫肌融合！"},"obito":{"spec":"火遁・豪火球の術","upSpec":"木遁・挿し木の術・昇","subSpec":"神威・虚体突撃","super":"木遁・挿し木の術!!","upSuper":"火遁・爆風乱舞!!","downSuper":"神威!!","airSuper":"火遁・爆風乱舞降!!","awaken":"月の眼計画、遂行する！"},"hidan":{"spec":"三連大鎌・壱","upSpec":"三連大鎌・昇","subSpec":"死司憑血・儀式陣・裏","super":"三連大鎌!!","upSuper":"死司憑血・儀式陣!!","downSuper":"呪術・死司憑血!!","airSuper":"三月鎌・空中乱斬!!","awaken":"儀式の時間だぜ！"},"kakuzu":{"spec":"火遁・頭刻苦・壱","upSpec":"雷遁・偽暗・昇","subSpec":"土遁・土矛","super":"雷遁・偽暗!!","upSuper":"火遁・頭刻苦!!","downSuper":"地怨虞・最終射撃!!","airSuper":"火遁・頭刻苦降!!","awaken":"地怨虞、全開放！"},"sasori":{"spec":"ヒルコ・毒尾撃","upSpec":"砂鉄時雨・昇","subSpec":"砂鉄時雨・裏","super":"砂鉄時雨!!","upSuper":"砂鉄界法!!","downSuper":"赤秘技・百機の操演!!","airSuper":"砂鉄時雨・天降!!","awaken":"俺の傑作を見せてやる！"},"shisui":{"spec":"うちは流・日暈舞・壱","upSpec":"瞬身・火炎斬","subSpec":"瞬身・火炎斬・裏","super":"うちは流・日暈舞!!","upSuper":"須佐能乎・九十九!!","downSuper":"別天神!!","airSuper":"宇智波流・日暈舞!!","awaken":"万華鏡写輪眼！"},"guy":{"spec":"木ノ葉旋風","upSpec":"木ノ葉昇風","subSpec":"ダイナミック・エントリー","super":"朝孔雀!!","upSuper":"昼虎!!","downSuper":"八門遁甲・蒸気爆!!","airSuper":"空襲・ダイナミックエントリー!!","awaken":"八門遁甲、開！"},"jiraiya":{"spec":"火遁・蝦蟇油炎弾","upSpec":"昇天螺旋丸","subSpec":"針地蔵","super":"土遁・黄泉沼!!","upSuper":"仙法・超大玉螺旋丸!!","downSuper":"仙法・五右衛門!!","airSuper":"超大玉螺旋丸・墜撃!!","awaken":"仙人モード！"},"minato":{"spec":"飛雷神クナイ・壱","upSpec":"飛雷神・二の段・昇","subSpec":"飛雷神・導雷","super":"飛雷神・二の段!!","upSuper":"飛雷神クナイ!!","downSuper":"飛雷神・閃光連撃!!","airSuper":"飛雷神二の段・螺旋丸!!","awaken":"黄色い閃光、参る！"},"madara":{"spec":"火遁・豪火滅却・壱","upSpec":"完成体・須佐能乎・昇","subSpec":"うちは返し","super":"火遁・豪火滅却!!","upSuper":"完成体・須佐能乎!!","downSuper":"天碍震星!!","airSuper":"天礙震星・隕石落!!","awaken":"輪廻眼の力を見せてやろう！"},"gaara":{"spec":"砂瀑送葬","upSpec":"砂手裏剣","subSpec":"砂の鎧","super":"砂縛柩!!","upSuper":"流砂瀑流!!","downSuper":"砂漠層大葬!!","airSuper":"砂時雨・連弾!!","awaken":"砂の守鶴、解放！"},"kaguya":{"spec":"共殺の灰骨・壱","upSpec":"八十神空撃・昇","subSpec":"神威","super":"共殺の灰骨!!","upSuper":"八十神空撃!!","downSuper":"膨張求道玉!!","airSuper":"共殺の灰骨・天雨!!","awaken":"すべてのチャクラは我のもの！"},"indra":{"spec":"インドラ・紫雷雨・壱","upSpec":"須佐能乎・斬撃・昇","subSpec":"天照","super":"インドラ・紫雷雨!!","upSuper":"須佐能乎・斬撃!!","downSuper":"須佐能乎・インドラの矢!!","airSuper":"雷遁・紫雷暴雨!!","awaken":"写輪眼の極みだ！"},"ashura":{"spec":"風遁・螺旋連弾・壱","upSpec":"風遁・螺旋連弾・昇","subSpec":"木遁・樹海壁","super":"風遁・螺旋連弾!!","upSuper":"木遁・木龍の術!!","downSuper":"三面六臂・阿修羅掌!!","airSuper":"天御柱・風玉連射!!","awaken":"みんなの想いを力に！"},"baryon":{"spec":"重粒子・削命掌・壱","upSpec":"重粒子・尾撃波","subSpec":"重粒子・尾撃波・裏","super":"重粒子・削命掌!!","upSuper":"重粒子・螺旋丸!!","downSuper":"重粒子・極光爆砕!!","airSuper":"重粒子・流星衝拳!!","awaken":"重粒子モード、全開！"},"boruto":{"spec":"消える螺旋丸","upSpec":"ボルトストリーム・昇","subSpec":"多重影分身連撃","super":"ボルトストリーム!!","upSuper":"圧縮螺旋丸!!","downSuper":"楔・螺旋丸!!","airSuper":"消える螺旋丸・空投!!","awaken":"楔、解放！"},"kawaki":{"spec":"科学忍具・変形刃・壱","upSpec":"科学忍具・変形刃・昇","subSpec":"楔・黒炎撃・裏","super":"科学忍具・変形刃!!","upSuper":"楔・黒炎撃!!","downSuper":"大黒天・黒立方!!","airSuper":"科学忍具・紅刃急降!!","awaken":"楔、全開だ！"},"sarada":{"spec":"火遁・豪火球の術・壱","upSpec":"雷遁・千鳥・昇","subSpec":"しゃーんなろー桜花衝・裏","super":"しゃーんなろー桜花衝!!","upSuper":"火遁・豪火球の術!!","downSuper":"雷遁・千鳥!!","airSuper":"火遁・豪火球・空襲!!","awaken":"写輪眼！"},"momoshiki":{"spec":"高皇産霊神・壱","upSpec":"犬飼健命・昇","subSpec":"高皇産霊神・裏","super":"犬飼健命!!","upSuper":"高皇産霊神!!","downSuper":"雉狩!!","airSuper":"高皇産霊神・天墜!!","awaken":"下等生物め、滅びよ！"},"isshiki":{"spec":"少名毘古那・黒棒雨・壱","upSpec":"少名毘古那・黒棒雨・昇","subSpec":"秘術・少名毘古那・裏","super":"少名毘古那・黒棒雨!!","upSuper":"大黒天!!","downSuper":"秘術・少名毘古那!!","airSuper":"大黒天・黒立方落下!!","awaken":"器よ、跪け！"},"hinata":{"spec":"八卦空掌","upSpec":"柔拳・点穴掌","subSpec":"守護八卦六十四掌・裏","super":"柔歩双獅拳!!","upSuper":"守護八卦六十四掌!!","downSuper":"八卦六十四掌!!","airSuper":"八卦空掌・空撃!!","awaken":"白眼！"},"neji":{"spec":"八卦空掌","upSpec":"八卦破山撃・昇","subSpec":"八卦掌回天・裏","super":"八卦破山撃!!","upSuper":"八卦掌回天!!","downSuper":"八卦百二十八掌!!","airSuper":"八卦・空掌降!!","awaken":"白眼！見切った！"},"tsunade":{"spec":"痛天脚・壱","upSpec":"乱身衝","subSpec":"舌歯粘酸","super":"痛天脚!!","upSuper":"怪力乱神掌!!","downSuper":"口寄せ・カツユ!!","airSuper":"痛天脚・空墜!!","awaken":"忍法創造再生・百豪の術！"},"orochimaru":{"spec":"潜影多蛇手","upSpec":"草薙の剣・空の太刀・昇","subSpec":"口寄せ・三重羅生門","super":"草薙の剣・空の太刀!!","upSuper":"口寄せ・マンダ!!","downSuper":"八岐の術!!","airSuper":"潜影多蛇手・天襲!!","awaken":"白蛇の力を見せてあげるわ"},"killerbee":{"spec":"七刀流・アクロバット","upSpec":"七刀流・アクロバット・昇","subSpec":"墨分身・爆煙","super":"雷犂熱刀!!","upSuper":"八尾・尾獣八巻!!","downSuper":"八尾・尾獣玉!!","airSuper":"七刀流・荒缲落!!","awaken":"八尾全開だぜ、バカヤロー！"},"toneri":{"spec":"転生眼・求道玉・壱","upSpec":"銀輪転生爆・昇","subSpec":"転生眼・求道玉・裏","super":"転生眼・求道玉!!","upSuper":"銀輪転生爆!!","downSuper":"金輪転生爆!!","airSuper":"銀輪転生爆・天墜!!","awaken":"転生眼、覚醒！"},"rocklee":{"spec":"木ノ葉旋風","upSpec":"木ノ葉昇風","subSpec":"酔拳・乱舞","super":"表蓮華!!","upSuper":"裏蓮華!!","downSuper":"第六景門・孔雀連撃!!","airSuper":"空中・表蓮華!!","awaken":"八門遁甲、第六景門・開！"},"tobirama":{"spec":"水遁・水断波","upSpec":"飛雷神斬り・昇","subSpec":"水遁・水陣壁","super":"水遁・水龍弾!!","upSuper":"飛雷神斬り!!","downSuper":"互乗起爆札!!","airSuper":"水遁・水断波・空斬!!","awaken":"二代目火影の力を見せてやる！"},"hiruzen":{"spec":"金剛如意・猿魔撃","upSpec":"手裏剣影分身の術・昇","subSpec":"火遁・土龍炎流","super":"手裏剣影分身の術!!","upSuper":"五遁・大連弾の術!!","downSuper":"屍鬼封尽!!","airSuper":"手裏剣影分身・空雨!!","awaken":"三代目火影、推参！"},"raikage":{"spec":"雷遁・重流暴","upSpec":"雷遁・重流暴・昇","subSpec":"義雷沉怒雷斧・裏","super":"雷犂熱刀!!","upSuper":"義雷沉怒雷斧!!","downSuper":"雷我爆弾!!","airSuper":"義雷沈怒雷斧!!","awaken":"雷遁チャクラモード、全開！"},"onoki":{"spec":"土遁・加重岩の術","upSpec":"塵遁・原界立方陣・昇","subSpec":"土遁・土流壁","super":"塵遁・原界剥離の術!!","upSuper":"塵遁・原界立方陣!!","downSuper":"塵遁・限界剥離・極!!","airSuper":"塵遁・原界剥離光!!","awaken":"両天秤のオオノキじゃ！"},"mei":{"spec":"溶遁・溶怪の術","upSpec":"沸遁・溶酸霧","subSpec":"水遁・水陣柱","super":"溶遁・灼熱波!!","upSuper":"沸遁・巧霧の術!!","downSuper":"溶沸・二重血継爆!!","airSuper":"溶遁・溶怪降滴!!","awaken":"五代目水影の実力よ！"},"zabuza":{"spec":"無音殺人術","upSpec":"断刀・首斬り包丁","subSpec":"霧隠れの術","super":"水牢の術!!","upSuper":"水遁・水龍弾の術!!","downSuper":"鬼人・霧斬り!!","airSuper":"断刀・首斬り空墜斬!!","awaken":"鬼人・再不斬の本気だ！"},"haku":{"spec":"千殺水翔・壱","upSpec":"魔鏡・閃光斬・昇","subSpec":"氷遁・氷牢壁","super":"千殺水翔!!","upSuper":"魔鏡・閃光斬!!","downSuper":"秘術・魔鏡氷晶!!","airSuper":"千殺水翔・氷針雨!!","awaken":"魔鏡氷晶、展開！"},"kimimaro":{"spec":"十指穿弾","upSpec":"椿の舞・昇","subSpec":"唐松の舞","super":"椿の舞!!","upSuper":"鉄線花の舞・花!!","downSuper":"早蕨の舞!!","airSuper":"椿の舞・落花刺!!","awaken":"呪印・状態二！"},"kabuto":{"spec":"チャクラメス","upSpec":"仙法・無機転生・昇","subSpec":"魔笛・夢幻音鎖","super":"仙法・無機転生!!","upSuper":"仙法・白激の術!!","downSuper":"仙法・白蛇龍撃!!","airSuper":"仙法・白激降臨!!","awaken":"龍地洞の仙人モードだ！"},"juubito":{"spec":"求道玉・壱","upSpec":"天沼矛・昇","subSpec":"求道玉・黒盾撃","super":"天沼矛!!","upSuper":"求道玉!!","downSuper":"六赤陽陣・尾獣玉!!","airSuper":"天沼矛・裂空斬!!","awaken":"十尾の人柱力の力だ！"},"mitsuki":{"spec":"風遁・鎌鼬・壱","upSpec":"雷遁・蛇雷・昇","subSpec":"潜影多蛇手","super":"風遁・鎌鼬!!","upSuper":"雷遁・蛇雷!!","downSuper":"仙人モード・蛇雷極!!","airSuper":"風遁・鎌鼬落!!","awaken":"仙人化！"},"kiba":{"spec":"牙通牙","upSpec":"通牙・昇","subSpec":"ダイナミック・マーキング","super":"通牙!!","upSuper":"牙狼牙!!","downSuper":"人獣混合変化・三頭狼!!","airSuper":"牙通牙・急降穿!!","awaken":"いくぜ赤丸！"},"shino":{"spec":"寄壊蟲の術・壱","upSpec":"寄壊蟲の術・昇","subSpec":"寄壊蟲・攪乱陣","super":"寄壊蟲の術!!","upSuper":"寄壊蟲・蟲柱!!","downSuper":"秘術・蟲玉!!","airSuper":"寄壊蟲・空襲!!","awaken":"全ての蟲を解き放つ"},"choji":{"spec":"肉弾戦車","upSpec":"部分倍化の術","subSpec":"肉弾針戦車・裏","super":"肉弾針戦車!!","upSuper":"蝶弾爆撃!!","downSuper":"超倍化の術!!","airSuper":"肉弾戦車・急降下!!","awaken":"蝶モード、全開だ！"},"ino":{"spec":"花手裏剣乱舞・壱","upSpec":"花手裏剣乱舞・昇","subSpec":"花吹雪・毒霧","super":"心転身の術!!","upSuper":"花手裏剣乱舞!!","downSuper":"心乱身の術!!","airSuper":"百花手裏剣・散華!!","awaken":"山中いの、本気よ！"},"tenten":{"spec":"操具・雨霰・壱","upSpec":"鎖鎌・旋風斬","subSpec":"起爆札トラップ","super":"操具・雨霰!!","upSuper":"双昇龍!!","downSuper":"芭蕉扇・五遁烈波!!","airSuper":"双昇龍・暗器雨!!","awaken":"忍具全開放！"},"sai":{"spec":"超獣偽画・大鳥","upSpec":"超獣偽画・大鳥・昇","subSpec":"超獣偽画・大蛇縛","super":"超獣偽画・獅子!!","upSuper":"封印術・虎視眈弾!!","downSuper":"超獣偽画・甲神!!","airSuper":"超獣偽画・起爆鳥!!","awaken":"墨の筆致、極まる！"},"yamato":{"spec":"木遁・木錠壁","upSpec":"木遁・木錠壁・昇","subSpec":"木遁・樹海壁・裏","super":"木遁・樹海壁!!","upSuper":"木遁・四柱牢の術!!","downSuper":"火影式耳順術・廓庵入鄽垂手!!","airSuper":"木遁・大樹林墜撃!!","awaken":"木遁秘術、発動！"},"asuma":{"spec":"飛燕・風刃斬・壱","upSpec":"飛燕・風刃斬・昇","subSpec":"火遁・灰積焼・裏","super":"飛燕・風刃斬!!","upSuper":"火遁・灰積焼!!","downSuper":"来迎・千手殺!!","airSuper":"飛燕・十字風斬!!","awaken":"チャクラ刀、全開だ！"},"temari":{"spec":"風遁・カマイタチの術・壱","upSpec":"風遁・掛け網","subSpec":"風遁・掛け網・裏","super":"風遁・カマイタチの術!!","upSuper":"口寄せ・斬り斬り舞!!","downSuper":"風遁・大カマイタチ!!","airSuper":"風遁・カマイタチ!!","awaken":"吹き飛ばしてやるよ！"},"kankuro":{"spec":"傀儡・毒針雨","upSpec":"傀儡・毒針雨・昇","subSpec":"傀儡・山椒魚・裏","super":"黒秘技・黒蟻!!","upSuper":"傀儡・山椒魚!!","downSuper":"黒秘技・機々一発!!","airSuper":"傀儡・毒針雨・空襲!!","awaken":"傀儡の真髄を見せてやるじゃん！"},"suigetsu":{"spec":"水鉄砲の術","upSpec":"水化・突進斬","subSpec":"水化の術","super":"水斬・首斬り包丁!!","upSuper":"水遁・豪水腕の術!!","downSuper":"水化・大津波!!","airSuper":"水化・斬首大刀!!","awaken":"水化の術、全開！"},"sixpaths_naruto":{"spec":"求道玉","upSpec":"仙法・磁遁螺旋丸・昇","subSpec":"求道玉・裏","super":"仙法・磁遁螺旋丸!!","upSuper":"仙法・熔遁螺旋手裏剣!!","downSuper":"六道・超大玉螺旋手裏剣!!","airSuper":"求道玉・連撃!!","awaken":"六道仙人モード！"},"kurama_naruto":{"spec":"九尾・チャクラ爪撃・壱","upSpec":"九尾・チャクラ爪撃・昇","subSpec":"九尾・咆哮波・裏","super":"九尾・チャクラ爪撃!!","upSuper":"九尾・咆哮波!!","downSuper":"朱き螺旋丸!!","airSuper":"九喇嘛・尾獣玉砲!!","awaken":"九尾の衣、解放！"},"rinne_sasuke":{"spec":"炎遁・加具土命","upSpec":"千鳥鋭槍","subSpec":"天手力・一閃","super":"天照!!","upSuper":"地爆天星・極!!","downSuper":"インドラの矢!!","airSuper":"炎遁・加具土命・天墜!!","awaken":"輪廻眼の真の力だ！"},"cm2_sasuke":{"spec":"呪印・黒雷弾・壱","upSpec":"呪印・黒翼突撃・昇","subSpec":"呪印・黒翼突撃・裏","super":"呪印・黒翼突撃!!","upSuper":"呪印・黒雷弾!!","downSuper":"羽撃く千鳥!!","airSuper":"黒千鳥・呪印急降下!!","awaken":"呪印・状態二！"},"dms_kakashi":{"spec":"神威手裏剣・壱","upSpec":"神威雷切・昇","subSpec":"神威","super":"神威雷切!!","upSuper":"神威手裏剣!!","downSuper":"完成体須佐能乎・神威斬!!","airSuper":"神威手裏剣・連投!!","awaken":"双万華鏡写輪眼！"},"edo_itachi":{"spec":"八坂ノ勾玉","upSpec":"十拳剣・昇","subSpec":"烏分身の術","super":"十拳剣!!","upSuper":"イザナミ!!","downSuper":"月読!!","airSuper":"八坂ノ勾玉・空射!!","awaken":"須佐能乎！"},"edo_minato":{"spec":"飛雷神・二の段・壱","upSpec":"九尾チャクラ手","subSpec":"飛雷神・導雷","super":"飛雷神・二の段!!","upSuper":"九喇嘛・尾獣玉!!","downSuper":"飛雷神・閃光連撃!!","airSuper":"飛雷神・閃光螺旋丸!!","awaken":"九喇嘛リンクモード！"},"juubidara":{"spec":"仙法・嵐遁光牙・壱","upSpec":"輪墓・辺獄・昇","subSpec":"求道玉","super":"輪墓・辺獄!!","upSuper":"仙法・嵐遁光牙!!","downSuper":"無限月読!!","airSuper":"求道玉・天墜!!","awaken":"六道の力を手に入れたぞ！"},"edo_nagato":{"spec":"修羅道・怪腕ノ火矢","upSpec":"万象天引","subSpec":"神羅天征","super":"修羅ノ攻!!","upSuper":"幻龍九封尽!!","downSuper":"地爆天星!!","airSuper":"修羅道・空中爆撃砲!!","awaken":"輪廻眼、全開放！"},"naruto_kid":{"spec":"クナイ乱舞","upSpec":"昇天螺旋丸","subSpec":"多重影分身連撃","super":"螺旋丸!!","upSuper":"うずまきナルト連弾!!","downSuper":"朱き螺旋丸!!","airSuper":"螺旋丸・急降下!!","awaken":"九尾のチャクラだ！"},"sage_naruto":{"spec":"蛙組手・仙掌","upSpec":"昇天螺旋丸","subSpec":"火遁・蝦蟇油炎弾・裏","super":"仙法・大玉螺旋連丸!!","upSuper":"火遁・蝦蟇油炎弾!!","downSuper":"仙法・風遁螺旋手裏剣!!","airSuper":"仙法・螺旋手裏剣・空投!!","awaken":"仙人モード！"},"kcm_naruto":{"spec":"九尾チャクラ手","upSpec":"ミニ尾獣玉・昇","subSpec":"九尾チャクラ手・裏","super":"惑星螺旋丸!!","upSuper":"ミニ尾獣玉!!","downSuper":"九喇嘛・尾獣砲!!","airSuper":"惑星螺旋丸・天墜!!","awaken":"九喇嘛リンクモード！"},"hokage_naruto":{"spec":"火影・閃光螺旋丸","upSpec":"九尾・尾薙ぎ","subSpec":"九尾チャクラ手","super":"大玉螺旋丸!!","upSuper":"風遁・螺旋手裏剣!!","downSuper":"九喇嘛・顕現咆哮!!","airSuper":"風遁・螺旋手裏剣空投!!","awaken":"七代目火影の本気だ！"},"sasuke_kid":{"spec":"火遁・豪火球の術","upSpec":"獅子連弾・昇","subSpec":"クナイ乱舞","super":"千鳥!!","upSuper":"火遁・龍火の術!!","downSuper":"獅子連弾!!","airSuper":"獅子連弾・空墜!!","awaken":"写輪眼、開眼！"},"taka_sasuke":{"spec":"天照","upSpec":"須佐能乎・斬撃・昇","subSpec":"炎遁・加具土命・裏","super":"須佐能乎・斬撃!!","upSuper":"炎遁・加具土命!!","downSuper":"須佐能乎・炎の矢!!","airSuper":"炎遁・須佐能乎矢!!","awaken":"万華鏡写輪眼！"},"ems_sasuke":{"spec":"天照","upSpec":"千鳥鋭槍","subSpec":"炎遁・加具土命","super":"炎遁・須佐能乎加具土命!!","upSuper":"須佐能乎・炎の矢!!","downSuper":"完成体須佐能乎・黒炎斬!!","airSuper":"炎遁・天照空墜撃!!","awaken":"永遠の万華鏡写輪眼！"},"adult_sasuke":{"spec":"草薙・雷閃波","upSpec":"千鳥","subSpec":"天手力・一閃","super":"炎遁・加具土命の剣!!","upSuper":"完成体須佐能乎・双刀斬!!","downSuper":"インドラの矢!!","airSuper":"炎遁・加具土命斬!!","awaken":"輪廻眼、解放！"},"guy_gate6":{"spec":"木ノ葉剛力旋風","upSpec":"木ノ葉昇風","subSpec":"ダイナミック・エントリー","super":"朝孔雀!!","upSuper":"第六景門・孔雀昇連撃!!","downSuper":"第六景門・烈火墜撃!!","airSuper":"朝孔雀・空中乱打!!","awaken":"第六景門、開！"},"guy_gate7":{"spec":"木ノ葉大旋風","upSpec":"朝孔雀・昇撃","subSpec":"第七驚門・気迫衝","super":"昼虎!!","upSuper":"第七驚門・蒼龍昇破!!","downSuper":"第七驚門・轟雷砕!!","airSuper":"昼虎・天墜衝!!","awaken":"第七驚門、開！"},"guy_gate8":{"spec":"夕象・壱","upSpec":"夕象・昇","subSpec":"八門遁甲・蒸気爆・裏","super":"夕象!!","upSuper":"八門遁甲・蒸気爆!!","downSuper":"夜ガイ!!","airSuper":"夕象・天空踏!!","awaken":"第八死門、開！紅き猛獣となれ！"},"anbu_kakashi":{"spec":"クナイ乱舞","upSpec":"雷切・昇","subSpec":"暗部・無音斬・裏","super":"暗部・無音斬!!","upSuper":"雷遁・雷獣追牙!!","downSuper":"雷切!!","airSuper":"暗部・雷切急降下!!","awaken":"写輪眼のカカシ、参る！"},"war_obito":{"spec":"火遁・爆風乱舞","upSpec":"魔像の鎖・昇","subSpec":"うちは返し・裏","super":"魔像の鎖!!","upSuper":"うちは返し!!","downSuper":"十尾・天変地異!!","airSuper":"火遁・爆風乱舞・空襲!!","awaken":"輪廻眼と万華鏡の力だ！"},"valley_madara":{"spec":"完成体・須佐能乎・壱","upSpec":"火遁・豪火滅却","subSpec":"うちは返し","super":"完成体・須佐能乎!!","upSuper":"威装・須佐能乎!!","downSuper":"天碍震星!!","airSuper":"火遁・豪火滅却・天降!!","awaken":"九尾よ、我が力となれ！"},"sage_hashirama":{"spec":"木遁・木人の術・壱","upSpec":"仙法・明神門・昇","subSpec":"木遁・花樹界降臨","super":"木遁・木人の術!!","upSuper":"仙法・明神門!!","downSuper":"仙法・木遁・真数千手!!","airSuper":"仙法・明神門・天降!!","awaken":"仙人モード、全開！"},"karma_boruto":{"spec":"螺旋弾・壱","upSpec":"ボルトストリーム","subSpec":"楔・螺旋丸・裏","super":"螺旋弾!!","upSuper":"消える螺旋丸!!","downSuper":"楔・螺旋丸!!","airSuper":"楔・大玉螺旋丸!!","awaken":"楔、全開だ！"},"gate6_lee":{"spec":"第六景門・孔雀連撃","upSpec":"木ノ葉昇風","subSpec":"八門遁甲・蒸気爆","super":"表蓮華!!","upSuper":"裏蓮華!!","downSuper":"朝孔雀!!","airSuper":"表蓮華・急降下!!","awaken":"第六景門、開！"},"sakura_kid":{"spec":"操具・鋼線罠","upSpec":"内なるサクラ昇撃・昇","subSpec":"替身・起爆札罠・裏","super":"内なるサクラ昇撃!!","upSuper":"替身・起爆札罠!!","downSuper":"しゃーんなろー連撃!!","airSuper":"起爆札・落下!!","awaken":"絶対に負けないんだから！"},"kiba_kid":{"spec":"牙通牙・壱","upSpec":"通牙・昇","subSpec":"ダイナミック・マーキング","super":"牙通牙!!","upSuper":"通牙!!","downSuper":"牙狼牙!!","airSuper":"牙通牙・急襲!!","awaken":"いくぜ赤丸！"},"shino_kid":{"spec":"寄壊蟲の術・壱","upSpec":"寄壊蟲の術・昇","subSpec":"寄壊蟲・攪乱陣","super":"寄壊蟲の術!!","upSuper":"寄壊蟲・蟲柱!!","downSuper":"秘術・蟲玉!!","airSuper":"秘術・蟲玉・空降!!","awaken":"俺の蟲から逃げられない"},"hinata_kid":{"spec":"八卦空掌","upSpec":"柔拳・点穴掌・昇","subSpec":"守護八卦六十四掌・裏","super":"柔拳・点穴掌!!","upSuper":"守護八卦六十四掌!!","downSuper":"八卦六十四掌!!","airSuper":"守護八卦・旋風掌!!","awaken":"白眼！"},"shikamaru_kid":{"spec":"影真似の術・壱","upSpec":"起爆札トラップ","subSpec":"起爆札トラップ・裏","super":"影真似の術!!","upSuper":"影首縛りの術!!","downSuper":"影首縛り・起爆葬!!","airSuper":"起爆札クナイ!!","awaken":"めんどくせぇな…"},"choji_kid":{"spec":"肉弾戦車・壱","upSpec":"部分倍化の術・昇","subSpec":"肉弾針戦車","super":"肉弾戦車!!","upSuper":"部分倍化の術!!","downSuper":"蝶弾爆撃!!","airSuper":"肉弾針戦車・落下!!","awaken":"トンガラシ丸、いくぞ！"},"ino_kid":{"spec":"花手裏剣乱舞","upSpec":"花手裏剣乱舞・昇","subSpec":"花吹雪・毒霧・裏","super":"心転身の術!!","upSuper":"花吹雪・毒霧!!","downSuper":"心乱身の術!!","airSuper":"心転身・空波!!","awaken":"負けないんだから！"},"rocklee_kid":{"spec":"木ノ葉旋風","upSpec":"木ノ葉昇風","subSpec":"酔拳・乱舞","super":"ダイナミック・エントリー!!","upSuper":"表蓮華!!","downSuper":"裏蓮華!!","airSuper":"空中・表蓮華!!","awaken":"重りを外します！"},"neji_kid":{"spec":"八卦空掌・壱","upSpec":"柔拳・点穴掌","subSpec":"八卦掌回天・裏","super":"八卦空掌!!","upSuper":"八卦掌回天!!","downSuper":"八卦六十四掌!!","airSuper":"八卦掌・空回天!!","awaken":"白眼！全て見通す！"},"tenten_kid":{"spec":"操具・雨霰・壱","upSpec":"鎖鎌・旋風斬・昇","subSpec":"起爆札トラップ","super":"鎖鎌・旋風斬!!","upSuper":"操具・雨霰!!","downSuper":"双昇龍!!","airSuper":"操具・天鎖災!!","awaken":"巻物全開よ！"},"gaara_kid":{"spec":"砂瀑送葬","upSpec":"砂手裏剣","subSpec":"砂の鎧","super":"砂縛柩!!","upSuper":"流砂瀑流!!","downSuper":"守鶴の矛!!","airSuper":"砂手裏剣・連射!!","awaken":"血が足りない…！"},"kakashi_kid":{"spec":"クナイ乱舞","upSpec":"白牙の小太刀・昇","subSpec":"白牙の小太刀・裏","super":"白牙の小太刀!!","upSuper":"千鳥!!","downSuper":"雷切!!","airSuper":"千鳥・急降下!!","awaken":"写輪眼、開眼！"},"obito_kid":{"spec":"火遁・豪火球の術・壱","upSpec":"火遁・龍火の術・昇","subSpec":"クナイ乱舞","super":"火遁・豪火球の術!!","upSuper":"火遁・鳳仙花爪紅!!","downSuper":"火遁・龍火の術!!","airSuper":"火遁・鳳仙花雨!!","awaken":"仲間を守るんだ！"},"sixtails_naruto":{"spec":"六尾・尾獣玉","upSpec":"六尾・紅蓮爪撃・昇","subSpec":"六尾・骸骨砕撃・裏","super":"六尾・紅蓮爪撃!!","upSuper":"六尾・骸骨砕撃!!","downSuper":"六尾・極大尾獣玉!!","airSuper":"尾獣玉!!","awaken":"グルォォォォッ！"}};
if (typeof window !== 'undefined') window.V12_JP_MOVES = V12_JP_MOVES;

/* =====================================================================
 * SoundEngine v12.2 — Naruto Storm HD-2D Audio & Japanese Jutsu Callout Upgrade
 *  - Original WebAudio martial-arts/jutsu SFX (warm low-mid punch, zero ear fatigue).
 *  - Canon Japanese jutsu & victory callouts via Web Speech API (ja-JP) for all 99 forms.
 *  - Zero robotic formant buzzes: rapid attack/hurt/guardbreak use crisp warm breath/impact cues.
 *  - Non-clipping master bus (warmth EQ -> glue comp -> brickwall limiter -> soft clip -> <=0.65 ceiling).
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
// Balanced per-sound loudness trim (keeps light hits & UI crisp without slamming the limiter)
const V12_LEVEL = {
  hit_light: 2.3, hit: 2.0, heavy: 1.45, counter: 1.2,
  swing: 1.7, swing_heavy: 1.45, slash: 1.5, guard: 1.9,
  dash: 1.75, jump: 2.8, land: 2.1, select: 6.0,
  charge_ink: 1.5, charge_wind: 1.3, charge_water: 1.3, release_fire: 1.15
};
const V12_ELEMENTS = ['fire','water','wind','lightning','earth','ice','sand','lava','ink','chakra'];
const V12_VOICE_KINDS = ['attack','spec','super','awaken','hurt','victory','guardbreak'];

function _v12hash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function _v12rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const V12_ARCH = {
  female: /sakura|hinata|tsunade|konan|^ino|tenten|temari|^mei$|sarada|kaguya|haku/,
  kid: /_kid$/,
  elder: /hiruzen|onoki|jiraiya/,
  rasp: /orochimaru|hidan|kakuzu|zabuza|kimimaro/,
  big: /choji|kisame|raikage|killerbee|juubidara|baryon|madara|momoshiki|kurama|sixtails/,
  ethereal: /kaguya|momoshiki|isshiki|toneri|indra|ashura|juubito|rinne|sixpaths|juubidara/,
  puppet: /sasori|kabuto|sai$|mitsuki/,
  calm: /shikamaru|shino|itachi|neji|shisui|sai$|yamato|kabuto|obito|kakashi|tobirama|gaara|adult_sasuke/,
  hot: /naruto|guy|rocklee|lee|kiba|boruto|kawaki|killerbee|asuma|hidan|deidara/
};
const V12_AWAKENED_RE = /gate|kcm|sage_|valley|war_|edo_|dms|ems_|cm2|taka_|rinne|kurama_|sixpaths|karma|sixtails|hokage_naruto|baryon|juubidara|juubito/;

// Complete canon Japanese jutsu & victory callout table for all 99 character forms.
// Each entry: { sp: [super jutsus], sk: [special jutsus], aw: awaken line, v: [victory lines] }
const V12_CALLOUTS = {
  naruto:          { sp: ['風遁・螺旋手裏剣！', '大玉螺旋丸！', '螺旋丸！'], sk: ['螺旋丸！', '多重影分身の術！'], aw: '九尾の力だ！', v: ['俺の勝ちだ！だってばよ！', 'これが俺の忍道だ！'] },
  sasuke:          { sp: ['麒麟！', '千鳥鋭槍！', '千鳥流し！'], sk: ['千鳥！', '火遁・豪火球の術！'], aw: '写輪眼の力を見せてやる！', v: ['当然の結果だ', 'この程度か'] },
  sakura:          { sp: ['桜花衝！', 'しゃーんなろー！'], sk: ['しゃーんなろー！', '桜花衝！'], aw: '百豪の印、解放！', v: ['しゃーんなろー！やった！', '私の勝ちね！'] },
  kakashi:         { sp: ['神威！', '雷切！'], sk: ['雷切！', '土遁・土流壁！'], aw: '万華鏡写輪眼！', v: ['まあ、こんなもんだな', '勝負ありだ'] },
  shikamaru:       { sp: ['影縫い！', '影首縛りの術！'], sk: ['影真似の術！', '影寄せの術！'], aw: 'めんどくせぇな、本気出すか', v: ['チェックメイトだ', 'めんどくせぇな…'] },
  hashirama:       { sp: ['仙法・木遁・真数千手！', '木遁・樹界降誕！'], sk: ['木遁・木龍の術！', '木遁・花樹界降臨！'], aw: '仙人モード！', v: ['良い戦いであった！', '里を守るためだ！'] },
  itachi:          { sp: ['月読！', '須佐能乎！', '天照！'], sk: ['天照！', '火遁・豪火球の術！'], aw: '万華鏡写輪眼！', v: ['許せ、これで終わりだ', '愚かな…'] },
  pain:            { sp: ['地爆天星！', '超・神羅天征！'], sk: ['神羅天征！', '万象天引！'], aw: '世界に痛みを！', v: ['痛みを知れ', 'これが神の力だ'] },
  konan:           { sp: ['神の紙者の術！', '式紙の舞！'], sk: ['式紙の舞！', '紙手裏剣！'], aw: '紙の天使、降臨！', v: ['これで終わりよ', '希望は枯れない'] },
  deidara:         { sp: ['芸術は爆発だ！喝！', 'C4カルラ！'], sk: ['起爆粘土・喝！', 'C2ドラゴン！'], aw: '究極の芸術を見せてやる！うん！', v: ['芸術は爆発だ！うん！', '俺の芸術の勝ちだ！'] },
  kisame:          { sp: ['水遁・大鮫弾の術！', '水遁・千食鮫！'], sk: ['水遁・水鮫弾の術！', '水遁・爆水衝波！'], aw: '鮫肌融合！', v: ['いい餌でしたよ', '勝負ありですね'] },
  obito:           { sp: ['神威！', '火遁・爆風乱舞！'], sk: ['神威！', '木遁・挿し木の術！'], aw: '月の眼計画、遂行する！', v: ['この世は偽りだ', 'これで終わりだ'] },
  hidan:           { sp: ['呪術・死司憑血！', 'ジャシン様の儀式だ！'], sk: ['呪術・死司憑血！', '三連大鎌！'], aw: '儀式の時間だぜ！', v: ['ジャシン様万歳！', '最高の痛みだったぜ！'] },
  kakuzu:          { sp: ['地怨虞・最終形態！', '火遁・頭刻苦！'], sk: ['雷遁・偽暗！', '風遁・圧害！'], aw: '地怨虞、全開放！', v: ['金にならんな', '心臓を貰うぞ'] },
  sasori:          { sp: ['赤秘技・百機の操演！', '砂鉄界法！'], sk: ['砂鉄時雨！', '千手操武！'], aw: '俺の傑作を見せてやる！', v: ['芸術とは永遠の美だ', '待たせるなと言ったはずだ'] },
  shisui:          { sp: ['別天神！', '須佐能乎・九十九！'], sk: ['瞬身の術！', '火遁・鳳仙花爪紅！'], aw: '万華鏡写輪眼！', v: ['瞬身のシスイ、推参だ', '勝負ありだな'] },
  guy:             { sp: ['昼虎！', '朝孔雀！'], sk: ['朝孔雀！', 'ダイナミック・エントリー！'], aw: '八門遁甲、開！', v: ['これぞ青春だ！', 'ナイスガイ！'] },
  jiraiya:         { sp: ['仙法・超大玉螺旋丸！', '仙法・五右衛門！'], sk: ['火遁・蝦蟇油炎弾！', '針地蔵！'], aw: '仙人モード！', v: ['ガマ仙人の勝ちじゃ！', 'まだまだ若いのう！'] },
  minato:          { sp: ['飛雷神・二の段！', '螺旋丸！'], sk: ['飛雷神の術！', '螺旋丸！'], aw: '黄色い閃光、参る！', v: ['勝負あったね', 'これで終わりだ'] },
  madara:          { sp: ['天碍震星！', '完成体・須佐能乎！'], sk: ['火遁・豪火滅却！', '火遁・龍炎放歌の術！'], aw: '輪廻眼の力を見せてやろう！', v: ['この程度か…つまらんな', 'まだ踊れるか？'] },
  gaara:           { sp: ['砂瀑大葬！', '砂漠層大葬！'], sk: ['砂瀑送葬！', '砂時雨！'], aw: '砂の守鶴、解放！', v: ['これで終わりだ', '砂が俺を守る'] },
  kaguya:          { sp: ['膨張求道玉！', '共殺の灰骨！'], sk: ['八十神空撃！', '天之御中！'], aw: 'すべてのチャクラは我のもの！', v: ['すべては我のもの…', '愚かな者よ'] },
  indra:           { sp: ['インドラの矢！', '須佐能乎！'], sk: ['天照！', '雷遁・電光！'], aw: '写輪眼の極みだ！', v: ['力こそが全てだ', '当然の結果だ'] },
  ashura:          { sp: ['六道・超大玉螺旋手裏剣！', '風遁・螺旋連弾！'], sk: ['風遁・螺旋丸！', '木遁・真数千手！'], aw: 'みんなの想いを力に！', v: ['みんなの力で勝ったぞ！', '愛と絆の勝利だ！'] },
  baryon:          { sp: ['重粒子モード・極！', '重粒子・螺旋丸！'], sk: ['重粒子・連撃！', '重粒子・尾獣波！'], aw: '重粒子モード、全開！', v: ['これが最後の力だ…！', '里は俺が守る！'] },
  boruto:          { sp: ['消える螺旋丸！', '圧縮螺旋丸！'], sk: ['雷遁・迅雷箭！', '風遁・烈風掌！'], aw: '楔、解放！', v: ['俺の勝ちだ！だってばさ！', '余裕だぜ！'] },
  kawaki:          { sp: ['楔・黒炎撃！', '大黒天！'], sk: ['楔・エネルギー波！', '少名毘古那！'], aw: '楔、全開だ！', v: ['くだらねぇな', '邪魔するな'] },
  sarada:          { sp: ['雷遁・千鳥！', '桜花衝！'], sk: ['火遁・豪火球の術！', '雷球！'], aw: '写輪眼！', v: ['しゃーんなろー！', '火影になるのは私よ！'] },
  momoshiki:       { sp: ['高皇産霊神！', '大紅蓮・螺旋丸！'], sk: ['犬飼健命！', '雉狩！'], aw: '下等生物め、滅びよ！', v: ['下等生物が…', '神に逆らうな'] },
  isshiki:         { sp: ['大黒天！', '少名毘古那・極！'], sk: ['少名毘古那！', '黒棒連撃！'], aw: '器よ、跪け！', v: ['無様だな', '抗うだけ無駄だ'] },
  hinata:          { sp: ['柔歩双獅拳！', '守護八卦六十四掌！'], sk: ['八卦空掌！', '柔拳！'], aw: '白眼！', v: ['私、頑張りました…！', 'まっすぐ自分の言葉は曲げない！'] },
  neji:            { sp: ['八卦六十四掌！', '八卦百二十八掌！'], sk: ['八卦掌回天！', '八卦空掌！'], aw: '白眼！見切った！', v: ['運命は変えられる', '見切ったぞ'] },
  tsunade:         { sp: ['痛天脚！', '口寄せ・カツユ！'], sk: ['痛天脚！', '怪力無双！'], aw: '忍法創造再生・百豪の術！', v: ['五代目火影をなめるなよ！', '勝負ありだ！'] },
  orochimaru:      { sp: ['八岐の術！', '草薙の剣！'], sk: ['潜影多蛇手！', '口寄せ・三重羅生門！'], aw: '白蛇の力を見せてあげるわ', v: ['ククク…面白い', '所詮はその程度ね'] },
  killerbee:       { sp: ['尾獣玉！', '雷犂熱刀！'], sk: ['荒繅舞！', '七刀流・アクロバット！'], aw: '八尾全開だぜ、バカヤロー！', v: ['ウィー！俺の勝ちだぜ、コノヤロー！', '最高のライムだったぜ！'] },
  toneri:          { sp: ['金輪転生爆！', '銀輪転生爆！'], sk: ['転生眼チャクラ波！', '求道玉！'], aw: '転生眼、覚醒！', v: ['これが月の裁きだ', '終わりだ'] },
  rocklee:         { sp: ['裏蓮華！', '表蓮華！'], sk: ['木ノ葉旋風！', '表蓮華！'], aw: '八門遁甲、第六景門・開！', v: ['努力は必ず報われます！', '青春爆発です！'] },
  tobirama:        { sp: ['飛雷神斬り！', '互乗起爆札！'], sk: ['水遁・水断波！', '水遁・水龍弾の術！'], aw: '二代目火影の力を見せてやる！', v: ['勝負ありだ', '甘いな'] },
  hiruzen:         { sp: ['五遁・大連弾の術！', '屍鬼封尽！'], sk: ['火遁・火龍炎弾！', '口寄せ・猿魔！'], aw: '三代目火影、推参！', v: ['火の意志は受け継がれる', 'まだまだ現役じゃ'] },
  raikage:         { sp: ['雷虐水平千代舞！', '雷我爆弾！'], sk: ['義雷沉怒雷斧！', '雷犂熱刀！'], aw: '雷遁チャクラモード、全開！', v: ['雷影をなめるな！', '速さが足りん！'] },
  onoki:           { sp: ['塵遁・原界剥離の術！', '土遁・超加重岩の術！'], sk: ['塵遁・原界剥離の術！', '土遁・剛隷式の術！'], aw: '両天秤のオオノキじゃ！', v: ['ワシの塵遁の前では無力じゃ', '腰が痛いのう…'] },
  mei:             { sp: ['溶遁・溶怪の術！', '沸遁・巧霧の術！'], sk: ['水遁・水龍弾の術！', '溶遁・溶怪の術！'], aw: '五代目水影の実力よ！', v: ['溶かしてあげるわ', '勝負ありね'] },
  zabuza:          { sp: ['水遁・水龍弾の術！', '水遁・大瀑布の術！'], sk: ['霧隠れの術！', '水牢の術！'], aw: '鬼人・再不斬の本気だ！', v: ['鬼人の恐ろしさを知ったか', '終わりだ'] },
  haku:            { sp: ['秘術・魔鏡氷晶！', '千殺水翔！'], sk: ['千殺水翔！', '氷遁・氷柱燕！'], aw: '魔鏡氷晶、展開！', v: ['ごめんなさい…', '大切な人のためです'] },
  kimimaro:        { sp: ['早蕨の舞！', '鉄線花の舞！'], sk: ['椿の舞！', '唐松の舞！'], aw: '呪印・状態二！', v: ['大蛇丸様のために…', 'これが最後の舞だ'] },
  kabuto:          { sp: ['仙法・白激の術！', '仙法・無機転生！'], sk: ['チャクラメス！', '死魂の術！'], aw: '龍地洞の仙人モードだ！', v: ['計算通りですね', 'フフフ…完璧だ'] },
  juubito:         { sp: ['天沼矛！', '六赤陽陣・尾獣玉！'], sk: ['求道玉！', '陰陽遁・黒槍！'], aw: '十尾の人柱力の力だ！', v: ['夢の世界へ導こう', '無意味な抵抗だ'] },
  mitsuki:         { sp: ['仙人モード・蛇雷！', '風遁・鎌鼬！'], sk: ['雷遁・蛇雷！', '潜影蛇手！'], aw: '仙人化！', v: ['これで終わりだね', 'ボルトのために'] },
  kiba:            { sp: ['牙狼牙！', '超牙通牙！'], sk: ['牙通牙！', '獣人分身！'], aw: 'いくぜ赤丸！', v: ['俺と赤丸の勝ちだぜ！', '楽勝だな！'] },
  shino:           { sp: ['秘術・蟲玉！', '寄壊蟲の術！'], sk: ['寄壊蟲・蟲柱！', '蟲分身！'], aw: '全ての蟲を解き放つ', v: ['計算通りだ。なぜなら…', '勝負は決していた'] },
  choji:           { sp: ['蝶弾爆撃！', '超倍化の術！'], sk: ['肉弾戦車！', '部分倍化の術！'], aw: '蝶モード、全開だ！', v: ['やったぜ！焼き肉食べに行こう！', '仲間は俺が守る！'] },
  ino:             { sp: ['心転身・百花繚乱！', '心乱身の術！'], sk: ['心転身の術！', '花吹雪！'], aw: '山中いの、本気よ！', v: ['私の勝ちね！', '華麗に決まったわ！'] },
  tenten:          { sp: ['双昇龍！', '操具・天鎖災！'], sk: ['操具・縛流星！', '昇龍！'], aw: '忍具全開放！', v: ['百発百中よ！', 'やったわね！'] },
  sai:             { sp: ['超獣偽画・甲神！', '封印術・虎視眈弾！'], sk: ['超獣偽画・獅子！', '超獣偽画・大鳥！'], aw: '墨の筆致、極まる！', v: ['任務完了です', 'いい絵が描けました'] },
  yamato:          { sp: ['木遁・樹海壁！', '木遁・四柱牢の術！'], sk: ['木遁・大樹林の術！', '木遁・木錠壁！'], aw: '木遁秘術、発動！', v: ['恐怖で支配するのも悪くないね', '任務完了だ'] },
  asuma:           { sp: ['火遁・灰積焼！', '飛燕・連斬！'], sk: ['飛燕！', '風遁・翠嵐烈風！'], aw: 'チャクラ刀、全開だ！', v: ['玉は守り切ったぜ', '一服するか'] },
  temari:          { sp: ['口寄せ・斬り斬り舞！', '風遁・大カマイタチ！'], sk: ['風遁・カマイタチの術！', '風遁・掛け網！'], aw: '吹き飛ばしてやるよ！', v: ['風に吹かれて消えな！', '楽勝だったね'] },
  kankuro:         { sp: ['黒秘技・機々一発！', '赤秘技・機々三角！'], sk: ['傀儡・烏！', '毒霧地獄・百連発！'], aw: '傀儡の真髄を見せてやるじゃん！', v: ['オレの傀儡の勝ちじゃん！', 'チェックメイトじゃん！'] },
  suigetsu:        { sp: ['水遁・豪水腕の術！', '水化・大津波！'], sk: ['斬首大刀・連撃！', '水鉄砲の術！'], aw: '水化の術、全開！', v: ['ふぅ、喉渇いたな', '楽勝楽勝！'] },
  sixpaths_naruto: { sp: ['六道・超大玉螺旋手裏剣！', '仙法・熔遁螺旋手裏剣！'], sk: ['尾獣玉螺旋手裏剣！', '求道玉連撃！'], aw: '六道仙人モード！', v: ['これが六道の力だ！だってばよ！', 'みんなの想いが勝ったんだ！'] },
  kurama_naruto:   { sp: ['尾獣玉！', '九尾・朱き螺旋丸！'], sk: ['九尾チャクラ爪撃！', '九尾咆哮波！'], aw: '九尾の衣、解放！', v: ['うおおおっ！', '止められねぇぞ！'] },
  rinne_sasuke:    { sp: ['インドラの矢！', '天手力・千鳥！'], sk: ['地爆天星！', '炎遁・加具土命！'], aw: '輪廻眼の真の力だ！', v: ['これで終わりだ', '俺が闇を背負う'] },
  cm2_sasuke:      { sp: ['羽撃く千鳥！', '千鳥・黒き雷！'], sk: ['千鳥！', '火遁・豪龍火の術！'], aw: '呪印・状態二！', v: ['力が溢れてくる…', '邪魔をするな'] },
  dms_kakashi:     { sp: ['神威雷切！', '神威手裏剣！'], sk: ['完成体・須佐能乎！', '神威！'], aw: '双万華鏡写輪眼！', v: ['オビト…力を借りたよ', 'これで決着だ'] },
  edo_itachi:      { sp: ['八坂ノ勾玉！', '十拳剣！'], sk: ['天照！', '烏分身の術！'], aw: '須佐能乎！', v: ['どの術にも弱点はある', 'お前をずっと愛している'] },
  edo_minato:      { sp: ['九喇嘛・飛雷神螺旋丸！', '尾獣玉！'], sk: ['飛雷神・二の段！', '螺旋丸！'], aw: '九喇嘛リンクモード！', v: ['ナルト、よく頑張ったね', '勝負ありだ'] },
  juubidara:       { sp: ['無限月読！', '仙法・嵐遁光牙！'], sk: ['輪墓・辺獄！', '仙法・陰遁雷派！'], aw: '六道の力を手に入れたぞ！', v: ['全ては夢の中へ…', '誰も俺を止められん'] },
  edo_nagato:      { sp: ['地爆天星！', '神羅天征！'], sk: ['万象天引！', '修羅ノ攻！'], aw: '輪廻眼、全開放！', v: ['これが輪廻眼の力だ', '平和への道だ'] },
  naruto_kid:      { sp: ['螺旋丸！', 'うずまきナルト連弾！'], sk: ['多重影分身の術！', '螺旋丸！'], aw: '九尾のチャクラだ！', v: ['やったぜ！だってばよ！', '俺は絶対に火影になる！'] },
  sage_naruto:     { sp: ['仙法・風遁螺旋手裏剣！', '仙法・超大玉螺旋丸！'], sk: ['蛙組手！', '仙法・螺旋連丸！'], aw: '仙人モード！', v: ['仙人モードの力だ！だってばよ！', '諦めねぇど根性だ！'] },
  kcm_naruto:      { sp: ['尾獣玉！', '惑星螺旋丸！'], sk: ['ミニ螺旋手裏剣！', '螺旋乱丸！'], aw: '九喇嘛リンクモード！', v: ['いくぜ九喇嘛！俺たちの勝ちだ！', 'だってばよ！'] },
  hokage_naruto:   { sp: ['七代目火影・超大玉螺旋丸！', '九喇嘛・尾獣玉！'], sk: ['螺旋丸！', '風遁・螺旋手裏剣！'], aw: '七代目火影の本気だ！', v: ['里のみんなは俺が守る！', '七代目火影の勝ちだ！'] },
  sasuke_kid:      { sp: ['千鳥！', '獅子連弾！'], sk: ['火遁・豪火球の術！', '千鳥！'], aw: '写輪眼、開眼！', v: ['フン、この程度か', '俺は復讐者だ'] },
  taka_sasuke:     { sp: ['炎遁・加具土命！', '天照！'], sk: ['千鳥流し！', '千鳥千本！'], aw: '万華鏡写輪眼！', v: ['鷹の力を見たか', '終わりだ'] },
  ems_sasuke:      { sp: ['炎遁・須佐能乎加具土命！', '須佐能乎・炎の矢！'], sk: ['天照！', '千鳥鋭槍！'], aw: '永遠の万華鏡写輪眼！', v: ['闇の力を見せてやった', '当然の結果だ'] },
  adult_sasuke:    { sp: ['天手力・インドラの矢！', '炎遁・千鳥！'], sk: ['天手力！', '火遁・豪火球の術！'], aw: '輪廻眼、解放！', v: ['影から里を支えるだけだ', '勝負ありだ'] },
  guy_gate6:       { sp: ['朝孔雀！', '第六景門・連撃！'], sk: ['朝孔雀！', '木ノ葉剛力旋風！'], aw: '第六景門、開！', v: ['熱い青春の勝利だ！', '燃え尽きたぜ！'] },
  guy_gate7:       { sp: ['昼虎！', '第七驚門・一撃！'], sk: ['昼虎！', '朝孔雀！'], aw: '第七驚門、開！', v: ['昼虎の一撃、受けたか！', 'これぞ青春！'] },
  guy_gate8:       { sp: ['夜ガイ！', '夕象！'], sk: ['夕象！', '八門遁甲の陣！'], aw: '第八死門、開！紅き猛獣となれ！', v: ['体術において俺の右に出る者はいない！', '青春は爆発だ！'] },
  anbu_kakashi:    { sp: ['雷切・暗部連撃！', '雷切！'], sk: ['雷切！', '水遁・水龍弾の術！'], aw: '写輪眼のカカシ、参る！', v: ['任務完了だ', 'これで終わりだ'] },
  war_obito:       { sp: ['火遁・爆風乱舞！', '口寄せ・外道魔像！'], sk: ['神威！', 'うちは炎陣！'], aw: '輪廻眼と万華鏡の力だ！', v: ['誰も俺を止められない', '偽りの世界を終わらせる'] },
  valley_madara:   { sp: ['威装・須佐能乎！', '天碍震星！'], sk: ['火遁・豪火滅却！', 'うちは返し！'], aw: '九尾よ、我が力となれ！', v: ['柱間ァ！まだ踊れるか！', 'この程度か'] },
  sage_hashirama:  { sp: ['仙法・木遁・真数千手・頂上化仏！', '仙法・明神門！'], sk: ['木遁・木人の術！', '木遁・木龍の術！'], aw: '仙人モード、全開！', v: ['これが忍の神の力だ！', '良い勝負であった！'] },
  karma_boruto:    { sp: ['楔・螺旋丸！', '超圧縮螺旋丸！'], sk: ['楔・吸収連撃！', '雷遁・迅雷箭！'], aw: '楔、全開だ！', v: ['これが俺の力だ！だってばさ！', '止まらねぇぜ！'] },
  gate6_lee:       { sp: ['裏蓮華・極！', '第六景門・朝孔雀！'], sk: ['表蓮華！', '木ノ葉大旋風！'], aw: '第六景門、開！', v: ['努力の天才、ここにあり！', 'ガイ先生、やりました！'] },
  sakura_kid:      { sp: ['しゃーんなろー！', '桜花連撃！'], sk: ['しゃーんなろー！', '桜吹雪！'], aw: '絶対に負けないんだから！', v: ['やったー！しゃーんなろー！', '私だってやれるんだから！'] },
  kiba_kid:        { sp: ['牙通牙！', '人獣混合変化！'], sk: ['牙通牙！', '通牙！'], aw: 'いくぜ赤丸！', v: ['俺と赤丸のコンビネーションだぜ！', 'やったぜ赤丸！'] },
  shino_kid:       { sp: ['寄壊蟲の術！', '秘術・蟲壁！'], sk: ['寄壊蟲！', '蟲玉！'], aw: '俺の蟲から逃げられない', v: ['勝負は初めから決していた', '計算通りだ'] },
  hinata_kid:      { sp: ['守護八卦六十四掌！', '柔拳・連撃！'], sk: ['柔拳！', '八卦掌！'], aw: '白眼！', v: ['私…やりました！', 'ナルトくん見ててくれたかな…'] },
  shikamaru_kid:   { sp: ['影首縛りの術！', '影真似の術！'], sk: ['影真似の術！', '起爆札トラップ！'], aw: 'めんどくせぇな…', v: ['めんどくせぇけど、俺の勝ちだ', '戦略通りだな'] },
  choji_kid:       { sp: ['肉弾針戦車！', '超倍化の術！'], sk: ['肉弾戦車！', '倍化の術！'], aw: 'トンガラシ丸、いくぞ！', v: ['デブって言ったな！俺の勝ちだ！', 'お腹すいたな〜'] },
  ino_kid:         { sp: ['心転身の術！', '花手裏剣乱舞！'], sk: ['心転身の術！', '起爆花！'], aw: '負けないんだから！', v: ['私の勝ちよ！', '当然でしょ！'] },
  rocklee_kid:     { sp: ['裏蓮華！', '表蓮華！'], sk: ['木ノ葉旋風！', '木ノ葉烈風！'], aw: '重りを外します！', v: ['努力で天才を超えてみせます！', '青春です！'] },
  neji_kid:        { sp: ['八卦六十四掌！', '八卦掌回天！'], sk: ['八卦掌回天！', '柔拳！'], aw: '白眼！全て見通す！', v: ['落ちこぼれは落ちこぼれだ', '見切ったぞ'] },
  tenten_kid:      { sp: ['双昇龍！', '操具・雨霰！'], sk: ['昇龍！', 'クナイ乱舞！'], aw: '巻物全開よ！', v: ['外さないわよ！', 'やった！'] },
  gaara_kid:       { sp: ['砂瀑送葬！', '砂縛柩！'], sk: ['砂瀑送葬！', '砂の鎧！'], aw: '血が足りない…！', v: ['血の雨を降らせてやる', 'お前は終わりだ'] },
  kakashi_kid:     { sp: ['千鳥！', '白牙の小太刀！'], sk: ['千鳥！', '火遁・豪火球の術！'], aw: '写輪眼、開眼！', v: ['ルールを守るのが忍だ', '任務完了だ'] },
  obito_kid:       { sp: ['火遁・豪火球の術！', '写輪眼・連撃！'], sk: ['火遁・豪火球の術！', 'クナイ連撃！'], aw: '仲間を守るんだ！', v: ['仲間を大切にしない奴はクズだ！', 'やったぜ！'] },
  sixtails_naruto: { sp: ['尾獣玉！', '六尾・咆哮爆砕！'], sk: ['尾獣チャクラ波！', '六尾爪撃！'], aw: 'グルォォォォッ！', v: ['グォォォォッ！', '全てを焼き尽くす…！'] }
};

class SoundEngine extends SoundEngineLegacy {
  constructor() {
    super();
    this._mixed = false;
    this._voiceLive = [];
    this._profiles = {};
    this._recent = [];
    this._lastVoice = {};
    this._calloutIdx = {};
    this._lastSpecSpeak = -10;
    this._lastSuperSpeak = -10;
    this._jpVoice = null;
    this._jpVoiceBound = false;
    this.voiceEnabled = (typeof SFX_V12 !== 'undefined' && typeof SFX_V12._voiceEnabled === 'boolean') ? SFX_V12._voiceEnabled : false;
    this.muted = (typeof SFX_V12 !== 'undefined' && typeof SFX_V12._muted === 'boolean') ? SFX_V12._muted : false;
    if (this.muted) this.sfxOn = false;
    this.vol = { master: 0.8, sfx: 0.88, voice: 0.9, bgm: 0.38, top: 0.95 };
    SFX_V12._engine = this; // auto-bind for SFX_V12.* helpers
    this._initSpeechVoices();
  }

  _initSpeechVoices() {
    if (this._jpVoiceBound || typeof window === 'undefined' || !window.speechSynthesis) return;
    this._jpVoiceBound = true;
    const pick = () => {
      try {
        const list = window.speechSynthesis.getVoices() || [];
        this._jpVoice = list.find(v => /^ja(-|_|$)/i.test(v.lang) && /google|kyoko|otoya|nanami|keita|haruka|ichiro/i.test(v.name))
          || list.find(v => /^ja(-|_|$)/i.test(v.lang))
          || null;
      } catch (e) {}
    };
    pick();
    try {
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', pick);
      } else if ('onvoiceschanged' in window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = pick;
      }
    } catch (e) {}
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
    // bus sum (generous headroom so dense combos never pump or clip)
    this.busSum = mk(0.56);
    this.sfxDuck.connect(this.busSum); this.bgmDuck.connect(this.busSum); this.voiceDuck.connect(this.busSum); this.topGain.connect(this.busSum);
    // master warmth EQ: tame harsh 2.5–5 kHz ear-fatigue zone + gentle top-end rolloff
    this.harshCut = ctx.createBiquadFilter();
    this.harshCut.type = 'peaking';
    this.harshCut.frequency.setValueAtTime(3400, t);
    this.harshCut.Q.setValueAtTime(0.95, t);
    this.harshCut.gain.setValueAtTime(-4.0, t);
    this.hiSmooth = ctx.createBiquadFilter();
    this.hiSmooth.type = 'lowpass';
    this.hiSmooth.frequency.setValueAtTime(9800, t);
    this.hiSmooth.Q.setValueAtTime(0.7, t);
    this.busSum.connect(this.harshCut);
    this.harshCut.connect(this.hiSmooth);
    // glue compressor
    const c = this.compressor;
    c.threshold.setValueAtTime(-18, t); c.knee.setValueAtTime(16, t); c.ratio.setValueAtTime(4.5, t);
    c.attack.setValueAtTime(0.003, t); c.release.setValueAtTime(0.14, t);
    this.hiSmooth.connect(c);
    // brickwall limiter
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.setValueAtTime(-7, t); this.limiter.knee.setValueAtTime(0, t);
    this.limiter.ratio.setValueAtTime(20, t); this.limiter.attack.setValueAtTime(0.001, t); this.limiter.release.setValueAtTime(0.08, t);
    c.connect(this.limiter);
    // soft clipper (tanh) — mathematically bounded in [-1, 1]
    this.clip = ctx.createWaveShaper();
    const N = 1024, cv = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1; cv[i] = Math.tanh(x * 1.15) / Math.tanh(1.15); }
    this.clip.curve = cv;
    this.limiter.connect(this.clip);
    // comfortable non-clipping ceiling (guarantees offline peak <= 0.65 even under stress)
    const ceiling = this.muted ? 0.0001 : Math.min(0.60, this.vol.master * 0.60);
    this.masterGain.gain.setValueAtTime(ceiling, t);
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
  setMuted(m) {
    this.muted = !!m;
    this.sfxOn = !this.muted;
    if (this.muted && typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0.0001 : Math.min(0.60, this.vol.master * 0.60);
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }
  setVoiceEnabled(v) {
    this.voiceEnabled = !!v;
    if (!this.voiceEnabled && typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }
  setVolume(o) {
    Object.assign(this.vol, o || {});
    if (!this.ensure()) return;
    const t = this.ctx.currentTime, k = 0.02;
    const ceiling = this.muted ? 0.0001 : Math.min(0.60, this.vol.master * 0.60);
    this.masterGain.gain.setTargetAtTime(ceiling, t, k);
    this.sfxGain.gain.setTargetAtTime(this.vol.sfx, t, k);
    this.voiceGain.gain.setTargetAtTime(this.vol.voice, t, k);
    if (this.bgmOn) this.bgmGain.gain.setTargetAtTime(this.vol.bgm, t, k);
  }
  toggleBgm(on) { super.toggleBgm(on); if (on && this.bgmGain && this.ctx) this.bgmGain.gain.setTargetAtTime(this.vol.bgm, this.ctx.currentTime, 0.03); }
  /** Duck sfx/bgm/voice under a super. Super sounds use the un-ducked 'top' bus. */
  duck(dur = 1.2, depth = 0.42) {
    if (!this.ensure()) return;
    const t = this.ctx.currentTime;
    const dk = (g, d) => { const p = g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(d, t + 0.04); p.setValueAtTime(d, t + dur); p.linearRampToValueAtTime(1, t + dur + 0.4); };
    dk(this.sfxDuck, depth); dk(this.bgmDuck, depth * 0.5); dk(this.voiceDuck, Math.min(1, depth + 0.25));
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
    const ctx = this.ctx, t = ctx.currentTime + Math.max(0, at);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    const a = x.a !== undefined ? x.a : Math.min(0.005, d * 0.2);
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
    const ctx = this.ctx, t = ctx.currentTime + Math.max(0, at);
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
  /** warm metallic ring (tamed upper partials so blades sound crisp, never piercing) */
  _ring(base, d, v, at = 0, bus = 'sfx', ratios = [1, 1.82, 2.74, 3.85]) {
    ratios.forEach((r, i) => {
      const f = base * r;
      if (f > 7500) return;
      this._o('sine', f, f * 0.994, d / (1 + i * 0.45), v / (1 + i * 0.75), at, { a: 0.001, bus });
    });
  }
  _crackles(n, span, v, f, at = 0, bus = 'sfx') {
    const cf = Math.min(3400, f);
    for (let i = 0; i < n; i++) this._n(0.012 + Math.random() * 0.018, v * (0.35 + Math.random() * 0.5), cf * (0.65 + Math.random() * 0.8), 0, 'bandpass', 2.0, at + Math.random() * span, { bus, a: 0.001 });
  }

  /* ---------------- SFX (Warm punchy low-mid body + crisp transient, no harsh 2.5-5kHz fatigue) ---------------- */
  play(id) {
    if (this.muted || !this.sfxOn) return;
    if (!this.ensure() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const prev = (id in this.lastPlayTime) ? this.lastPlayTime[id] : -1;
    if (now - prev < 0.022 && id !== 'select') return;
    // polyphony budget: shed low-priority sounds in dense moments
    this._recent = this._recent.filter(t => now - t < 0.12);
    const low = id === 'hit_light' || id === 'swing' || id === 'land' || id === 'jump' || id === 'select' || id === 'dash';
    if (this._recent.length > 12 && low) return;
    if (this._recent.length > 24) return;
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
      case 'hit_light': // Crisp martial-arts slap + warm 185Hz chest thump
        o('sine', 190, 62, 0.085, 0.58, 0, { drive: 1.5 });
        o('triangle', 145, 58, 0.06, 0.28, 0, { lp: 520 });
        n(0.028, 0.34, 1750, 820, 'bandpass', 1.0);
        n(0.065, 0.28, 720, 210, 'lowpass', 0.8);
        return true;
      case 'hit': // Meaty taijutsu punch (165Hz punch + 115Hz body + tight snap)
        o('sine', 165, 46, 0.14, 0.72, 0, { drive: 2.0 });
        o('triangle', 220, 68, 0.085, 0.30, 0, { lp: 680, drive: 1.2 });
        n(0.032, 0.42, 1950, 760, 'bandpass', 1.0);
        n(0.11, 0.34, 920, 180, 'lowpass', 0.8);
        return true;
      case 'heavy': // Devastating anime smash (deep 125Hz boom + meaty crunch + low rumble)
        o('sine', 128, 32, 0.32, 0.88, 0, { drive: 2.6 });
        o('triangle', 195, 58, 0.16, 0.36, 0, { lp: 640, lpEnd: 160, drive: 2.0 });
        n(0.042, 0.50, 2150, 680, 'bandpass', 0.9);
        n(0.20, 0.44, 1150, 150, 'lowpass', 0.8);
        n(0.38, 0.22, 220, 65, 'lowpass', 0.7, 0.025);
        return true;
      case 'counter': // Crisp parry-counter swell + meaty low-mid impact + warm chime
        n(0.11, 0.24, 420, 2200, 'bandpass', 1.1, 0, { swell: 0.85 });
        o('sine', 138, 32, 0.36, 0.90, 0.09, { drive: 2.8 });
        n(0.048, 0.52, 2300, 750, 'bandpass', 0.9, 0.09);
        n(0.22, 0.40, 1200, 160, 'lowpass', 0.8, 0.09);
        this._ring(880, 0.36, 0.09, 0.09, 'sfx', [1, 1.5, 2.0]);
        return true;
      case 'swing': // Warm agile shinobi air-whip
        n(0.11, 0.24, 520, 1650, 'bandpass', 1.3, 0, { swell: 0.5 });
        o('triangle', 260, 115, 0.065, 0.09, 0.02);
        return true;
      case 'swing_heavy': // Heavy air-cleave whoosh
        n(0.20, 0.34, 240, 1150, 'bandpass', 1.1, 0, { swell: 0.55 });
        n(0.18, 0.18, 160, 480, 'lowpass', 0.9, 0, { swell: 0.45 });
        o('triangle', 175, 72, 0.17, 0.14, 0.015, { lp: 520 });
        return true;
      case 'slash': // Crisp katana/kunai cut (tight air slice + warm steel shimmer, no ear-piercing 9kHz hiss)
        n(0.075, 0.30, 1450, 2900, 'bandpass', 1.2, 0, { swell: 0.35 });
        n(0.055, 0.22, 2100, 950, 'bandpass', 1.5, 0.045);
        o('triangle', 320, 110, 0.075, 0.16, 0, { lp: 900 });
        this._ring(1280, 0.20, 0.08, 0.035, 'sfx', [1, 1.85, 2.75]);
        return true;
      case 'blade_clash': case 'kunai_ring': // Crisp steel parry clang
        o('sine', 165, 72, 0.10, 0.42, 0, { drive: 1.6 });
        n(0.032, 0.36, 2600, 1150, 'bandpass', 1.1, 0);
        this._ring(1160, 0.42, 0.12, 0, 'sfx', [1, 2.15, 3.25]);
        this._ring(1540, 0.34, 0.07, 0.02, 'sfx', [1, 1.9, 2.9]);
        this._crackles(4, 0.08, 0.12, 2800);
        return true;
      case 'guard': // Solid martial block (warm low-mid thud + dull steel/wood clack)
        o('sine', 180, 76, 0.11, 0.55, 0, { drive: 1.6 });
        n(0.042, 0.32, 1650, 680, 'bandpass', 1.2);
        this._ring(960, 0.16, 0.08, 0.004, 'sfx', [1, 1.9, 2.8]);
        n(0.09, 0.22, 620, 210, 'lowpass');
        return true;
      case 'guard_break': // Heavy shield shatter (deep bass crack + warm crystalline burst)
        o('sine', 108, 28, 0.40, 0.88, 0, { drive: 2.6 });
        n(0.06, 0.46, 2400, 820, 'bandpass', 0.9);
        n(0.32, 0.28, 1750, 480, 'bandpass', 1.2, 0.02);
        for (let i = 0; i < 8; i++) { const f = 1200 + ((i * 293) % 1900); o('sine', f, f * 0.94, 0.10 + (i % 3) * 0.05, 0.06, i * 0.024, { a: 0.001 }); }
        n(0.42, 0.24, 220, 60, 'lowpass', 0.8, 0.04);
        return true;
      case 'dash': // Shunshin body-flicker zip
        n(0.14, 0.26, 380, 2100, 'bandpass', 1.4, 0, { swell: 0.35 });
        o('sine', 240, 780, 0.09, 0.11, 0, { a: 0.01 });
        n(0.04, 0.16, 1500, 620, 'bandpass', 1.0, 0);
        return true;
      case 'jump': // Agile ninja air kick-off
        o('triangle', 210, 460, 0.09, 0.16);
        n(0.065, 0.14, 720, 1700, 'bandpass', 1.3, 0, { swell: 0.45 });
        o('sine', 120, 68, 0.075, 0.20);
        return true;
      case 'land': // Grounded footstep thud
        o('sine', 105, 42, 0.12, 0.56, 0, { drive: 1.5 });
        n(0.08, 0.26, 520, 160, 'lowpass', 0.8);
        n(0.04, 0.12, 1400, 650, 'bandpass', 1.0);
        return true;
      case 'fastfall': // Fast downward air drop
        o('triangle', 820, 150, 0.20, 0.12, 0, { lp: 1500, lpEnd: 280 });
        n(0.20, 0.22, 2200, 520, 'bandpass', 1.1, 0, { swell: 0.3 });
        o('sine', 520, 110, 0.18, 0.12);
        return true;
      case 'super_flash': case 'super': // Dramatic Storm-style ultimate flash (warm power chord + taiko drop)
        this.duck(1.3, 0.42);
        o('triangle', 150, 960, 0.42, 0.16, 0, { lp: 700, lpEnd: 2800, bus: 'top', swell: 0.85 });
        o('sine', 330, 1100, 0.42, 0.12, 0, { bus: 'top', swell: 0.85 });
        n(0.38, 0.20, 620, 2800, 'bandpass', 1.6, 0, { bus: 'top', swell: 0.9 });
        o('sine', 96, 26, 0.58, 0.88, 0.40, { bus: 'top', drive: 2.5 });
        n(0.07, 0.45, 2200, 680, 'bandpass', 0.9, 0.40, { bus: 'top' });
        this._ring(660, 0.72, 0.11, 0.40, 'top', [1, 1.5, 2.0, 3.0]);
        [440, 659.3, 880].forEach((f, i) => o('triangle', f, f, 0.62, 0.06, 0.42 + i * 0.035, { bus: 'top' }));
        return true;
      case 'explode': // Deep punchy detonation
        o('sine', 94, 24, 0.52, 0.90, 0, { drive: 3.0 });
        n(0.055, 0.52, 2100, 560, 'bandpass', 0.8);
        n(0.48, 0.48, 1700, 110, 'lowpass', 0.8, 0.01);
        this._crackles(8, 0.42, 0.16, 1800, 0.08);
        n(0.68, 0.22, 180, 50, 'lowpass', 0.7, 0.06);
        return true;
      case 'explode_big': // Massive cinematic detonation
        this.duck(0.8, 0.5);
        o('sine', 76, 20, 0.85, 0.92, 0, { drive: 3.5, bus: 'top' });
        n(0.07, 0.58, 2000, 480, 'bandpass', 0.8, 0, { bus: 'top' });
        n(0.82, 0.52, 1600, 70, 'lowpass', 0.8, 0.01, { bus: 'top' });
        o('triangle', 165, 32, 0.58, 0.24, 0, { lp: 620, lpEnd: 90, drive: 2.5, bus: 'top' });
        this._crackles(14, 0.78, 0.16, 1750, 0.12);
        n(1.1, 0.22, 140, 40, 'lowpass', 0.7, 0.08);
        return true;
      case 'ko': // Dramatic K.O. taiko + low gong
        this.duck(1.4, 0.42);
        o('sine', 105, 24, 0.72, 0.92, 0, { drive: 3.0, bus: 'top' });
        n(0.28, 0.48, 1800, 220, 'lowpass', 0.8, 0, { bus: 'top' });
        o('triangle', 360, 62, 0.85, 0.14, 0.04, { lp: 1200, lpEnd: 120, bus: 'top' });
        this._ring(293.7, 1.25, 0.11, 0.10, 'top', [1, 1.5, 2.01, 3.0]);
        return true;
      case 'awaken': // Heroic awakening surge
        this.duck(1.4, 0.44);
        o('triangle', 98, 440, 0.85, 0.16, 0, { lp: 550, lpEnd: 2400, bus: 'top', swell: 0.85 });
        n(0.80, 0.24, 320, 2400, 'bandpass', 1.3, 0, { bus: 'top', swell: 0.88 });
        o('sine', 82, 24, 0.60, 0.88, 0.78, { bus: 'top', drive: 2.5 });
        this._ring(587.3, 0.90, 0.10, 0.78, 'top', [1, 1.5, 2.0, 2.5]);
        [293.7, 440, 587.3].forEach((f, i) => o('triangle', f, f, 0.75, 0.06, 0.80 + i * 0.045, { bus: 'top' }));
        return true;
      case 'select': // Clean UI confirm chime
        o('triangle', 660, 990, 0.048, 0.12);
        o('sine', 1320, 1480, 0.036, 0.055, 0.012);
        return true;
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
        if (C) { n(0.62, 0.36, 240, 950, 'lowpass', 1.1, 0, { swell: 0.85 }); o('triangle', 74, 130, 0.62, 0.14, 0, { lp: 320, swell: 0.8 }); this._crackles(12, 0.58, 0.13, 2100); }
        else { o('sine', 148, 38, 0.40, 0.76, 0, { drive: 2.2 }); n(0.45, 0.48, 1400, 200, 'lowpass', 0.9, 0, { a: 0.018 }); n(0.22, 0.24, 2200, 680, 'bandpass', 1.0, 0); this._crackles(10, 0.42, 0.14, 2100, 0.04); }
        break;
      case 'water':
        if (C) { n(0.62, 0.24, 480, 1450, 'bandpass', 2.2, 0, { swell: 0.8 }); for (let i = 0; i < 8; i++) { const f = 280 + ((i * 73) % 380); o('sine', f, f * 1.9, 0.065, 0.10, i * 0.065); } }
        else { n(0.42, 0.40, 2200, 560, 'bandpass', 0.9, 0, { a: 0.01 }); n(0.45, 0.36, 1150, 260, 'lowpass', 1.0); o('sine', 130, 44, 0.34, 0.68, 0, { drive: 1.8 }); for (let i = 0; i < 6; i++) { const f = 420 + ((i * 113) % 620); o('sine', f, f * 1.65, 0.055, 0.08, 0.04 + i * 0.05); } }
        break;
      case 'wind':
        if (C) { n(0.65, 0.30, 360, 1850, 'bandpass', 2.6, 0, { swell: 0.85 }); o('sine', 520, 1120, 0.65, 0.07, 0, { swell: 0.8, fm: [2.01, 0.03] }); }
        else { n(0.32, 0.44, 2600, 520, 'bandpass', 1.3, 0, { a: 0.005 }); n(0.26, 0.22, 1600, 2800, 'bandpass', 1.2, 0.02, { swell: 0.3 }); o('sine', 1200, 260, 0.22, 0.09); o('sine', 96, 40, 0.20, 0.42); }
        break;
      case 'lightning':
        if (C) { o('triangle', 64, 68, 0.62, 0.14, 0, { lp: 520, swell: 0.7, fm: [6, 0.35] }); o('sine', 130, 240, 0.62, 0.06, 0, { swell: 0.8 }); for (let i = 0; i < 14; i++) { const tt = Math.pow(i / 14, 0.65) * 0.58; n(0.014, 0.16 + i * 0.008, 2200 + ((i * 317) % 1400), 0, 'bandpass', 1.8, tt, { a: 0.001 }); } }
        else { o('triangle', 1800, 110, 0.15, 0.26, 0, { drive: 2.5, lp: 2800 }); n(0.16, 0.42, 2400, 1100, 'bandpass', 1.0, 0, { a: 0.001 }); this._crackles(10, 0.26, 0.20, 2600, 0.03); o('sine', 105, 30, 0.56, 0.78, 0.05, { drive: 2.4 }); n(0.62, 0.28, 280, 60, 'lowpass', 0.7, 0.06); }
        break;
      case 'earth':
        if (C) { n(0.70, 0.44, 150, 90, 'lowpass', 1, 0, { swell: 0.85 }); o('triangle', 48, 60, 0.70, 0.22, 0, { lp: 200, swell: 0.8, fm: [0.5, 0.25] }); for (let i = 0; i < 6; i++) o('triangle', 120 + (i * 23) % 100, 58, 0.05, 0.14, 0.08 + i * 0.095); }
        else { o('sine', 86, 28, 0.50, 0.88, 0, { drive: 2.6 }); n(0.28, 0.46, 820, 120, 'bandpass', 0.9, 0); for (let i = 0; i < 7; i++) { o('triangle', 130 + (i * 37) % 160, 50, 0.075, 0.18, 0.03 + i * 0.04); n(0.04, 0.18, 650 + (i * 131) % 700, 0, 'bandpass', 1.8, 0.03 + i * 0.04); } n(0.60, 0.24, 240, 60, 'lowpass', 0.8, 0.04); }
        break;
      case 'ice':
        if (C) { n(0.62, 0.16, 2200, 3400, 'bandpass', 1.4, 0, { swell: 0.8 }); for (let i = 0; i < 8; i++) o('sine', 1400 + ((i * 277) % 1800), 0, 0.15, 0.055, i * 0.065, { a: 0.001 }); o('sine', 780, 1120, 0.62, 0.05, 0, { swell: 0.8 }); }
        else { n(0.05, 0.36, 2600, 1200, 'bandpass', 1.0); this._ring(1560, 0.38, 0.10, 0, 'sfx', [1, 1.5, 2.1, 2.7]); for (let i = 0; i < 7; i++) o('sine', 1600 + ((i * 353) % 1800), 0, 0.09, 0.065, i * 0.028); o('sine', 115, 42, 0.20, 0.50, 0, { drive: 1.6 }); }
        break;
      case 'sand':
        if (C) { n(0.68, 0.36, 1650, 820, 'bandpass', 0.8, 0, { swell: 0.8 }); n(0.68, 0.18, 2600, 1500, 'bandpass', 0.8, 0, { swell: 0.7 }); }
        else { n(0.48, 0.46, 1900, 440, 'bandpass', 0.7, 0, { a: 0.018 }); n(0.42, 0.22, 2800, 1100, 'bandpass', 0.8); o('sine', 98, 40, 0.28, 0.50, 0, { drive: 1.6 }); }
        break;
      case 'lava':
        if (C) { n(0.68, 0.42, 130, 290, 'lowpass', 1.4, 0, { swell: 0.85 }); for (let i = 0; i < 6; i++) { const f = 90 + (i * 19) % 75; o('sine', f, f * 2.2, 0.11, 0.18, 0.05 + i * 0.10); } this._crackles(8, 0.60, 0.11, 1800); }
        else { o('sine', 92, 26, 0.54, 0.86, 0, { drive: 2.6 }); n(0.54, 0.46, 1250, 120, 'lowpass', 1.1); this._crackles(10, 0.50, 0.15, 1750, 0.05); for (let i = 0; i < 4; i++) o('sine', 110, 240, 0.13, 0.18, 0.09 + i * 0.10); }
        break;
      case 'ink':
        if (C) { for (let i = 0; i < 10; i++) n(0.048, 0.16, 1600 + ((i * 211) % 1200), 900, 'bandpass', 2.4, i * 0.055, { a: 0.01 }); n(0.60, 0.15, 400, 880, 'bandpass', 1.8, 0, { swell: 0.7 }); }
        else { n(0.18, 0.34, 1900, 560, 'bandpass', 1.6, 0, { a: 0.004 }); o('sine', 280, 88, 0.17, 0.40, 0, { drive: 1.6 }); for (let i = 0; i < 5; i++) o('sine', 360 + (i * 67) % 240, 145, 0.055, 0.11, 0.04 + i * 0.045); n(0.24, 0.16, 2400, 1100, 'bandpass', 1.2, 0.04); }
        break;
      case 'chakra': default:
        if (C) { o('sine', 220, 720, 0.65, 0.14, 0, { swell: 0.85, fm: [2, 0.7] }); o('triangle', 330, 1080, 0.65, 0.07, 0.03, { swell: 0.85 }); n(0.60, 0.16, 700, 2400, 'bandpass', 2.0, 0, { swell: 0.8 }); }
        else { o('sine', 142, 42, 0.36, 0.76, 0, { drive: 2.0 }); o('sine', 660, 330, 0.34, 0.13, 0, { fm: [2, 0.7] }); n(0.26, 0.34, 2400, 720, 'bandpass', 1.3); this._ring(640, 0.40, 0.08, 0, 'sfx', [1, 1.5, 2.0]); }
        break;
    }
  }

  /* ---------------- Voices & Japanese Jutsu Callouts ---------------- */
  profile(charId) {
    const id = String(charId || 'unknown');
    if (this._profiles[id]) return this._profiles[id];
    const r = _v12rng(_v12hash('v12voice:' + id));
    const aw = (typeof window !== 'undefined' && window.V12_AWAKEN_MAP) ? Object.values(window.V12_AWAKEN_MAP).indexOf(id) >= 0 : false;
    const awakened = aw || V12_AWAKENED_RE.test(id);
    const A = {}; for (const k in V12_ARCH) A[k] = V12_ARCH[k].test(id);

    // SpeechSynthesis pitch (0.78–1.32) & rate (1.12–1.25) tuned to character gender/age/persona
    let f0 = 115 + r() * 35;
    let pitch = 0.96 + r() * 0.10; // default young/adult male
    let rate = 1.15 + r() * 0.06;
    if (A.female) { f0 = 215 + r() * 55; pitch = 1.18 + r() * 0.10; rate = 1.16 + r() * 0.06; }
    if (A.kid || /kid$/.test(id)) { f0 = Math.max(f0, 245) + r() * 50; pitch = A.female ? (1.24 + r() * 0.08) : (1.20 + r() * 0.10); rate = 1.19 + r() * 0.06; }
    if (A.elder) { f0 = 96 + r() * 20; pitch = 0.80 + r() * 0.06; rate = 1.12 + r() * 0.03; }
    if (A.big) { f0 *= 0.82; pitch = Math.min(pitch, 0.86) - r() * 0.06; rate = 1.12 + r() * 0.05; }
    if (A.calm) { rate = Math.max(1.12, rate - 0.04); }
    if (A.hot) { rate = Math.min(1.25, rate + 0.05); }
    if (awakened) { pitch = Math.max(0.78, pitch - 0.04); rate = Math.min(1.25, rate + 0.02); }
    pitch = Math.max(0.78, Math.min(1.32, +pitch.toFixed(2)));
    rate = Math.max(1.12, Math.min(1.25, +rate.toFixed(2)));

    const callouts = V12_CALLOUTS[id] || V12_CALLOUTS[id.replace(/_kid$/, '')] || {
      sp: ['奥義・発動！', '忍法・極！'],
      sk: ['忍術！', 'くらえ！'],
      aw: '覚醒だ！',
      v: ['勝負ありだ！', '俺の勝ちだ！']
    };
    const p = {
      id, f0, fs: +(pitch).toFixed(2), pitch, rate, awakened, callouts,
      archetype: Object.keys(A).filter(k => A[k]).join('+') || 'neutral'
    };
    return (this._profiles[id] = p);
  }

  /** Return the exact distinct canon Japanese move name for (charId, slot).
   *  slot: 'spec'|'upSpec'|'subSpec'|'airSpec'|'super'|'upSuper'|'downSuper'|'awaken' (also accepts U/WU/SU/I/WI/SI). */
  getMoveNameJP(charId, slot = 'super') {
    const id = String(charId || 'unknown');
    const table = (typeof V12_JP_MOVES !== 'undefined' && V12_JP_MOVES)
      || (typeof window !== 'undefined' && window.V12_JP_MOVES)
      || {};
    const entry = table[id] || table[id.replace(/_kid$/, '')];
    const alias = { U: 'spec', WU: 'upSpec', SU: 'subSpec', I: 'super', WI: 'upSuper', SI: 'downSuper', airSpec: 'upSpec' };
    const s = alias[slot] || slot || 'super';
    if (entry && entry[s]) return entry[s];
    const c = this.profile(id).callouts;
    if (s === 'awaken') return c.aw || '覚醒!!';
    if (s === 'upSuper') return (c.sp[1] || c.sp[0] || '奥義!!');
    if (s === 'downSuper') return (c.sp[2] || c.sp[0] || '奥義!!');
    if (s === 'super') return (c.sp[0] || '奥義!!');
    if (s === 'upSpec') return (c.sk[1] || c.sk[0] || '忍術');
    if (s === 'subSpec') return (c.sk[1] || c.sk[0] || '忍術');
    return (c.sk[0] || '忍術');
  }

  /** Return the exact Japanese callout string for (charId, kind, moveHint). */
  getCallout(charId, kind = 'super', moveHint = '') {
    const p = this.profile(charId);
    const c = p.callouts;
    if (moveHint && /[\u3040-\u30ff\u4e00-\u9faf]/.test(String(moveHint))) return String(moveHint);
    const key = p.id + ':' + kind;
    const idx = this._calloutIdx[key] || 0;
    this._calloutIdx[key] = idx + 1;
    if (kind === 'victory') return c.v[idx % c.v.length];
    if (kind === 'awaken') return this.getMoveNameJP(charId, 'awaken');
    if (kind === 'spec') {
      const slot = (moveHint === 'spec' || moveHint === 'upSpec' || moveHint === 'subSpec' || moveHint === 'airSpec' || moveHint === 'U' || moveHint === 'WU' || moveHint === 'SU')
        ? moveHint : 'spec';
      return this.getMoveNameJP(charId, slot);
    }
    if (kind === 'super') {
      const slot = (moveHint === 'super' || moveHint === 'upSuper' || moveHint === 'downSuper' || moveHint === 'I' || moveHint === 'WI' || moveHint === 'SI')
        ? moveHint : 'super';
      return this.getMoveNameJP(charId, slot);
    }
    return '';
  }

  _isOffline() {
    return typeof OfflineAudioContext !== 'undefined' && this.ctx instanceof OfflineAudioContext;
  }

  _speak(text, p, kind) {
    if (!text || this.muted || !this.sfxOn || !this.voiceEnabled) return false;
    if (this._isOffline()) return false;
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') return false;
    const now = this.ctx ? this.ctx.currentTime : (Date.now() * 0.001);
    if (kind === 'spec') {
      // Prevent spamming or cutting off a dramatic super/victory callout
      if (now - this._lastSuperSpeak < 1.1) return false;
      if (now - this._lastSpecSpeak < 0.9) return false;
      this._lastSpecSpeak = now;
    } else {
      this._lastSuperSpeak = now;
    }
    try {
      window.speechSynthesis.cancel();
      const u = new window.SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      if (this._jpVoice) u.voice = this._jpVoice;
      u.pitch = p.pitch;
      u.rate = kind === 'victory' ? Math.max(1.06, +(p.rate - 0.06).toFixed(2)) : p.rate;
      u.volume = Math.max(0.05, Math.min(0.85, 0.85 * this.vol.master * this.vol.voice));
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Character voice & Japanese jutsu callouts.
   * kind: 'attack' | 'spec' | 'super' | 'awaken' | 'hurt' | 'victory' | 'guardbreak'
   * - 'super' / 'victory' / 'awaken' / 'spec': Japanese callout via Web Speech API (ja-JP) + warm musical/chakra accent.
   * - 'attack' / 'hurt' / 'guardbreak': short, crisp, warm percussion/breath impact cues (zero robotic formant buzzes!).
   * Returns duration in seconds (0 when muted/throttled).
   */
  voice(charId, kind = 'attack', moveHint = '') {
    if (this.muted || !this.sfxOn) return 0;
    if (!this.ensure() || !this.ctx) return 0;
    const ctx = this.ctx, now = ctx.currentTime, p = this.profile(charId);
    const key = p.id + ':' + kind;
    const cd = (kind === 'super' || kind === 'victory' || kind === 'awaken') ? 0.06 : 0.10;
    if (now - (this._lastVoice[key] || -1) < cd) return 0;
    this._lastVoice[key] = now;

    const isSuper = kind === 'super' || kind === 'awaken';
    const bus = isSuper ? 'top' : 'voice';
    const o = (...a) => this._o(...a), n = (...a) => this._n(...a);
    // Character-tinted warm pitch center (keeps every fighter subtly distinct without buzzing)
    const bodyF = Math.max(95, Math.min(240, p.f0 * 0.85));
    const breathF = Math.max(620, Math.min(1350, 620 + p.pitch * 480));

    if (kind === 'attack') {
      // Short, crisp martial-arts kiai-breath + cloth/air snap (zero nasal buzz)
      n(0.075, 0.24, breathF, breathF * 0.62, 'bandpass', 1.1, 0, { a: 0.008, bus });
      o('sine', bodyF * 1.15, bodyF * 0.58, 0.06, 0.24, 0, { a: 0.004, bus });
      return 0.085;
    }

    if (kind === 'hurt') {
      // Short warm muffled body-thud + quick air exhale
      o('sine', bodyF * 0.95, bodyF * 0.48, 0.095, 0.28, 0, { a: 0.004, bus });
      n(0.085, 0.20, breathF * 0.72, breathF * 0.42, 'bandpass', 1.0, 0.005, { a: 0.01, bus });
      return 0.10;
    }

    if (kind === 'guardbreak') {
      // Sharp stagger breath + low-mid chest thump
      o('sine', bodyF * 1.05, bodyF * 0.42, 0.14, 0.34, 0, { a: 0.004, bus });
      n(0.13, 0.26, breathF * 1.1, breathF * 0.45, 'bandpass', 1.1, 0.006, { a: 0.008, bus });
      return 0.15;
    }

    if (kind === 'spec') {
      const line = this.getCallout(charId, 'spec', moveHint);
      this._speak(line, p, 'spec');
      // Crisp chakra release breath + warm chime accent
      n(0.14, 0.22, breathF * 0.9, breathF * 1.45, 'bandpass', 1.3, 0, { a: 0.012, bus });
      o('sine', bodyF * 1.1, bodyF * 0.72, 0.11, 0.24, 0, { a: 0.005, bus });
      o('triangle', 520 * p.pitch, 780 * p.pitch, 0.12, 0.09, 0.02, { lp: 2200, bus });
      return 0.24;
    }

    if (kind === 'super') {
      this.duck(1.3, 0.42);
      const line = this.getCallout(charId, 'super', moveHint);
      this._speak(line, p, 'super');
      // Warm dramatic chakra surge + taiko pulse (supports the spoken jutsu callout)
      o('sine', 120, 42, 0.26, 0.48, 0, { drive: 1.6, bus: 'top' });
      n(0.24, 0.20, 560, 1850, 'bandpass', 1.3, 0, { swell: 0.6, bus: 'top' });
      o('triangle', 330 * p.pitch, 495 * p.pitch, 0.28, 0.09, 0.04, { lp: 2000, bus: 'top' });
      return 0.55;
    }

    if (kind === 'awaken') {
      this.duck(1.2, 0.45);
      const line = this.getCallout(charId, 'awaken', moveHint);
      this._speak(line, p, 'awaken');
      // Warm rising harmonic aura cue
      o('sine', 110, 48, 0.30, 0.44, 0, { drive: 1.5, bus: 'top' });
      n(0.28, 0.20, 420, 1600, 'bandpass', 1.2, 0, { swell: 0.7, bus: 'top' });
      o('triangle', 293.7, 440, 0.32, 0.09, 0.04, { lp: 1800, bus: 'top' });
      return 0.55;
    }

    if (kind === 'victory') {
      const line = this.getCallout(charId, 'victory', moveHint);
      this._speak(line, p, 'victory');
      // Warm Japanese pentatonic victory flourish (E - G - B)
      [329.6, 392.0, 493.9].forEach((f, i) => {
        o('triangle', f, f * 0.996, 0.28, 0.11, i * 0.065, { lp: 1900, bus });
      });
      o('sine', 164.8, 164.8, 0.32, 0.18, 0, { bus });
      return 0.48;
    }

    return 0;
  }
}

/* Public facade: SFX_V12 (auto-binds to the engine the game creates, or lazily creates one). */
var SFX_V12 = {
  _engine: null,
  _voiceEnabled: false,
  _muted: false,
  engine() { if (!this._engine) new SoundEngine(); return this._engine; },
  attach(e) {
    this._engine = e;
    if (e) {
      if (typeof e.setVoiceEnabled === 'function') e.setVoiceEnabled(this._voiceEnabled);
      if (typeof e.setMuted === 'function' && this._muted) e.setMuted(this._muted);
    }
    return this;
  },
  get voiceEnabled() { return this._engine ? this._engine.voiceEnabled : this._voiceEnabled; },
  set voiceEnabled(v) { this._voiceEnabled = !!v; if (this._engine) this._engine.setVoiceEnabled(!!v); },
  get muted() { return this._engine ? this._engine.muted : this._muted; },
  set muted(m) { this._muted = !!m; if (this._engine) this._engine.setMuted(!!m); },
  play(id) { this.engine().play(id); },
  jutsu(el, phase) { this.engine().jutsu(el, phase); },
  voice(charId, kind, moveHint) { return this.engine().voice(charId, kind, moveHint); },
  getMoveNameJP(charId, slot) { return this.engine().getMoveNameJP(charId, slot); },
  getCallout(charId, kind, moveHint) { return this.engine().getCallout(charId, kind, moveHint); },
  profile(charId) { return this.engine().profile(charId); },
  duck(d, depth) { this.engine().duck(d, depth); },
  setVolume(o) { this.engine().setVolume(o); },
  getPeak() { return this.engine().getPeak(); },
  SFX_IDS: V12_SFX_IDS, ELEMENTS: V12_ELEMENTS, VOICE_KINDS: V12_VOICE_KINDS, CALLOUTS: V12_CALLOUTS,
  JP_MOVES: (typeof V12_JP_MOVES !== 'undefined' ? V12_JP_MOVES : null)
};

/* Optional state watcher: derives Japanese jutsu callouts / impact breaths / land / fast-fall from fighter state transitions. */
SFX_V12.voiceId = function (f) {
  const d = f && f.def || {}; if (!f) return 'unknown';
  if (f.awakened) return d.awakenSpriteId || (window.V12_AWAKEN_MAP && window.V12_AWAKEN_MAP[d.id]) || d.id;
  return d.id || 'unknown';
};
SFX_V12.watch = function (getFighters) {
  if (this._watching) { this._getF = getFighters; return; }
  this._watching = true; this._getF = getFighters; const mem = new WeakMap();
  const SUPER = { super: 1, upSuper: 1, downSuper: 1 };
  const SPEC = { spec: 1, upSpec: 1, subSpec: 1, airSpec: 1 };
  const AIR = { jump: 1, fall: 1, airAtk: 1, airAtk2: 1, airAtk3: 1, airDownAtk: 1, airSpec: 1 };
  const BIG = { atk3: 1, atk4: 1, fwdAtk: 1, upAtk: 1, upAtk2: 1, upAtk3: 1, downAtk: 1, downAtk2: 1, downAtk3: 1, airAtk3: 1, airDownAtk: 1 };
  const self = this;
  (function loop() {
    try {
      const e = self._engine, list = self._getF && self._getF();
      if (e && e.ctx && list) for (const f of list) {
        if (!f) continue; const m = mem.get(f) || {}; const st = f.state, id = SFX_V12.voiceId(f);
        if (m.st !== st) {
          if (SUPER[st]) e.voice(id, 'super', st);
          else if (st === 'awaken') e.voice(id, 'awaken', st);
          else if (SPEC[st]) e.voice(id, 'spec', st);
          else if (st === 'guardBreak') e.voice(id, 'guardbreak');
          else if (st === 'victory') e.voice(id, 'victory');
          else if (st === 'hurt' || st === 'knockdown') { if (Math.random() < 0.55) e.voice(id, 'hurt'); }
          else if (BIG[st]) { if (Math.random() < 0.45) e.voice(id, 'attack'); }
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
  module.exports = { SoundEngine, SoundEngineLegacy, SFX_V12, V12_JP_MOVES: (typeof V12_JP_MOVES !== 'undefined' ? V12_JP_MOVES : null) };
}
