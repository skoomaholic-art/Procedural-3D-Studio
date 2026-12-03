// P3D animation/joints — иерархия шарниров для подвижных фигур.
// joint(parent, name, x,y,z) создаёт группу-шарнир и записывает её в rig.userData.joints[name].
// Иерархии по ТЗ: таз → бедро → голень → стопа; плечо → предплечье → кисть; шея → голова.
// Узлы лица и крепления предметов — отдельные, с userData.noMerge (их не трогает склейка).
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};

  function rig(group, type) { group.userData.joints = group.userData.joints || {}; group.userData.rigType = type; group.userData.rest = group.userData.rest || {}; return group; }

  function joint(rigRoot, parent, name, x = 0, y = 0, z = 0) {
    const j = new root.THREE.Group(); j.name = name; j.position.set(x, y, z); j.userData.joint = name; parent.add(j);
    rigRoot.userData.joints[name] = j; rigRoot.userData.rest[name] = [0, 0, 0]; return j;
  }

  // точка крепления (предмет в руке, седло, фара): отдельный узел, не склеивается
  function socket(rigRoot, parent, name, x = 0, y = 0, z = 0) {
    const s = joint(rigRoot, parent, name, x, y, z); s.userData.noMerge = true; s.userData.socket = true;
    (rigRoot.userData.sockets = rigRoot.userData.sockets || {})[name] = s; return s;
  }

  function jointsOf(g) { return (g.userData && g.userData.joints) || {}; }
  function setJoint(g, name, rx = 0, ry = 0, rz = 0) { const j = jointsOf(g)[name]; if (j) j.rotation.set(rx, ry, rz); return j; }
  function resetPose(g) { for (const [n, j] of Object.entries(jointsOf(g))) { const r = (g.userData.rest || {})[n] || [0, 0, 0]; j.rotation.set(r[0], r[1], r[2]); } return g; }

  // обязательные шарниры по типу рига
  const RIGS = {
    quadruped: ['body', 'neck', 'head', 'tail', 'legFL', 'legFR', 'legBL', 'legBR'],
    biped: ['hips', 'spine', 'neck', 'head', 'upperArmL', 'foreArmL', 'upperArmR', 'foreArmR', 'thighL', 'shinL', 'thighR', 'shinR']
  };
  // проверка рига: все обязательные шарниры есть
  function checkRig(g, required) { const J = jointsOf(g); const missing = required.filter(n => !J[n]); return { ok: missing.length === 0, missing }; }

  P3D.rig = rig;
  P3D.joint = joint;
  P3D.socket = socket;
  P3D.jointsOf = jointsOf;
  P3D.setJoint = setJoint;
  P3D.resetPose = resetPose;
  P3D.checkRig = checkRig;
  P3D.RIGS = RIGS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
