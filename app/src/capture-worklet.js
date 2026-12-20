// Забирає звук з аудіопотоку шматками по 512 семплів разом із точним часом першого з них.
const SIZE = 512;

class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.count = 0;
    this.frame = 0;
    this.left = new Float32Array(SIZE);
    this.right = new Float32Array(SIZE);
  }

  process([input]) {
    if (!input || !input.length) return true;
    if (this.count === 0) this.frame = currentFrame;
    this.left.set(input[0], this.count);
    if (input[1]) this.right.set(input[1], this.count);
    this.count += input[0].length;
    if (this.count >= SIZE) {
      this.count = 0;
      const channels = input[1] ? [this.left.slice(), this.right.slice()] : [this.left.slice()];
      this.port.postMessage({ time: this.frame / sampleRate, channels }, channels.map((c) => c.buffer));
    }
    return true;
  }
}

registerProcessor('capture', Capture);
