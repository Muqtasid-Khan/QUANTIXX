/**
 * Core numerical and statistical primitives for QUANTIX engines.
 */

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

export function variance(arr: number[], ddof = 1): number {
  if (arr.length <= ddof) return 0;
  const m = mean(arr);
  let s = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - m;
    s += d * d;
  }
  return s / (arr.length - ddof);
}

export function stdDev(arr: number[], ddof = 1): number {
  return Math.sqrt(Math.max(0, variance(arr, ddof)));
}

export function quantile(sortedArr: number[], q: number): number {
  if (sortedArr.length === 0) return 0;
  const pos = (sortedArr.length - 1) * Math.min(1, Math.max(0, q));
  const base = Math.floor(pos);
  const rest = pos - base;
  if (base + 1 < sortedArr.length) {
    return sortedArr[base] + rest * (sortedArr[base + 1] - sortedArr[base]);
  }
  return sortedArr[base];
}

export function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function norm2(a: number[]): number {
  return Math.sqrt(dot(a, a));
}

export function matVec(A: number[][], x: number[]): number[] {
  const n = A.length;
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const row = A[i];
    for (let j = 0; j < x.length; j++) s += row[j] * x[j];
    out[i] = s;
  }
  return out;
}

export function quadForm(w: number[], Sigma: number[][]): number {
  const n = w.length;
  if (n === 0 || Sigma.length !== n) {
    throw new Error('Quadratic form requires a non-empty square matrix matching the weight vector.');
  }
  if (!w.every(Number.isFinite)) {
    throw new Error('Quadratic form weights must all be finite numbers.');
  }
  for (let i = 0; i < n; i++) {
    if (!Array.isArray(Sigma[i]) || Sigma[i].length !== n) {
      throw new Error('Quadratic form matrix must be square and match the weight vector dimension.');
    }
    if (!Sigma[i].every(Number.isFinite)) {
      throw new Error('Quadratic form matrix must contain only finite numbers.');
    }
  }

  let total = 0;
  let magnitude = 0;
  for (let i = 0; i < n; i++) {
    let rowSum = 0;
    for (let j = 0; j < n; j++) {
      const term = w[i] * Sigma[i][j] * w[j];
      rowSum += Sigma[i][j] * w[j];
      magnitude += Math.abs(term);
    }
    total += w[i] * rowSum;
  }

  // Permit tiny floating-point negatives, but do not hide materially invalid variance.
  const tolerance = 1e-10 * Math.max(1, magnitude);
  if (total < -tolerance) {
    throw new Error(
      `Quadratic form is materially negative (${total}). Check covariance matrix validity.`
    );
  }
  return total < 0 ? 0 : total;
}

/**
 * Solves A * x = b via Gauss-Jordan elimination with partial pivoting and tiny ridge stabilization.
 */
export function solveLinearSystem(A: number[][], b: number[], ridge = 1e-10): number[] {
  const n = A.length;
  const M: number[][] = A.map((row, i) => {
    const copy = row.slice();
    copy[i] += ridge;
    copy.push(b[i]);
    return copy;
  });

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        maxRow = r;
      }
    }
    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }
    const pivot = Math.abs(M[col][col]) < 1e-12 ? 1e-12 : M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Cholesky decomposition L * L^T = A (with adaptive diagonal jitter if near-singular).
 */
export function choleskyDecomposition(A: number[][]): number[][] {
  const n = A.length;
  if (n === 0) {
    throw new Error('Cholesky decomposition requires a non-empty square matrix.');
  }
  for (let i = 0; i < n; i++) {
    if (!Array.isArray(A[i]) || A[i].length !== n || !A[i].every(Number.isFinite)) {
      throw new Error('Cholesky decomposition requires a finite square matrix.');
    }
    for (let j = 0; j < i; j++) {
      const scale = Math.max(1, Math.abs(A[i][j]), Math.abs(A[j][i]));
      if (Math.abs(A[i][j] - A[j][i]) > 1e-10 * scale) {
        throw new Error('Cholesky decomposition requires a symmetric matrix.');
      }
    }
  }

  let jitter = 0;

  for (let attempt = 0; attempt < 5; attempt++) {
    const L: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    let ok = true;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = A[i][j] + (i === j ? jitter : 0);
        for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
        if (i === j) {
          if (sum <= 1e-14) {
            ok = false;
            break;
          }
          L[i][j] = Math.sqrt(sum);
        } else {
          L[i][j] = sum / L[j][j];
        }
      }
      if (!ok) break;
    }
    if (ok) return L;
    jitter = jitter === 0 ? 1e-8 : jitter * 10;
  }
  throw new Error(
    'Cholesky decomposition failed after diagonal-jitter attempts. The covariance matrix may not be positive semidefinite.'
  );
}

/**
 * Standard Normal CDF Phi(x) via Abramowitz & Stegun 7.1.26 erf approximation.
 */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1.0 / (1.0 + 0.3275911 * ax);
  const y =
    1.0 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return 0.5 * (1.0 + sign * y);
}

export function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/**
 * Acklam's high-precision inverse standard normal CDF Phi^-1(p).
 */
export function inverseNormalCdf(p: number): number {
  const clamped = Math.min(1 - 1e-12, Math.max(1e-12, p));
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}
