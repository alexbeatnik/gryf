import { Gate, HowlDetector, Limiter } from './rig-dsp.js';

class RigInput extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'depth', defaultValue: 0.2, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.gate = new Gate(sampleRate);
    this.howl = new HowlDetector(sampleRate);
    this.port.onmessage = ({ data }) => (this.howl.patience = data);
  }

  process([[input]], [[output]], { depth }) {
    if (!input) return true;
    if (this.howl.process(input)) this.port.postMessage('howl');
    this.gate.process(input, output, depth[0]);
    return true;
  }
}

class RigOutput extends AudioWorkletProcessor {
  constructor() {
    super();
    this.limiter = new Limiter(sampleRate);
  }

  process([input], [output]) {
    if (input.length) this.limiter.process(input, output);
    return true;
  }
}

registerProcessor('rig-input', RigInput);
registerProcessor('rig-output', RigOutput);
