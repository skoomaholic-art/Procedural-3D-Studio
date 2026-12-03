// P3D core/noise — 3D value noise (тот же h3/n3, что в Tumar buildings.js) и фрактальная сумма.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const fr = x => x - Math.floor(x);
  const h3 = (x, y, z) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);

  // значение в [-1, 1]
  function n3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = t => t * t * (3 - 2 * t);
    const a = s(x - X), b = s(y - Y), c = s(z - Z), L = (i, j, k) => h3(X + i, Y + j, Z + k), l = (p, q, t) => p + (q - p) * t;
    return l(l(l(L(0, 0, 0), L(1, 0, 0), a), l(L(0, 1, 0), L(1, 1, 0), a), b),
             l(l(L(0, 0, 1), L(1, 0, 1), a), l(L(0, 1, 1), L(1, 1, 1), a), b), c) * 2 - 1;
  }

  // fbm: octaves слоёв, каждый вдвое чаще и слабее; seed сдвигает поле
  function fbm3(x, y, z, octaves = 3, seed = 0) {
    let sum = 0, amp = 1, f = 1, norm = 0; const o = seed * 17.17;
    for (let i = 0; i < octaves; i++) { sum += amp * n3(x * f + o, y * f - o, z * f + o * 0.5); norm += amp; amp *= 0.5; f *= 2; }
    return sum / norm;
  }

  P3D.noise3D = n3;
  P3D.n3 = n3;
  P3D.h3 = h3;
  P3D.fbm3 = fbm3;
})(typeof globalThis !== 'undefined' ? globalThis : this);
