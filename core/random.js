// P3D core/random — детерминированная случайность.
// Алгоритм перенесён из Tumar без изменений (Park–Miller, множитель 16807): смена алгоритма поменяла бы
// уже утверждённые модели. Независимые потоки (ветки, листья, материал) — через stream(seed, 'имя').
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  // rng(seed) → функция r(a=0, b=1); тот же код, что в Tumar js/models/buildings*.js
  function rng(seed) {
    let s = (Math.abs(seed | 0) % 2147483646) + 1;
    return (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (b - a) * ((s - 1) / 2147483646); };
  }

  // FNV-1a по строке → 32-битное целое
  function hashString(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  }

  // отдельный поток для части модели: stream(42,'leaves') не зависит от того, сколько чисел взяли ветки
  function stream(seed, name) { return rng(((seed | 0) ^ hashString(String(name))) & 0x7fffffff); }

  // обёртка с удобными методами
  function random(seed) {
    const r = rng(seed);
    r.int = (a, b) => Math.floor(r(a, b + 1));
    r.pick = arr => arr[Math.floor(r(0, arr.length)) % arr.length];
    r.sign = () => (r() < 0.5 ? -1 : 1);
    r.chance = p => r() < p;
    r.jitter = (v, k) => v * (1 + r(-k, k));
    r.gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += r(); return (s - 2) / 0.577; };
    return r;
  }

  P3D.rng = rng;
  P3D.seededRandom = rng;
  P3D.hashString = hashString;
  P3D.stream = stream;
  P3D.random = random;
})(typeof globalThis !== 'undefined' ? globalThis : this);
