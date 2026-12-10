/* global AudioWorkletProcessor, registerProcessor, sampleRate */
class VisionsPcm extends AudioWorkletProcessor {
  constructor() {
    super()
    this.phase = 0
    this.sum = 0
    this.samples = 0
    this.offset = 0
    this.frame = new Int16Array(320)
  }

  process(inputs) {
    const input = inputs[0]?.[0]
    if (!input) return true
    for (const value of input) {
      this.sum += value
      this.samples++
      this.phase += 16000
      if (this.phase < sampleRate) continue
      this.phase -= sampleRate
      const sample = Math.max(-1, Math.min(1, this.sum / this.samples))
      this.frame[this.offset++] = Math.round(sample * (sample < 0 ? 32768 : 32767))
      this.sum = 0
      this.samples = 0
      if (this.offset === this.frame.length) {
        this.port.postMessage(this.frame.buffer, [this.frame.buffer])
        this.frame = new Int16Array(320)
        this.offset = 0
      }
    }
    return true
  }
}

registerProcessor('visions-pcm', VisionsPcm)
