
export class GameAudio {
    constructor(options = {}) {
        this.context = null;
        this.masterGain = null;

        this.ambienceGain = null;
        this.effectsGain = null;

        this.enabled = options.enabled !== false;
        this.volume = options.volume ?? 0.65;

        this.ambienceNodes = [];
        this.activeLoops = new Map();

        this.initialized = false;
        this.footstepTimer = 0;
        this.windTimer = 0;

        this.listenerPosition = {
            x: 0,
            y: 0,
            z: 0
        };
    }

    // --------------------------------------------------
    // Initialisierung
    // --------------------------------------------------

    async init() {
        if (this.initialized) {
            await this.context?.resume();
            return;
        }

        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) {
            console.warn('Web Audio API wird nicht unterstützt.');
            return;
        }

        this.context = new AudioContextClass();

        this.masterGain = this.context.createGain();
        this.masterGain.gain.value = this.volume;

        this.ambienceGain = this.context.createGain();
        this.ambienceGain.gain.value = 0.45;

        this.effectsGain = this.context.createGain();
        this.effectsGain.gain.value = 0.8;

        this.ambienceGain.connect(this.masterGain);
        this.effectsGain.connect(this.masterGain);
        this.masterGain.connect(this.context.destination);

        this.initialized = true;

        await this.context.resume();

        this.startAmbience();
    }

    // --------------------------------------------------
    // Hilfsfunktionen
    // --------------------------------------------------

    random(min, max) {
        return min + Math.random() * (max - min);
    }

    noiseBuffer(duration = 1) {
        const sampleRate = this.context.sampleRate;
        const length = Math.floor(sampleRate * duration);

        const buffer = this.context.createBuffer(
            1,
            length,
            sampleRate
        );

        const channel = buffer.getChannelData(0);

        for (let i = 0; i < length; i++) {
            channel[i] = Math.random() * 2 - 1;
        }

        return buffer;
    }

    playTone({
        frequency = 440,
        duration = 0.15,
        type = 'sine',
        volume = 0.15,
        destination = this.effectsGain,
        frequencyEnd = null
    } = {}) {
        if (!this.initialized || !this.enabled) return;

        const now = this.context.currentTime;

        const oscillator = this.context.createOscillator();
        const gain = this.context.createGain();

        oscillator.type = type;

        oscillator.frequency.setValueAtTime(
            frequency,
            now
        );

        if (frequencyEnd !== null) {
            oscillator.frequency.exponentialRampToValueAtTime(
                Math.max(1, frequencyEnd),
                now + duration
            );
        }

        gain.gain.setValueAtTime(volume, now);

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            now + duration
        );

        oscillator.connect(gain);
        gain.connect(destination);

        oscillator.start(now);
        oscillator.stop(now + duration + 0.02);
    }

    playNoise({
        duration = 0.2,
        volume = 0.15,
        filterFrequency = 1200,
        destination = this.effectsGain
    } = {}) {
        if (!this.initialized || !this.enabled) return;

        const now = this.context.currentTime;

        const source = this.context.createBufferSource();
        const filter = this.context.createBiquadFilter();
        const gain = this.context.createGain();

        source.buffer = this.noiseBuffer(duration);

        filter.type = 'lowpass';
        filter.frequency.value = filterFrequency;

        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(
            0.001,
            now + duration
        );

        source.connect(filter);
        filter.connect(gain);
        gain.connect(destination);

        source.start(now);
        source.stop(now + duration);
    }

    // --------------------------------------------------
    // Waldatmosphäre
    // --------------------------------------------------

    startAmbience() {
        if (!this.initialized || !this.enabled) return;

        this.stopAmbience();

        // Tiefer, sanfter Wind
        const wind = this.context.createOscillator();
        const windGain = this.context.createGain();
        const windFilter = this.context.createBiquadFilter();

        wind.type = 'sawtooth';
        wind.frequency.value = 45;

        windFilter.type = 'lowpass';
        windFilter.frequency.value = 180;

        windGain.gain.value = 0.025;

        wind.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(this.ambienceGain);

        wind.start();

        this.ambienceNodes.push({
            oscillator: wind,
            gain: windGain
        });

        // Windgeräusch
        const windNoise = this.context.createBufferSource();
        const noiseFilter = this.context.createBiquadFilter();
        const noiseGain = this.context.createGain();

        windNoise.buffer = this.noiseBuffer(3);
        windNoise.loop = true;

        noiseFilter.type = 'lowpass';
        noiseFilter.frequency.value = 350;

        noiseGain.gain.value = 0.025;

        windNoise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.ambienceGain);

        windNoise.start();

        this.ambienceNodes.push({
            source: windNoise,
            gain: noiseGain
        });

        this.scheduleBirds();
    }

    scheduleBirds() {
        if (!this.enabled || !this.initialized) return;

        const delay = this.random(5, 14) * 1000;

        const timer = setTimeout(() => {
            if (this.enabled && this.initialized) {
                this.playBird();
                this.scheduleBirds();
            }
        }, delay);

        this.ambienceNodes.push({
            timer
        });
    }

    playBird() {
        const base = this.random(1400, 2300);

        this.playTone({
            frequency: base,
            frequencyEnd: base * 1.35,
            duration: 0.16,
            type: 'sine',
            volume: 0.035,
            destination: this.ambienceGain
        });

        setTimeout(() => {
            if (!this.enabled) return;

            this.playTone({
                frequency: base * 1.25,
                frequencyEnd: base * 1.5,
                duration: 0.12,
                type: 'sine',
                volume: 0.025,
                destination: this.ambienceGain
            });
        }, 180);
    }

    stopAmbience() {
        for (const node of this.ambienceNodes) {
            if (node.timer) {
                clearTimeout(node.timer);
            }

            try {
                node.oscillator?.stop();
                node.source?.stop();
            } catch {
                // Node wurde bereits beendet.
            }
        }

        this.ambienceNodes.length = 0;
    }

    // --------------------------------------------------
    // Schritte
    // --------------------------------------------------

    updateFootsteps(delta, moving, sprinting = false) {
        if (!this.initialized || !this.enabled || !moving) {
            this.footstepTimer = 0;
            return;
        }

        const interval = sprinting ? 0.27 : 0.42;

        this.footstepTimer += delta;

        if (this.footstepTimer >= interval) {
            this.footstepTimer = 0;
            this.playFootstep(sprinting);
        }
    }

    playFootstep(sprinting = false) {
        const duration = sprinting ? 0.12 : 0.09;

        this.playNoise({
            duration,
            volume: sprinting ? 0.11 : 0.07,
            filterFrequency: 700
        });

        this.playTone({
            frequency: this.random(55, 85),
            frequencyEnd: 35,
            duration: 0.08,
            volume: 0.035,
            type: 'sine'
        });
    }

    // --------------------------------------------------
    // Holzfällen
    // --------------------------------------------------

    playChop() {
        this.playNoise({
            duration: 0.12,
            volume: 0.22,
            filterFrequency: 1500
        });

        this.playTone({
            frequency: 120,
            frequencyEnd: 45,
            duration: 0.16,
            volume: 0.15,
            type: 'triangle'
        });
    }

    playWoodBreak() {
        this.playNoise({
            duration: 0.55,
            volume: 0.24,
            filterFrequency: 800
        });

        this.playTone({
            frequency: 95,
            frequencyEnd: 25,
            duration: 0.45,
            volume: 0.17,
            type: 'sawtooth'
        });
    }

    // --------------------------------------------------
    // Bauen
    // --------------------------------------------------

    playBuild() {
        this.playTone({
            frequency: 240,
            frequencyEnd: 150,
            duration: 0.12,
            volume: 0.1,
            type: 'triangle'
        });

        this.playNoise({
            duration: 0.12,
            volume: 0.09,
            filterFrequency: 1100
        });
    }

    playHammer() {
        this.playTone({
            frequency: 450,
            frequencyEnd: 160,
            duration: 0.09,
            volume: 0.13,
            type: 'triangle'
        });
    }

    // --------------------------------------------------
    // Seile
    // --------------------------------------------------

    playRope() {
        this.playNoise({
            duration: 0.35,
            volume: 0.1,
            filterFrequency: 450
        });
    }

    // --------------------------------------------------
    // Lagerfeuer
    // --------------------------------------------------

    startFire(id = 'campfire') {
        if (!this.initialized || this.activeLoops.has(id)) return;

        const source = this.context.createBufferSource();
        const filter = this.context.createBiquadFilter();
        const gain = this.context.createGain();

        source.buffer = this.noiseBuffer(2);
        source.loop = true;

        filter.type = 'lowpass';
        filter.frequency.value = 900;

        gain.gain.value = 0.045;

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.ambienceGain);

        source.start();

        const timer = setInterval(() => {
            if (this.enabled && Math.random() < 0.4) {
                this.playTone({
                    frequency: this.random(500, 1200),
                    frequencyEnd: this.random(150, 300),
                    duration: 0.07,
                    volume: 0.025,
                    type: 'sine'
                });
            }
        }, 650);

        this.activeLoops.set(id, {
            source,
            gain,
            timer
        });
    }

    stopFire(id = 'campfire') {
        const loop = this.activeLoops.get(id);
        if (!loop) return;

        clearInterval(loop.timer);

        try {
            loop.source.stop();
        } catch {
            // Bereits beendet.
        }

        loop.source.disconnect();
        loop.gain.disconnect();

        this.activeLoops.delete(id);
    }

    // --------------------------------------------------
    // Regen
    // --------------------------------------------------

    startRain() {
        if (this.activeLoops.has('rain')) return;

        const source = this.context.createBufferSource();
        const filter = this.context.createBiquadFilter();
        const gain = this.context.createGain();

        source.buffer = this.noiseBuffer(3);
        source.loop = true;

        filter.type = 'lowpass';
        filter.frequency.value = 1800;

        gain.gain.value = 0.09;

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.ambienceGain);

        source.start();

        this.activeLoops.set('rain', {
            source,
            gain
        });
    }

    stopRain() {
        const loop = this.activeLoops.get('rain');
        if (!loop) return;

        try {
            loop.source.stop();
        } catch {
            // Bereits beendet.
        }

        loop.source.disconnect();
        loop.gain.disconnect();

        this.activeLoops.delete('rain');
    }

    // --------------------------------------------------
    // Allgemeine Geräuschposition
    // --------------------------------------------------

    setListenerPosition(x, y, z) {
        this.listenerPosition = { x, y, z };

        if (!this.context) return;

        const listener = this.context.listener;

        if (listener.positionX) {
            listener.positionX.value = x;
            listener.positionY.value = y;
            listener.positionZ.value = z;
        } else {
            listener.setPosition(x, y, z);
        }
    }

    playSpatialTone(position, frequency = 300) {
        if (!this.initialized || !this.enabled) return;

        const dx = position.x - this.listenerPosition.x;
        const dy = position.y - this.listenerPosition.y;
        const dz = position.z - this.listenerPosition.z;

        const distance = Math.sqrt(
            dx * dx + dy * dy + dz * dz
        );

        const attenuation = 1 / (1 + distance * 0.3);

        this.playTone({
            frequency,
            duration: 0.2,
            volume: 0.15 * attenuation
        });
    }

    // --------------------------------------------------
    // Einstellungen
    // --------------------------------------------------

    setVolume(value) {
        this.volume = Math.max(
            0,
            Math.min(1, value)
        );

        if (this.masterGain && this.context) {
            this.masterGain.gain.setTargetAtTime(
                this.volume,
                this.context.currentTime,
                0.05
            );
        }
    }

    setEnabled(enabled) {
        this.enabled = Boolean(enabled);

        if (!this.initialized) return;

        if (this.enabled) {
            this.startAmbience();
        } else {
            this.stopAmbience();

            for (const id of [...this.activeLoops.keys()]) {
                this.stopFire(id);
                this.stopRain();
            }
        }
    }

    // --------------------------------------------------
    // Aufräumen
    // --------------------------------------------------

    destroy() {
        this.stopAmbience();

        for (const id of [...this.activeLoops.keys()]) {
            this.stopFire(id);
            this.stopRain();
        }

        if (this.context) {
            this.context.close();
        }

        this.initialized = false;
    }
}
