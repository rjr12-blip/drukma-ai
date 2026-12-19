class DrukmaPcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.pending = new Float32Array(0);
    this.position = 0;
    this.output = [];
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || channel.length === 0) return true;

    const joined = new Float32Array(this.pending.length + channel.length);
    joined.set(this.pending, 0);
    joined.set(channel, this.pending.length);

    while (this.position + 1 < joined.length) {
      const index = Math.floor(this.position);
      const fraction = this.position - index;
      const sample = joined[index] * (1 - fraction) + joined[index + 1] * fraction;
      const clipped = Math.max(-1, Math.min(1, sample));
      this.output.push(clipped < 0 ? clipped * 32768 : clipped * 32767);
      this.position += this.step;

      if (this.output.length === 640) {
        const pcm = new Int16Array(640);
        for (let i = 0; i < 640; i++) pcm[i] = this.output[i];
        this.port.postMessage(pcm.buffer, [pcm.buffer]);
        this.output.length = 0;
      }
    }

    // A resampling step can advance beyond this render quantum (for example,
    // 48 kHz input uses a 3-sample step and 128-frame browser blocks). Consume
    // only samples that actually exist in `joined`; retain the overshoot as
    // the fractional position in the next block instead of resetting phase.
    const consumed = Math.min(Math.floor(this.position), joined.length);
    this.pending = joined.slice(consumed);
    this.position -= consumed;
    return true;
  }
}

registerProcessor("drukma-pcm-processor", DrukmaPcmProcessor);
