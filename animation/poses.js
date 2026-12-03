// P3D animation/poses — именованные позы по типу рига и плавный переход между ними.
// Поза — {шарнир: [rx, ry, rz]} + rootY/rootRx (опускание/наклон всего тела). Отделена от формы: форма — параметры генератора.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  const POSES = {
    quadruped: {
      idle: {},
      graze: { neck: [0.95, 0, 0], head: [0.35, 0, 0] },
      alert: { neck: [-0.35, 0, 0], head: [-0.15, 0, 0], tail: [-0.3, 0, 0] },
      lie: { rootY: -0.62, legFL: [1.6, 0, 0], kneeFL: [-2.4, 0, 0], legFR: [1.5, 0, 0], kneeFR: [-2.3, 0, 0], legBL: [-1.3, 0, 0.1], kneeBL: [2.0, 0, 0], legBR: [-1.3, 0, -0.1], kneeBR: [2.0, 0, 0], neck: [0.2, 0, 0] },
      rear: { rootRx: -0.75, legFL: [-1.1, 0, 0], kneeFL: [1.4, 0, 0], legFR: [-0.9, 0, 0], kneeFR: [1.2, 0, 0], neck: [-0.4, 0, 0] }
    },
    biped: {
      idle: {},
      sit: { rootY: -0.45, thighL: [-1.5, 0, 0], thighR: [-1.5, 0, 0], shinL: [1.5, 0, 0], shinR: [1.5, 0, 0] },
      holdItem: { upperArmR: [-0.9, 0, 0], foreArmR: [-0.6, 0, 0] }
    }
  };

  function definePose(rigType, name, pose) { (POSES[rigType] = POSES[rigType] || {})[name] = pose; }
  function getPose(rigType, name) { return (POSES[rigType] || {})[name] || null; }
  function listPoses(rigType) { return Object.keys(POSES[rigType] || {}); }

  // применить позу (k — доля от 0 до 1 от позы покоя; для смешивания поз)
  function applyPose(g, pose, k = 1) {
    if (typeof pose === 'string') pose = getPose(g.userData.rigType, pose); if (!pose) return false;
    P3D.resetPose(g); const J = P3D.jointsOf(g), body = g.userData.body || null;
    for (const [n, r] of Object.entries(pose)) { if (n === 'rootY' || n === 'rootRx') continue; const j = J[n]; if (j) j.rotation.set(r[0] * k, r[1] * k, r[2] * k); }
    if (body) { const b0 = g.userData.bodyRest || (g.userData.bodyRest = { y: body.position.y, rx: body.rotation.x }); body.position.y = b0.y + (pose.rootY || 0) * k; body.rotation.x = b0.rx + (pose.rootRx || 0) * k; }
    return true;
  }

  // смесь двух поз (переход): t от 0 (a) до 1 (b)
  function blendPoses(g, a, b, t) {
    const pa = typeof a === 'string' ? getPose(g.userData.rigType, a) : a, pb = typeof b === 'string' ? getPose(g.userData.rigType, b) : b; const mix = {};
    for (const n of new Set([...Object.keys(pa || {}), ...Object.keys(pb || {})])) {
      const x = (pa || {})[n], y = (pb || {})[n];
      if (n === 'rootY' || n === 'rootRx') mix[n] = (x || 0) * (1 - t) + (y || 0) * t;
      else { const xa = x || [0, 0, 0], ya = y || [0, 0, 0]; mix[n] = [0, 1, 2].map(i => xa[i] * (1 - t) + ya[i] * t); }
    }
    return applyPose(g, mix, 1);
  }

  Object.assign(P3D, { POSES, definePose, getPose, listPoses, applyPose, blendPoses });
})(typeof globalThis !== 'undefined' ? globalThis : this);
