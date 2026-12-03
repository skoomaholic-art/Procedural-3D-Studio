// P3D generators/animals — лошадь (казахская степная по умолчанию) с ригом четвероногого.
// Тело — лофт сечений-суперэллипсов по таблице [z, верх, низ, полуширина] (из Tumar js/models/animals.js, конь ~152 см в холке),
// шея, голова, ноги, хвост — лофты в своих шарнирах. Шарниры: body, neck, head, tail, legFL/FR/BL/BR, kneeFL/FR/BL/BR.
// Смотрит в +z. Форма (рост, масть, грива, возраст, сложение) отделена от позы (pose) и снаряжения (saddle, bridle).
(function (root) {
  'use strict';
  const P3D = root.P3D, PI = Math.PI;

  // [z, верх, низ, полуширина] — взрослая лошадь, холка ≈ 1.55
  const HB = [
    [-0.93, 1.36, 1.24, 0.03], [-0.88, 1.46, 1.07, 0.15], [-0.78, 1.51, 0.99, 0.25], [-0.6, 1.52, 0.95, 0.31], [-0.36, 1.49, 0.87, 0.35], [-0.1, 1.47, 0.82, 0.37],
    [0.16, 1.49, 0.8, 0.36], [0.38, 1.55, 0.84, 0.32], [0.58, 1.53, 0.92, 0.27], [0.74, 1.44, 1.0, 0.23], [0.85, 1.33, 1.08, 0.17], [0.92, 1.24, 1.15, 0.07], [0.94, 1.2, 1.18, 0.02]];

  function bodyTable(bodyK, legLift, buildK, old = 0) {
    // старость: просевшая спина (верх середины туловища ниже)
    return HB.map(([z, t, b, w]) => { const sag = old * 0.05 * Math.max(0, 1 - Math.abs(z + 0.05) / 0.45); const mid = (t + b) / 2 + legLift, half = (t - b) / 2 * bodyK; return [z * bodyK, mid + half - sag, mid - half, w * bodyK * buildK]; });
  }
  function at(B, z) { let i = 0; while (i < B.length - 2 && B[i + 1][0] < z) i++; const a = B[i], b = B[i + 1], k = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); return a.map((v, j) => v + (b[j] - v) * k); }

  function leg(rig, body, name, x, z, B, front, mats, sock, opt) {
    const sec = at(B, z), jy = sec[2] + 0.14 * opt.bodyK; // шарнир — внутри тела над брюхом
    const J = P3D.joint(rig, body, 'leg' + name, x, jy, z);
    const L = jy, up = L * 0.48, kneeZ = front ? 0.02 : -0.09;
    const s = opt.legW;
    const upper = front
      ? [{ p: [0, 0.06, 0], w: 0.11 * s, u: 0.14 * s }, { p: [0, -up * 0.5, 0.01], w: 0.075 * s, u: 0.08 * s }, { p: [0, -up, kneeZ], w: 0.055 * s, u: 0.062 * s }]
      : [{ p: [0, 0.08, 0.02], w: 0.13 * s, u: 0.18 * s }, { p: [0, -up * 0.45, -0.02], w: 0.085 * s, u: 0.11 * s }, { p: [0, -up, kneeZ], w: 0.05 * s, u: 0.075 * s }];
    P3D.loft(J, upper, mats.coat, { seg: 9, n: 2.2, uS: 0.6 });
    const K = P3D.joint(rig, J, 'knee' + name, 0, -up, kneeZ), low = L - up;
    const lower = [{ p: [0, 0.02, 0], w: 0.052 * s, u: 0.06 * s }, { p: [0, -low * 0.55, 0], w: 0.038 * s, u: 0.044 * s }, { p: [0, -low * 0.78, 0.01], w: 0.046 * s, u: 0.05 * s }, { p: [0, -low + 0.085, 0.035], w: 0.04 * s, u: 0.042 * s }];
    P3D.loft(K, lower, sock ? mats.sock : mats.coat, { seg: 8, n: 2.1, uS: 0.4 });
    const hoof = P3D.add(K, new root.THREE.CylinderGeometry(0.048 * s, 0.062 * s, 0.09, 10), mats.hoof, 0, -low + 0.045, 0.045);
    hoof.rotation.x = 0.12;
    if (opt.feathers) P3D.loft(K, [{ p: [0, -low * 0.7, -0.02], w: 0.05 * s, u: 0.05 * s }, { p: [0, -low + 0.1, -0.01], w: 0.07 * s, u: 0.07 * s }], mats.mane, { seg: 7, jit: 0.3 });
    return J;
  }

  function buildHorse(p, ctx) {
    const THREE = root.THREE, mt = P3D.materials('horse');
    const foal = Math.max(0, Math.min(1, (2.5 - p.age) / 2.2)), old = Math.max(0, (p.age - 16) / 10);
    const bodyK = 1 - 0.22 * foal, legLift = 0.16 * foal, buildK = p.build * (1 - 0.12 * foal);
    const B = bodyTable(bodyK, legLift, buildK, Math.min(1, old));
    const coat = p.coatColor, mane = p.maneColor != null ? p.maneColor : P3D.shade(coat, 0.38);
    const mats = {
      coat: mt('coat', coat, { tex: 'fur.jpg', uvm: 0.6 }), mane: mt('mane', mane, { tex: 'fur.jpg', uvm: 0.3, side: 'double' }),
      sock: mt('socks', 0xe6dfd2, { tex: 'fur.jpg', uvm: 0.5 }), hoof: mt('hoof', 0x2a221a, { uvm: 0.3 }), eye: mt('eye', 0x120e0c, { uvm: 1 }),
      muzzle: mt('muzzle', P3D.shade(coat, 0.55), { tex: 'fur.jpg', uvm: 0.3 }), blaze: mt('blaze', 0xece6da, { uvm: 0.5 }),
      leather: mt('leather', 0x3a2618, { tex: 'cloth.jpg', uvm: 0.4 }), felt: mt('saddle_felt', 0x8e2a20, { tex: 'felt.jpg', uvm: 0.5 }), metal: mt('metal', 0x8a8a80, { uvm: 0.3 })
    };
    const g = new THREE.Group(); P3D.rig(g, 'quadruped');
    const body = P3D.joint(g, g, 'body', 0, 0, 0); g.userData.body = body;
    P3D.loft(body, B.map(([z, t, b, w]) => ({ p: [0, (t + b) / 2, z], w, u: (t - b) / 2, d: (t - b) / 2, n: 2.2 })), mats.coat, { seg: 16, flat: true, uS: 2.2, vS: 1 });

    // шея и голова
    const nb = at(B, 0.8 * bodyK), neckK = 1 + 0.1 * foal;
    const neck = P3D.joint(g, body, 'neck', 0, (nb[1] + nb[2]) / 2 + 0.04, 0.76 * bodyK);
    neck.rotation.x = 0; const nd = [0, 0.62 * neckK * bodyK, 0.42 * neckK * bodyK];
    const NS = [
      { p: [0, -0.06, -0.05], w: 0.2 * buildK, u: 0.3, d: 0.26 }, { p: [0, nd[1] * 0.35, nd[2] * 0.35], w: 0.14 * buildK, u: 0.2, d: 0.17 },
      { p: [0, nd[1] * 0.7, nd[2] * 0.7], w: 0.11 * buildK, u: 0.15, d: 0.13 }, { p: [0, nd[1], nd[2]], w: 0.095, u: 0.12, d: 0.11 }];
    const nk = P3D.loft(neck, NS, mats.coat, { seg: 12, uS: 1.2 });
    const head = P3D.joint(g, neck, 'head', 0, nd[1] + 0.02, nd[2] + 0.02);
    const hl = 0.58 * (1 - 0.15 * foal), hdir = [0, -0.62, 0.78];
    const HS = [
      { p: [0, 0.02, -0.04], w: 0.09, u: 0.1, d: 0.14 }, { p: [0, hdir[1] * hl * 0.25, hdir[2] * hl * 0.25], w: 0.095, u: 0.09, d: 0.12 },
      { p: [0, hdir[1] * hl * 0.65, hdir[2] * hl * 0.65], w: 0.07, u: 0.07, d: 0.075 }, { p: [0, hdir[1] * hl * 0.92, hdir[2] * hl * 0.92], w: 0.065, u: 0.06, d: 0.065 },
      { p: [0, hdir[1] * hl, hdir[2] * hl], w: 0.045, u: 0.04, d: 0.045 }];
    const hd = P3D.loft(head, HS.slice(0, 3), mats.coat, { seg: 12, n: 2.3, uS: 0.8 });
    P3D.loft(head, HS.slice(2), mats.muzzle, { seg: 12, n: 2.3, uS: 0.8, cap: true });
    void hd;
    for (const s of [-1, 1]) { // уши
      const e = P3D.add(head, new THREE.CylinderGeometry(0.004, 0.035, 0.14 * (1 + 0.2 * foal), 6), mats.coat, s * 0.06, 0.1, -0.02); e.rotation.set(-0.35, 0, s * -0.25);
    }
    const eyes = new THREE.Group(); eyes.name = 'eyes'; eyes.userData.noMerge = true; head.add(eyes); g.userData.eyes = eyes;
    for (const s of [-1, 1]) { const ey = P3D.add(eyes, P3D.sph(0.022, 8, 6), mats.eye, s * 0.085, hdir[1] * hl * 0.2, hdir[2] * hl * 0.2 + 0.01); ey.scale.set(0.6, 1, 1.2); }
    for (const s of [-1, 1]) P3D.add(head, P3D.sph(0.014, 6, 4), mats.eye, s * 0.03, hdir[1] * hl * 0.96 + 0.01, hdir[2] * hl * 0.96 + 0.025);
    if (p.blaze) { const bl = P3D.loft(head, [{ p: [0, hdir[1] * hl * 0.15, hdir[2] * hl * 0.15], w: 0.03, u: 0.002 }, { p: [0, hdir[1] * hl * 0.85, hdir[2] * hl * 0.85], w: 0.022, u: 0.002 }], mats.blaze, { seg: 6 }); bl.position.set(0, 0.075, 0.035); bl.rotation.x = -0.02; }

    // грива — лоскут по кольцам шеи, падает на правый бок; длина от maneLength
    if (p.maneLength > 0) {
      const fr = P3D.densify(nk.userData.frames, 3), M = 5, drop = 0.35 + p.maneLength * 1.1;
      P3D.ringPatch(neck, fr, PI * 0.5 + 0.25, i => PI * 0.5 - drop * (0.7 + 0.3 * Math.sin(i * 1.7)), (i, j) => 0.012 + 0.03 * (j / M) * (0.6 + p.maneLength), mats.mane, M);
      P3D.loft(head, [{ p: [0, 0.1, -0.02], w: 0.04, u: 0.02 }, { p: [0, 0.0, 0.12], w: 0.05, u: 0.02 }, { p: [0, -0.1, 0.14 + p.maneLength * 0.06], w: 0.02, u: 0.01 }], mats.mane, { seg: 6, jit: 0.3 }); // чёлка
    }

    // хвост
    const tb = at(B, -0.9 * bodyK), tail = P3D.joint(g, body, 'tail', 0, tb[1] - 0.04, -0.9 * bodyK);
    const tl = 0.25 + p.tailLength * (tb[1] - 0.35);
    P3D.loft(tail, [{ p: [0, 0.02, 0.03], w: 0.05, u: 0.05 }, { p: [0, -0.04, -0.08], w: 0.06, u: 0.06 }, { p: [0, -0.18, -0.15], w: 0.09, u: 0.08 }, { p: [0, -tl * 0.6, -0.2], w: 0.11, u: 0.09 }, { p: [0, -tl, -0.17], w: 0.05, u: 0.05 }, { p: [0, -tl - 0.04, -0.15], w: 0.01, u: 0.01 }], mats.mane, { seg: 9, jit: 0.25, js: ctx.seed });

    // ноги
    const lo = { bodyK, legW: (1 - 0.2 * foal) * (0.9 + 0.1 * p.build), feathers: p.feathers };
    const sk = { none: [0, 0, 0, 0], front: [1, 1, 0, 0], hind: [0, 0, 1, 1], all: [1, 1, 1, 1] }[p.socks];
    leg(g, body, 'FL', -0.2 * buildK, 0.62 * bodyK, B, true, mats, sk[0], lo); leg(g, body, 'FR', 0.2 * buildK, 0.62 * bodyK, B, true, mats, sk[1], lo);
    leg(g, body, 'BL', -0.21 * buildK, -0.62 * bodyK, B, false, mats, sk[2], lo); leg(g, body, 'BR', 0.21 * buildK, -0.62 * bodyK, B, false, mats, sk[3], lo);

    // снаряжение: седло (ер-тұрман: войлочный потник, деревянная лука) и узда
    if (p.saddle) {
      const sz = 0.3 * bodyK, sb = at(B, sz), top = sb[1];
      P3D.add(body, P3D.pillow(0.5 * buildK, 0.06, 0.66, 0.4, 0.7, 14, 6), mats.felt, 0, top - 0.005, sz).rotation.x = 0.04;
      P3D.add(body, P3D.pillow(0.34, 0.12, 0.46, 0.35, 0.6, 12, 6), mats.leather, 0, top + 0.05, sz);
      P3D.add(body, P3D.cyl(0.05, 0.07, 0.14, 8), mats.leather, 0, top + 0.14, sz + 0.22).rotation.x = 0.4;
      for (const s of [-1, 1]) { P3D.add(body, P3D.tube([[s * 0.2, top + 0.06, sz], [s * 0.27, top - 0.2, sz + 0.01], [s * 0.28, top - 0.42, sz + 0.02]], 0.008, 6, 4), mats.leather); P3D.add(body, new THREE.TorusGeometry(0.05, 0.008, 4, 10), mats.metal, s * 0.28, top - 0.46, sz + 0.02); }
      P3D.add(body, P3D.tube([[-0.36 * buildK, sb[2] + 0.25, sz], [0, sb[2] - 0.02, sz], [0.36 * buildK, sb[2] + 0.25, sz]], 0.02, 8, 4), mats.leather); // подпруга
    }
    if (p.bridle) {
      const a = hdir, k = hl;
      P3D.add(head, P3D.tube([[-0.1, a[1] * k * 0.6, a[2] * k * 0.6 - 0.02], [0, a[1] * k * 0.6 + 0.085, a[2] * k * 0.6 + 0.03], [0.1, a[1] * k * 0.6, a[2] * k * 0.6 - 0.02], [0, a[1] * k * 0.6 - 0.08, a[2] * k * 0.6 - 0.04]], 0.008, 12, 4, true), mats.leather);
      P3D.add(head, P3D.tube([[-0.1, 0.0, 0.0], [0, 0.12, -0.02], [0.1, 0.0, 0.0]], 0.008, 8, 4), mats.leather);
    }

    // рост в холке приводится к заданному одним масштабом
    const withers = Math.max(...B.map(r => r[1])), k = p.height / withers;
    g.scale.setScalar(k);
    P3D.bakeJoints(g);
    P3D.applyShadows(g, 0.07 / k);
    if (p.pose !== 'idle') P3D.applyPose(g, p.pose);
    g.userData.category = 'animals'; g.userData.withers = p.height;
    return g;
  }

  P3D.defineGenerator({
    id: 'animals.horse', version: '2.0.0', category: 'animals', rig: 'quadruped', budget: { lod0: 9000, lod1: 3500, lod2: 1200 },
    description: 'Лошадь со скелетом четвероногого: рост, масть, грива, хвост, возраст, сложение, поза, седло',
    params: {
      height: { type: 'number', min: 0.9, max: 1.85, default: 1.52, unit: 'м в холке' },
      coatColor: { type: 'color', default: 0x6a4028 },
      maneColor: { type: 'color' },
      maneLength: { type: 'number', min: 0, max: 1, default: 0.6 },
      tailLength: { type: 'number', min: 0, max: 1, default: 0.8 },
      age: { type: 'number', min: 0.3, max: 30, default: 7, unit: 'лет' },
      build: { type: 'number', min: 0.8, max: 1.25, default: 1 },
      socks: { type: 'enum', values: ['none', 'front', 'hind', 'all'], default: 'none' },
      blaze: { type: 'boolean', default: false },
      feathers: { type: 'boolean', default: false },
      saddle: { type: 'boolean', default: false },
      bridle: { type: 'boolean', default: true },
      pose: { type: 'enum', values: ['idle', 'graze', 'alert', 'lie', 'rear'], default: 'idle' }
    },
    build: buildHorse
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
