# Проход детализации для построек (только для выгрузки в библиотеку; в игру не идёт).
# Правит рабочую копию js/models/buildings*.js:
#  - тон каждой доски/камня/черепицы чуть разный (цвета вершин) — вместо фактуры;
#  - кладка: на крупных каменных/кирпичных/цокольных брусках — отдельные блоки со швами;
#  - двускатные кровли: ряды гонта/черепицы кусками; вальмовые — ряды по всем скатам и накладки на рёбрах.
import re, sys

HELPERS = r'''
// ---- проход детализации (библиотека) ----
const JR=rng(4242), JIT=/^(wood|bark|stone|brick|shingles|thatch|hay)\.jpg$/, MASON=/^(stone|brick)\.jpg$/;
// параметры рядов кровли по фактуре: шаг ряда, длина кусков, толщина, разброс тона
const CRS={ 'metal.jpg':{rib:.55,th:.03},  'shingles.jpg':{step:.26,seg:[.26,.5],th:.022,j:.14}, 'thatch.jpg':{step:.4,seg:[2.5,5],th:.07,j:.1}, 'hay.jpg':{step:.4,seg:[2.5,5],th:.07,j:.1} };
function tint(geo,k){ const n=geo.attributes.position.count, c=new Float32Array(n*3); for(let i=0;i<n;i++){ c[i*3]=k; c[i*3+1]=k*(.99+JR()*.02); c[i*3+2]=k*(.98+JR()*.03); } geo.setAttribute('color',new THREE.BufferAttribute(c,3)); return geo; }
const jk=(a=.24)=>1-a*.62+JR()*a;
// блоки кладки на вертикальных гранях бруска w×h×d (в его локальных осях), детьми меша
function masonry(mesh,w,h,d,mat){ if(h<.18||(h>1.3&&Math.max(w,d)>1.6)||(w<.7&&d<.7&&h<1.3)||(w<.25||d<.25)) return; const br=mat.userData.tex==='brick.jpg', nC=Math.max(1,Math.round(h/(br?.16:.24))), ch=h/nC, gap=br?.016:.022, pr=.012, LB=br?[.22,.1]:[.28,.3];
  const face=(len,nx,nz,off)=>{ if(len<.5) return; for(let r=0;r<nC;r++){ let x=-len/2+(r%2?JR()*.2:0); const y=-h/2+ch*(r+.5);
      while(x<len/2-.05){ const L=Math.min(len/2-x,LB[0]+JR()*LB[1]); if(L>.08){ const g=tint(new THREE.BoxGeometry(Math.max(.04,L-gap),ch-gap,pr*2),jk()); const m=new THREE.Mesh(g,mat);
          const cx=x+L/2; if(nz) m.position.set(cx,y,nz*(off+pr*.4)); else { m.position.set(nx*(off+pr*.4),y,cx); m.rotation.y=Math.PI/2; } mesh.add(m); } x+=L; } } };
  face(w,0,1,d/2); face(w,0,-1,d/2); face(d,1,0,w/2); face(d,-1,0,w/2); }
// доски на крупных тонких деревянных щитах (пол, стены, ворота): швы и разный тон
function planks(mesh,w,h,d,mat){ if(mat.userData.tex!=='wood.jpg') return; const dims=[w,h,d], t=Math.min(w,h,d), ti=dims.indexOf(t); if(t>.12) return;
  const o=[0,1,2].filter(i=>i!==ti); if(dims[o[0]]<1.2||dims[o[1]]<1.2) return; const along=dims[o[0]]>=dims[o[1]]?o[0]:o[1], across=o[0]===along?o[1]:o[0];
  const n=Math.max(2,Math.round(dims[across]/.17)), pw=dims[across]/n;
  for(let k=0;k<n;k++) for(const sd of [-1,1]){ const sz=[0,0,0]; sz[along]=dims[along]-.01; sz[across]=pw-.012; sz[ti]=.008; const g=tint(new THREE.BoxGeometry(sz[0],sz[1],sz[2]),jk(.18)); const m=new THREE.Mesh(g,mat);
      const p=[0,0,0]; p[across]=-dims[across]/2+pw*(k+.5); p[ti]=sd*(t/2+.004); m.position.set(p[0],p[1],p[2]); mesh.add(m); } }
// ряды покрытия на плоском скате: A,B — низ ската (по карнизу), C,D — верх (над A и B); n — нормаль наружу
function courses(par,mat,A,B,C,D){ const P=CRS[mat.userData.tex]; if(!P||!/roof|thatch|straw/.test(mat.name)) return; const {step,seg,th}=P;
  if(P.rib){ const bl=(u,v)=>A.clone().lerp(B,u).lerp(C.clone().lerp(D,u),v), W=A.distanceTo(B), n=Math.max(2,Math.round(W/P.rib)); const nrm=V().subVectors(B,A).cross(V().subVectors(bl(.5,1),bl(.5,0))).normalize(); if(nrm.y<0) nrm.negate();
    for(let k=1;k<n;k++){ const u=k/n, a=bl(u,0).addScaledVector(nrm,th*.5+.004), c=bl(u,1).addScaledVector(nrm,th*.5+.004); if(a.distanceTo(c)<.1) continue; const g=new THREE.Mesh(new THREE.BoxGeometry(.025,th,a.distanceTo(c)),mat);
      const z=V().subVectors(c,a).normalize(), x=V().crossVectors(nrm,z).normalize(); g.position.copy(a).lerp(c,.5); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,nrm,z)); par.add(g); } return; } const bl=(u,v)=>A.clone().lerp(B,u).lerp(C.clone().lerp(D,u),v);
  const H=bl(.5,0).distanceTo(bl(.5,1)); const rows=Math.max(2,Math.round(H/step)), nrm=V().subVectors(B,A).cross(V().subVectors(bl(.5,1),bl(.5,0))).normalize(); if(nrm.y<0) nrm.negate();
  for(let r=0;r<rows;r++){ const v0=r/rows, v1=(r+1)/rows, p0=bl(0,(v0+v1)/2), p1=bl(1,(v0+v1)/2), L=p0.distanceTo(p1); if(L<.15) continue;
    const ux=V().subVectors(p1,p0).normalize(), sl=V().subVectors(bl(.5,v1),bl(.5,v0)), sh=sl.length()*1.12, uz=sl.normalize();
    let t=-(r%2?JR()*.4:0); while(t<L){ const l=Math.min(L-Math.max(t,0),(seg[0]+JR()*(seg[1]-seg[0]))); const a=Math.max(t,0); if(l>.06){
        const g=tint(new THREE.BoxGeometry(l-.012,th,sh),jk(P.j)); const m=new THREE.Mesh(g,mat); const c=p0.clone().addScaledVector(ux,a+l/2).addScaledVector(nrm,th*.5+.004+r*.0006);
        m.position.copy(c); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ux,nrm,V().crossVectors(ux,nrm))); par.add(m); } t+=l; } } }
'''

def patch(src):
    s = open(src).read()
    # 1) helpers after rng()
    i = s.index('\n', s.index('function rng(seed)'))
    s = s[:i+1] + HELPERS + s[i+1:]
    # 2) materials: mark jitter / masonry
    s = s.replace("if(ex.wob) m.userData.wob=ex.wob; if(ex.keep) m.userData.keep=true; return c[part]=m; }; }",
                  "if(ex.wob) m.userData.wob=ex.wob; if(ex.keep) m.userData.keep=true; m.userData.tex=tex||''; if(!ex.keep&&JIT.test(tex||'')) m.userData.jit=true; if(!ex.keep&&MASON.test(tex||'')) m.userData.mason=true; return c[part]=m; }; }")
    # 3) box: tint + masonry
    old_box = "box:(w,h,d,mat,x,y,z,rx,ry,rz,par)=>put(new THREE.BoxGeometry(w,h,d,sg(w,mat),sg(h,mat),sg(d,mat)),mat,x,y,z,rx,ry,rz,par),"
    assert old_box in s, 'box'
    s = s.replace(old_box, "box:(w,h,d,mat,x,y,z,rx,ry,rz,par)=>{ const geo=new THREE.BoxGeometry(w,h,d,sg(w,mat),sg(h,mat),sg(d,mat)); if(mat.userData&&mat.userData.jit) tint(geo,jk()); const me=put(geo,mat,x,y,z,rx,ry,rz,par); if(mat.userData&&mat.userData.mason) masonry(me,w,h,d,mat); if(mat.userData&&mat.userData.jit) planks(me,w,h,d,mat); return me; },")
    # 4) bake: carry vertex colours
    s = s.replace("const P=new Float32Array(n*3), N=new Float32Array(n*3), UV=new Float32Array(n*2), OWN=new Uint8Array(n); let o=0;",
                  "const P=new Float32Array(n*3), N=new Float32Array(n*3), UV=new Float32Array(n*2), OWN=new Uint8Array(n), COL=new Float32Array(n*3).fill(1); let o=0, hasCol=false;")
    s = s.replace("if(g.attributes.uv) UV.set(g.attributes.uv.array,o*2);",
                  "if(g.attributes.uv) UV.set(g.attributes.uv.array,o*2); if(g.attributes.color){ COL.set(g.attributes.color.array,o*3); hasCol=true; }")
    s = s.replace("geo.setAttribute('uv',new THREE.BufferAttribute(UV,2));\n    const mesh=new THREE.Mesh(geo,m);",
                  "geo.setAttribute('uv',new THREE.BufferAttribute(UV,2)); if(hasCol){ geo.setAttribute('color',new THREE.BufferAttribute(COL,3)); m.vertexColors=true; }\n    const mesh=new THREE.Mesh(geo,m);")
    assert 'hasCol){ geo.setAttribute' in s, 'bake'
    # 5) gable: courses on both slopes
    old_g = "    b.box(len,th,Ls,mat,cx+c.x,c.y,c.z,s*a); }\n  return {a, Ls,"
    assert old_g in s, 'gable'
    s = s.replace(old_g, "    b.box(len,th,Ls,mat,cx+c.x,c.y,c.z,s*a);\n    { const e=top.clone().addScaledVector(dir,Ls-.03).addScaledVector(nr,th), t2=top.clone().addScaledVector(nr,th), hx=len/2;\n      courses(b.g,mat,V(cx-hx,e.y,e.z),V(cx+hx,e.y,e.z),V(cx-hx,t2.y,t2.z),V(cx+hx,t2.y,t2.z)); } }\n  return {a, Ls,")
    # 6) hip roof: courses on four faces + hip caps
    old_h = "  add(bil(E[3],E[2],R0,R1),mat); add(bil(E[1],E[0],R1,R0),mat); add(bil(E[0],E[3],R0,R0),mat,Math.max(1,nu>>1)); add(bil(E[2],E[1],R1,R1),mat,Math.max(1,nu>>1));"
    assert old_h in s, 'hip'
    s = s.replace(old_h, old_h + "\n  { const P=par||b.g; courses(P,mat,E[3],E[2],R0,R1); courses(P,mat,E[1],E[0],R1,R0); courses(P,mat,E[0],E[3],R0,R0); courses(P,mat,E[2],E[1],R1,R1);\n    if(CRS[mat.userData.tex]) for(const [p,q] of [[E[0],R0],[E[3],R0],[E[1],R1],[E[2],R1],[R0,R1]]) if(p.distanceTo(q)>.05) b.beam(p.clone().add(V(0,.03,0)),q.clone().add(V(0,.03,0)),.045,mat,5,.045,P); }")
    open(src, 'w').write(s)

EX={'yurt': "\n  { const orn=m('ornament',0xd8b060,'cloth.jpg',.3); for(let i=0;i<36;i++){ const a=i/36*PI*2; if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.25) continue; const g=b.grp(Math.sin(a)*(R+.08),HW-.02,Math.cos(a)*(R+.08),a);\n      b.box(.07,.07,.012,orn,0,0,0,0,0,PI/4,g); for(const s of [-1,1]) b.box(.028,.028,.012,orn,s*.075,0,0,0,0,PI/4,g); } }\n  for(let i=0;i<12;i++){ const a=(i+.25)/12*PI*2; if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.4) continue; b.box(.05,HW-B0-.12,.012,ft,Math.sin(a)*(R+.035),B0+(HW-B0-.12)/2,Math.cos(a)*(R+.035),0,a,0); }\n  { const bau=m('bau',0x7a2a22,'cloth.jpg',.3); for(let i=0;i<10;i++){ const a0=(i+.5)/10*PI*2; if(Math.abs(Math.atan2(Math.sin(a0),Math.cos(a0)))<.45) continue;\n      for(const d of [-1,1]){ const a1=a0+d*.26; b.beam(V(Math.sin(a0)*(R+.05),.42,Math.cos(a0)*(R+.05)),V(Math.sin(a1)*(R+.05),HW-.14,Math.cos(a1)*(R+.05)),.011,bau,3); } } }\n  { const st=m('stone',0x8a8478,'stone.jpg',1), Rr=rng(5); for(let i=0;i<10;i++){ const a=(i+.5)/10*PI*2; if(Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.5) continue;\n      b.put(new THREE.DodecahedronGeometry(.08+Rr()*.06,0),st,Math.sin(a)*(R+.22),.05,Math.cos(a)*(R+.22),Rr(),Rr(),Rr()); b.cyl(.02,.025,.3,5,wd,Math.sin(a)*(R+.42),.1,Math.cos(a)*(R+.42),.3*Math.cos(a),0,-.3*Math.sin(a)); } }\n"}

def extras(src):
    s=open(src).read()
    for name,code in EX.items():
        i=s.find("def('%s'"%name)
        if i<0: continue
        j=s.index('  return b.g; });',i)
        s=s[:j]+code+s[j:]
    open(src,'w').write(s)

for f in sys.argv[1:]:
    patch(f); extras(f); print('patched', f)
