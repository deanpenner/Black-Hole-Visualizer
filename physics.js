// Schwarzschild geodesics. Units: r_s = 1, c = 1, so GM = 1/2.
const Phys = (() => {
  const N = 1024, M = 256, H = 0.05, K = 10, E = Math.exp(K) - 1, INV = 2048;
  const lut = new Float32Array(N * M), esc = new Float32Array(N), inv = new Float32Array(INV * 2);
  const Ss = new Float64Array(N), As = new Float64Array(N);

  // Angular radius of the shadow for a hovering camera at radius r
  function shadow(r, m) {
    if (!m) return Math.asin(Math.min(1, 1 / r));
    const a = Math.asin(Math.min(1, 1.5 * Math.sqrt(3) * Math.sqrt(1 - 1 / r) / r));
    return r > 1.5 ? a : Math.PI - a;
  }

  // Follow light backwards from the camera for N viewing angles. u = 1/r obeys u'' = -u + 1.5 u^2.
  function trace(rc, m) {
    const ac = shadow(rc, m), u0 = 1 / rc, f0 = Math.sqrt(1 - m / rc), q = 1.5 * m;
    const ch = Math.cos(H), sh = Math.sin(H);
    for (let i = 0; i < N; i++) {
      const out = i >= 256;
      const a = out ? ac + (Math.PI - ac) * Math.expm1(K * (i - 256) / 767) / E + 1e-9
                    : ac * (1 - Math.expm1(K * (255 - i) / 255) / E);
      const al = Math.min(Math.PI - 1e-5, Math.max(1e-5, a)), sa = Math.sin(al), ca = Math.cos(al);
      let u = u0, d = u0 * f0 * ca / sa, lin = false, S = -1, s = sa, c = ca, gone = false;
      for (let j = 0; j < M; j++) {
        lut[j * N + i] = u * sa - u0 * s;
        const s2 = s * ch + c * sh; c = c * ch - s * sh; s = s2;
        if (!lin && m && ((d > 0 && u + d * H > 1) || u < -0.25)) lin = true;
        let un, dn;
        if (lin) { un = u + d * H; dn = d; }
        else {
          const h2 = H / 2, k1 = -u + q * u * u, ua = u + h2 * d, da = d + h2 * k1, k2 = -ua + q * ua * ua;
          const ub = u + h2 * da, db = d + h2 * k2, k3 = -ub + q * ub * ub, uc = u + H * db, dc = d + H * k3, k4 = -uc + q * uc * uc;
          un = u + H / 6 * (d + 2 * da + 2 * db + dc); dn = d + H / 6 * (k1 + 2 * k2 + 2 * k3 + k4);
        }
        if (S < 0 && !gone) {
          if (un >= 1 && (m || !out)) gone = true;
          else if (un <= 0) { // root of the cubic Hermite segment
            let t = u / (u - un);
            for (let k = 0; k < 4; k++) {
              const t2 = t * t, t3 = t2 * t;
              const v = (2 * t3 - 3 * t2 + 1) * u + (t3 - 2 * t2 + t) * H * d + (3 * t2 - 2 * t3) * un + (t3 - t2) * H * dn;
              const w = (6 * t2 - 6 * t) * (u - un) + (3 * t2 - 4 * t + 1) * H * d + (3 * t2 - 2 * t) * H * dn;
              t -= v / w;
            }
            S = (j + t) * H;
          }
        }
        u = un; d = dn;
      }
      if (out) { if (S < 0) S = M * H; Ss[i] = S; As[i] = al; esc[i] = S - (Math.PI - al); }
      else esc[i] = 0;
    }
    // Inverse: from total swept angle to viewing angle, with slope, for placing stars
    const sl = i => { const a = Math.max(257, i - 1), b = Math.min(N - 1, i + 1); return (As[b] - As[a]) / (Ss[b] - Ss[a] || -1e-9); };
    let i = N - 1;
    for (let k = 0; k < INV; k++) {
      const S = k / (INV - 1) * 2 * Math.PI;
      while (i > 257 && Ss[i - 1] < S) i--;
      if (i <= 257) { inv[2 * k] = 0; inv[2 * k + 1] = 0; continue; }
      const h = Ss[i - 1] - Ss[i], t = Math.min(1, Math.max(0, (S - Ss[i]) / h)), m0 = sl(i), m1 = sl(i - 1), t2 = t * t, t3 = t2 * t;
      inv[2 * k] = (2 * t3 - 3 * t2 + 1) * As[i] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * As[i - 1] + (t3 - t2) * h * m1;
      inv[2 * k + 1] = m0 + (m1 - m0) * t;
    }
    return ac;
  }

  // Speed of a circular orbit, as a hovering observer there measures it (steady for r > 3)
  const vCirc = r => Math.sqrt(0.5 / (r - 1));
  // Viewing angle at which light from radius r, swept angle ph away from the camera, arrives. Uses the last trace().
  function find(rc, ac, r, ph) {
    const y = Math.min(M - 1.001, ph / H), j = Math.floor(y), f = y - j, want = 1 / r;
    const ang = t => t >= 256 ? ac + (Math.PI - ac) * Math.expm1(K * (t - 256) / 767) / E : ac * (1 - Math.expm1(K * (255 - Math.min(t, 255)) / 255) / E);
    const u = t => { const i = Math.min(N - 2, Math.floor(t)), g = t - i, a = Math.max(1e-6, ang(t)), at = q => lut[q * N + i] * (1 - g) + lut[q * N + i + 1] * g;
      return (Math.sin(a + ph) / rc + at(j) * (1 - f) + at(j + 1) * f) / Math.max(1e-6, Math.sin(a)); };
    let lo = 0, hi = N - 1.001; for (let k = 0; k < 26; k++) { const m = (lo + hi) / 2; u(m) > want ? lo = m : hi = m; }
    return ang((lo + hi) / 2);
  }
  // The same table read the other way: for a viewing angle al, 1/r after sweeping ph, and the total sweep before the light leaves
  const texel = (al, ac) => al >= ac ? 256 + 767 * Math.log1p((al - ac) / (Math.PI - ac) * E) / K : 255 - 255 * Math.log1p((1 - al / ac) * E) / K;
  const mix = (al, ac, row) => { const t = Math.min(N - 1.001, Math.max(0, texel(al, ac))), i = Math.floor(t); return row[i] * (1 - t + i) + row[i + 1] * (t - i); };
  function at(rc, ac, al, ph) { const y = Math.min(M - 1.001, ph / H), j = Math.floor(y), g = q => mix(al, ac, lut.subarray(q * N, q * N + N)); return (Math.sin(al + ph) / rc + g(j) * (1 - y + j) + g(j + 1) * (y - j)) / Math.max(1e-6, Math.sin(al)); }
  const sweep = (al, ac) => mix(al, ac, esc) + Math.PI - al;
  return { find, at, sweep, N, M, INV, lut, esc, inv, shadow, trace, vCirc };
})();
if (typeof module !== 'undefined') module.exports = Phys;
