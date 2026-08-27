class PresenceAudioAnalyzer {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.sourceNode = null;
        this.audioElement = null;

        // Normalized and smoothed data (0.0 -> 1.0)
        this.data = {
            audioLevel: 0,
            bass: 0,
            mid: 0,
            high: 0
        };

        this.rawFrequencyData = null;
    }

    init(audioElement) {
        if (!this.audioContext) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                this.audioContext = new AudioContext();
            } else {
                return; // Not supported
            }
        }

        if (this.audioContext.state === "suspended") {
            this.audioContext.resume();
        }

        if (!this.analyser) {
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 1024;
            this.analyser.smoothingTimeConstant = 0.8; 
            this.rawFrequencyData = new Uint8Array(this.analyser.frequencyBinCount);
        }

        // Only create the source node once per audio element to prevent errors
        if (this.audioElement !== audioElement) {
            if (this.sourceNode) {
                this.sourceNode.disconnect();
            }
            this.audioElement = audioElement;
            this.sourceNode = this.audioContext.createMediaElementSource(this.audioElement);
            this.sourceNode.connect(this.analyser);
            this.analyser.connect(this.audioContext.destination);
        }
    }

    update() {
        if (!this.analyser || !this.rawFrequencyData) {
            return this.decay();
        }

        this.analyser.getByteFrequencyData(this.rawFrequencyData);

        let bassSum = 0;
        let midSum = 0;
        let highSum = 0;
        
        const binCount = this.analyser.frequencyBinCount; // 512 for 1024 fftSize
        
        // Frequencies for 44.1kHz (Bin size ~43Hz)
        // Bass: ~0-250Hz (Bins 0-5)
        // Mid: ~250-4000Hz (Bins 6-93)
        // High: ~4000-22050Hz (Bins 94-511)
        
        const bassEnd = 6;
        const midEnd = 94;

        for (let i = 0; i < binCount; i++) {
            const val = this.rawFrequencyData[i] / 255.0; // Normalize 0-1
            if (i < bassEnd) bassSum += val;
            else if (i < midEnd) midSum += val;
            else highSum += val;
        }

        const rawBass = bassSum / bassEnd;
        const rawMid = midSum / (midEnd - bassEnd);
        const rawHigh = highSum / (binCount - midEnd);
        
        // Audio level is weighted towards mids/speech
        const rawLevel = (rawBass * 0.2) + (rawMid * 0.7) + (rawHigh * 0.1);

        // Exponential smoothing
        const smoothing = 0.25; 
        this.data.audioLevel += (rawLevel - this.data.audioLevel) * smoothing;
        this.data.bass += (rawBass - this.data.bass) * smoothing;
        this.data.mid += (rawMid - this.data.mid) * smoothing;
        this.data.high += (rawHigh - this.data.high) * smoothing;

        return this.data;
    }

    // Smoothly decay to zero when audio ends/errors
    decay() {
        const decayFactor = 0.1;
        this.data.audioLevel += (0 - this.data.audioLevel) * decayFactor;
        this.data.bass += (0 - this.data.bass) * decayFactor;
        this.data.mid += (0 - this.data.mid) * decayFactor;
        this.data.high += (0 - this.data.high) * decayFactor;
        return this.data;
    }

    getValues() {
        return this.data;
    }

    cleanup() {
        if (this.audioContext) {
            if (this.sourceNode) {
                this.sourceNode.disconnect();
                this.sourceNode = null;
            }
            if (this.analyser) {
                this.analyser.disconnect();
                this.analyser = null;
            }
            // Do not close AudioContext completely if we want to reuse it, 
            // but for full cleanup:
            this.audioContext.close();
            this.audioContext = null;
            this.audioElement = null;
        }
        
        this.data.audioLevel = 0;
        this.data.bass = 0;
        this.data.mid = 0;
        this.data.high = 0;
    }
}

export const presenceAudioAnalyzer = new PresenceAudioAnalyzer();
