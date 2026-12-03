// P3D animation/locomotion — циклы движения: шаг/рысь/галоп четвероногих, шаг двуногих, взмах крыльев,
// вращение колёс, покачивание растений ветром. Вызывать каждый кадр с временем t (с); фигура должна иметь риг.
(function (root) {
  'use strict';
  const P3D = root.P3D = root.P3D || {};
  const S = Math.sin;

  // фазы ног: ПЛ, ПП, ЗЛ, ЗП (доля цикла)
  const GAITS = { walk: { f: 1.1, ph: [0, 0.5, 0.75, 0.25], amp: 0.42, bob: 0.02 }, trot: { f: 1.9, ph: [0, 0.5, 0.5, 0], amp: 0.55, bob: 0.045 }, gallop: { f: 2.6, ph: [0, 0.1, 0.55, 0.65], amp: 0.8, bob: 0.08 } };

  function quadruped(g, t, gait = 'walk', speedK = 1) {
    const G = GAITS[gait] || GAITS.walk, J = P3D.jointsOf(g), w = t * G.f * speedK * Math.PI * 2;
    ['FL', 'FR', 'BL', 'BR'].forEach((n, i) => {
      const a = w + G.ph[i] * Math.PI * 2, leg = J['leg' + n], knee = J['knee' + n], front = n[0] === 'F';
      if (leg) leg.rotation.x = S(a) * G.amp;
      if (knee) knee.rotation.x = front ? -Math.max(0, S(a + 1.2)) * G.amp * 1.6 : Math.max(0, S(a + 1.2)) * G.amp * 1.3;
    });
    if (J.neck) J.neck.rotation.x = S(w * 2) * 0.05;
    if (J.tail) J.tail.rotation.x = 0.1 + S(w) * 0.08;
    const body = g.userData.body; if (body) { const b0 = g.userData.bodyRest || (g.userData.bodyRest = { y: body.position.y, rx: body.rotation.x }); body.position.y = b0.y + Math.abs(S(w * 2)) * G.bob; }
  }

  function biped(g, t, speedK = 1) {
    const J = P3D.jointsOf(g), w = t * 1.8 * speedK * Math.PI * 2, a = 0.5;
    if (J.thighL) J.thighL.rotation.x = S(w) * a; if (J.thighR) J.thighR.rotation.x = -S(w) * a;
    if (J.shinL) J.shinL.rotation.x = Math.max(0, -S(w + 0.6)) * a * 1.4; if (J.shinR) J.shinR.rotation.x = Math.max(0, S(w + 0.6)) * a * 1.4;
    if (J.upperArmL) J.upperArmL.rotation.x = -S(w) * a * 0.6; if (J.upperArmR) J.upperArmR.rotation.x = S(w) * a * 0.6;
  }

  function wings(g, t, rate = 3) { const J = P3D.jointsOf(g), a = S(t * rate * Math.PI * 2) * 0.9; if (J.wingL) J.wingL.rotation.z = a; if (J.wingR) J.wingR.rotation.z = -a; }
  function wheels(g, distance) { const J = P3D.jointsOf(g); for (const [n, j] of Object.entries(J)) if (n.startsWith('wheel')) j.rotation.x = distance / (j.userData.radius || 0.4); }
  // ветер: ствол чуть гнётся, крона качается сильнее; strength 0..1
  function wind(g, t, strength = 0.4) { const J = P3D.jointsOf(g), k = strength * 0.04; if (J.trunk) { J.trunk.rotation.z = S(t * 0.9) * k; J.trunk.rotation.x = S(t * 0.7 + 1.3) * k * 0.6; } if (J.crown) J.crown.rotation.z = S(t * 1.7 + 0.5) * k * 1.5; }

  Object.assign(P3D, { GAITS, animateQuadruped: quadruped, animateBiped: biped, animateWings: wings, animateWheels: wheels, animateWind: wind });
})(typeof globalThis !== 'undefined' ? globalThis : this);
