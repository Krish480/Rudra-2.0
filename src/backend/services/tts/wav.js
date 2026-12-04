/**
 * PCM to WAV Audio Container Converter
 * Rudra 2.0
 */

/**
 * Converts raw PCM audio samples into a valid WAV audio Buffer (RIFF format).
 * 
 * @param {Float32Array|Int16Array|number[]} pcmData - Raw PCM audio samples
 * @param {number} [sampleRate=24000] - Sample rate in Hz (default 24000 for Kokoro)
 * @param {number} [numChannels=1] - Channel count (1 = mono, 2 = stereo)
 * @returns {Buffer} Node.js Buffer containing complete 44-byte WAV header + Int16 PCM payload
 */
export function pcmToWav(pcmData, sampleRate = 24000, numChannels = 1) {
    if (!pcmData || typeof pcmData.length !== "number") {
        throw new Error("Invalid or empty PCM data provided for WAV conversion.");
    }

    const numSamples = pcmData.length;
    const bitsPerSample = 16;
    const bytesPerSample = bitsPerSample / 8;
    const blockAlign = numChannels * bytesPerSample;
    const byteRate = sampleRate * blockAlign;
    const dataSize = numSamples * bytesPerSample;
    const chunkSizeBytes = 36 + dataSize; // 44 - 8 + dataSize

    const buffer = Buffer.alloc(44 + dataSize);

    // 1. RIFF Chunk Descriptor
    buffer.write("RIFF", 0);
    buffer.writeUInt32LE(chunkSizeBytes, 4);
    buffer.write("WAVE", 8);

    // 2. fmt Sub-chunk
    buffer.write("fmt ", 12);
    buffer.writeUInt32LE(16, 16);          // Subchunk1Size (16 for PCM format)
    buffer.writeUInt16LE(1, 20);           // AudioFormat (1 = uncompressed PCM)
    buffer.writeUInt16LE(numChannels, 22); // NumChannels
    buffer.writeUInt32LE(sampleRate, 24);  // SampleRate (e.g. 24000)
    buffer.writeUInt32LE(byteRate, 28);    // ByteRate
    buffer.writeUInt16LE(blockAlign, 32);  // BlockAlign
    buffer.writeUInt16LE(bitsPerSample, 34);// BitsPerSample (16-bit)

    // 3. data Sub-chunk
    buffer.write("data", 36);
    buffer.writeUInt32LE(dataSize, 40);

    // 4. Write PCM samples as 16-bit Little-Endian signed integers
    let offset = 44;
    if (pcmData instanceof Float32Array) {
        for (let i = 0; i < numSamples; i++) {
            const s = Math.max(-1, Math.min(1, pcmData[i]));
            const int16Val = s < 0 ? s * 0x8000 : s * 0x7FFF;
            buffer.writeInt16LE(Math.round(int16Val), offset);
            offset += 2;
        }
    } else if (pcmData instanceof Int16Array) {
        for (let i = 0; i < numSamples; i++) {
            buffer.writeInt16LE(pcmData[i], offset);
            offset += 2;
        }
    } else {
        for (let i = 0; i < numSamples; i++) {
            const s = Math.max(-1, Math.min(1, pcmData[i]));
            const int16Val = s < 0 ? s * 0x8000 : s * 0x7FFF;
            buffer.writeInt16LE(Math.round(int16Val), offset);
            offset += 2;
        }
    }

    return buffer;
}
