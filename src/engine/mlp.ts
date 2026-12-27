import { gaussian, type Rng } from "./rng";

/**
 * A small multilayer perceptron with ReLU hidden units and a softmax output,
 * trained with cross-entropy. All parameters live in one flat Float64Array so
 * that replay, EWC and diagnostics can treat them as a single vector.
 */
export class MLP {
  readonly sizes: readonly number[];
  readonly params: Float64Array;
  private readonly wOff: number[] = [];
  private readonly bOff: number[] = [];
  private readonly acts: Float64Array[] = [];
  private readonly deltas: Float64Array[] = [];

  constructor(sizes: readonly number[], rng: Rng) {
    if (sizes.length < 2) throw new Error("MLP needs at least an input and an output layer.");
    this.sizes = sizes;
    let count = 0;
    for (let l = 0; l < sizes.length - 1; l++) {
      const nIn = sizes[l]!;
      const nOut = sizes[l + 1]!;
      this.wOff.push(count);
      count += nIn * nOut;
      this.bOff.push(count);
      count += nOut;
    }
    this.params = new Float64Array(count);
    for (let l = 0; l < sizes.length - 1; l++) {
      const nIn = sizes[l]!;
      const nOut = sizes[l + 1]!;
      const scale = Math.sqrt(2 / nIn); // He initialisation
      const off = this.wOff[l]!;
      for (let k = 0; k < nIn * nOut; k++) this.params[off + k] = gaussian(rng) * scale;
    }
    for (const s of sizes) {
      this.acts.push(new Float64Array(s));
      this.deltas.push(new Float64Array(s));
    }
  }

  get paramCount(): number {
    return this.params.length;
  }

  /** Forward pass for one example. Returns the class probabilities (a view that is reused). */
  forward(x: ArrayLike<number>, xOffset = 0): Float64Array {
    const p = this.params;
    const L = this.sizes.length - 1;
    const a0 = this.acts[0]!;
    for (let i = 0; i < a0.length; i++) a0[i] = x[xOffset + i]!;
    for (let l = 0; l < L; l++) {
      const nIn = this.sizes[l]!;
      const nOut = this.sizes[l + 1]!;
      const aIn = this.acts[l]!;
      const aOut = this.acts[l + 1]!;
      const w = this.wOff[l]!;
      const b = this.bOff[l]!;
      for (let j = 0; j < nOut; j++) {
        let z = p[b + j]!;
        const row = w + j * nIn;
        for (let i = 0; i < nIn; i++) z += p[row + i]! * aIn[i]!;
        aOut[j] = l < L - 1 ? (z > 0 ? z : 0) : z;
      }
    }
    const out = this.acts[L]!;
    let max = -Infinity;
    for (let j = 0; j < out.length; j++) if (out[j]! > max) max = out[j]!;
    let sum = 0;
    for (let j = 0; j < out.length; j++) {
      const e = Math.exp(out[j]! - max);
      out[j] = e;
      sum += e;
    }
    for (let j = 0; j < out.length; j++) out[j] = out[j]! / sum;
    return out;
  }

  /**
   * Backpropagation for one example. Adds `scale * dLoss/dParams` to `grad`
   * and returns the cross-entropy loss of the example.
   */
  accumulateGradient(
    x: ArrayLike<number>,
    xOffset: number,
    label: number,
    grad: Float64Array,
    scale: number,
  ): number {
    const probs = this.forward(x, xOffset);
    const L = this.sizes.length - 1;
    const loss = -Math.log(Math.max(probs[label]!, 1e-12));
    const dOut = this.deltas[L]!;
    for (let j = 0; j < dOut.length; j++) dOut[j] = probs[j]! - (j === label ? 1 : 0);
    const p = this.params;
    for (let l = L - 1; l >= 0; l--) {
      const nIn = this.sizes[l]!;
      const nOut = this.sizes[l + 1]!;
      const aIn = this.acts[l]!;
      const d = this.deltas[l + 1]!;
      const dPrev = this.deltas[l]!;
      const w = this.wOff[l]!;
      const b = this.bOff[l]!;
      if (l > 0) dPrev.fill(0);
      for (let j = 0; j < nOut; j++) {
        const dj = d[j]!;
        if (dj === 0) continue;
        const row = w + j * nIn;
        const sdj = scale * dj;
        for (let i = 0; i < nIn; i++) {
          grad[row + i] = grad[row + i]! + sdj * aIn[i]!;
          if (l > 0) dPrev[i] = dPrev[i]! + p[row + i]! * dj;
        }
        grad[b + j] = grad[b + j]! + sdj;
      }
      if (l > 0) {
        for (let i = 0; i < nIn; i++) if (aIn[i]! <= 0) dPrev[i] = 0; // ReLU derivative
      }
    }
    return loss;
  }

  predict(x: ArrayLike<number>, xOffset = 0): number {
    const probs = this.forward(x, xOffset);
    let best = 0;
    for (let j = 1; j < probs.length; j++) if (probs[j]! > probs[best]!) best = j;
    return best;
  }
}
