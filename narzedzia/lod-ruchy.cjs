// Nagrywa ruchy postaci z paczki ASSETY_VR do plików assety-vr/lod/<postać>.ruch (macierze kości klatka po klatce).
//   node narzedzia/lod-ruchy.cjs <folder ASSETY_VR> [postać…]     (serwer strony na localhost:8123, Playwright)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const paczka = process.argv[2], wyb = process.argv.slice(3), repo = path.join(__dirname, '..');
const strona = `<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.min.js","three/addons/":"/vendor/three/addons/"}}</script>
<script type="module">
import * as THREE from 'three'; import { createAssety } from '/__paczka/biblioteka/assety-vr.js';
import { Rig } from '/src/character/rig.js'; import { newPose } from '/src/character/motion.js'; import { loadSkin } from '/src/character/skin.js'; import { RUCHY, celeRuchu, noweCele, pozaZCelow } from '/src/character/walka.js'; import { PALCE } from '/__paczka/biblioteka/procanim/gesty.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z), A=await createAssety('/__paczka/gotowe/');
const swiat=(o)=>o.getWorldQuaternion(new THREE.Quaternion());
function obroc(b, os, kat){ const q=new THREE.Quaternion().setFromAxisAngle(os,kat), w=swiat(b).premultiply(q); b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(w)); b.updateMatrixWorld(true); }
class Nagranie {
  constructor(ob, wys){ this.ob=ob; this.kl=[]; this.klipy={}; this.dod=[]; this.wys=wys; ob.updateMatrixWorld(true); ob.traverse(o=>{ if(o.isSkinnedMesh && !this.sk && !o.userData.pomin && o.name) this.sk=this.sk||null; }); }
  siatka(s){ this.sk=s; this.n=s.skeleton.bones.length; }
  dodatek(nazwa, obj, opt={}){ this.dod.push({nazwa,obj,...opt}); }
  klatka(ukryj=[]){ const {ob,sk}=this; ob.updateMatrixWorld(true); const inv=ob.matrixWorld.clone().invert(), m=new THREE.Matrix4(), out=[]; const put=(m)=>{const e=m.elements; out.push(e[0],e[4],e[8],e[12],e[1],e[5],e[9],e[13],e[2],e[6],e[10],e[14]);};
    sk.skeleton.bones.forEach((b,i)=>{ m.copy(inv).multiply(b.matrixWorld).multiply(sk.skeleton.boneInverses[i]); put(m); });
    for(const d of this.dod){ if(ukryj.includes(d.nazwa)) { m.makeScale(0,0,0); } else { m.copy(inv).multiply(d.obj.matrixWorld); if(d.czysta){ const p=V().setFromMatrixPosition(m), q=new THREE.Quaternion().setFromRotationMatrix(m.clone().extractRotation(m)); m.compose(p,d.prosto?new THREE.Quaternion():q,V(1,1,1)); } } put(m); }
    this.kl.push(out); }
  klip(nazwa, petla, n, f, ukryj){ const od=this.kl.length; for(let i=0;i<n;i++){ f(petla?i/n:(n>1?i/(n-1):0), i); this.klatka(ukryj); } this.klipy[nazwa]={od,n,petla}; }
  wynik(domyslny){ let mx=0; for(const k of this.kl) for(const v of k) mx=Math.max(mx,Math.abs(v)); const skala=mx/32767, st=this.n+this.dod.length; const b=new Int16Array(this.kl.length*st*12); let o=0; for(const k of this.kl) for(const v of k) b[o++]=Math.round(v/skala);
    const u=new Uint8Array(b.buffer); let s=''; for(let i=0;i<u.length;i+=8192) s+=String.fromCharCode(...u.subarray(i,i+8192));
    return { h:{ stawy:st, klatki:this.kl.length, skala, wysokosc:this.wys, domyslny, klipy:this.klipy, dodatki:Object.fromEntries(this.dod.map((d,i)=>[d.nazwa,this.n+i])) }, b:btoa(s) }; }
}
const siatka=(ob)=>{ let s=null,n=0; ob.traverse(o=>{ if(o.isSkinnedMesh&&o.geometry.attributes.position.count>n&&!/manek/i.test(o.name)){ let p=o,ok=true; if(ok){ const c=o.geometry.attributes.position.count; if(c>n){n=c;s=o;} } } }); return s; };
async function human(nazwa){ const p=await A.postac(nazwa,{wMiejscu:true,stolek:nazwa.startsWith('rycerz')}); const r=new Nagranie(p.obiekt,1.7); r.siatka(siatka(p.obiekt)); const D=p.procanim._debug;
  const kosc=(n)=>r.sk.skeleton.bones.find(b=>b.name.replace(/mixamorig:?/,'')===n);
  const licz=(s,f)=>{ for(let i=0;i<s*60;i++){ f&&f(); p.update(1/60);} };
  const cykl=(v)=>(f)=>{ D.set({v,ph:f}); p.update(0); };
  return {p,r,D,kosc,licz,cykl}; }
// ---------- umieranie: prawdziwe pchnięcia i osuwanie się z biblioteki ruchów, broń wypada z ręki i ląduje na ziemi obok ----------
const gl=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
async function zgony(nazwa, r, bron, lista){
  const s0=r.sk, o0=r.ob; let bM=null, bE=null;
  if(bron){ o0.updateMatrixWorld(true); bM=o0.matrixWorld.clone().invert().multiply(bron.matrixWorld); const b=new THREE.Box3().setFromObject(bron.children.length?bron:bron), g=new THREE.Box3(), im=bron.matrixWorld.clone().invert(); bron.traverse(m=>{ if(m.isMesh){ m.geometry.computeBoundingBox(); g.union(m.geometry.boundingBox.clone().applyMatrix4(im.clone().multiply(m.matrixWorld))); } });
    const w=g.getSize(V()), c=g.getCenter(V()), d=w.x>w.y&&w.x>w.z?V(1,0,0):w.y>w.z?V(0,1,0):V(0,0,1), p=V(),q=new THREE.Quaternion(),k=V(); bM.decompose(p,q,k); const q2=new THREE.Quaternion().setFromUnitVectors(d.clone().applyQuaternion(q),V(0.55,0,0.83).normalize()).multiply(q); bE={p,q,k,q2,p2:V(0.62,0.05,0.45).sub(c.multiply(k).applyQuaternion(q2))}; }
  let padl=null; const nb=bron?r.dod.findIndex(d=>d.obj===bron):-1;
  for(const [n,typ] of lista){
    const p=await A.postac(nazwa,{wMiejscu:true}), o=p.obiekt; r.ob=o; r.sk=siatka(o); const cia=o.children[o.children.length-1]; const kosc=(x)=>r.sk.skeleton.bones.find(b=>b.name.replace(/mixamorig:?/,'')===x), licz=(t)=>{for(let i=0;i<t*60;i++)p.update(1/60);};
    licz(0.6); let dl=2.6, f=null; const wst=r.kl.length, pkt=V(0,1.35,0);
    if(typ==='tyl') p.pchnij(pkt,V(0.12,0,-1).normalize(),150); else if(typ==='przod') p.pchnij(pkt,V(-0.1,0,1).normalize(),150); else if(typ==='bok'){ p.pchnij(pkt,V(1,0,-0.25).normalize(),150); f=(t)=>{cia.rotation.y=gl(0,0.8,t)*1.9;}; }
    else if(typ==='kolana'){ p.kleknij(); dl=1.6; } else if(typ==='osun'){ p.polozSie(); dl=4.2; }
    const Hs=[], hh=[], bio=[]; for(let i=0;i<=dl*30;i++){ const t=i/30; if(f)f(t);
      o.updateMatrixWorld(true); r.klatka(r.dod.map(d=>d.nazwa)); bio.push(o.worldToLocal(kosc('Hips').getWorldPosition(V()))); Hs.push(Math.max(kosc('Hips').getWorldPosition(V()).y,kosc('Head').getWorldPosition(V()).y)); hh.push(kosc('Hips').getWorldPosition(V()).y.toFixed(2)); p.update(1/60); p.update(1/60); }
    const all=r.kl.splice(wst);
    if(typ==='przod') padl={all:all.map(k=>k.slice()),Hs:Hs.slice(),bio};
    // klęknięcie przechodzi płynnie w drugą połowę upadku w przód (ciało wiotczeje i pada na twarz)
    if(typ==='kolana'){ const a=36; let b=padl.bio.findIndex(q=>q.y<=bio[a].y*0.98); const dx=bio[a].x-padl.bio[b].x, dz=bio[a].z-padl.bio[b].z, M=9; all.length=a+M; Hs.length=a+M; for(let j=0;j+b<padl.all.length;j++){ const k=padl.all[b+j].slice(); for(let q=0;q<k.length;q+=12){ k[q+3]+=dx; k[q+11]+=dz; } if(j<M){ const w=gl(0,M,j+1), z=all[a+j]; for(let q=0;q<k.length;q++) k[q]=z[q]*(1-w)+k[q]*w; } all[a+j]=k; Hs[a+j]=padl.Hs[b+j]; } } let kon=Hs.length-1; { for(let i=5;i<Hs.length-4;i++) if(Hs[i]<0.36&&Math.abs(Hs[i]-Hs[i+4])<0.02){ kon=Math.min(Hs.length-1,i+4); break; } }
    const pocz=typ==='kolana'||typ==='osun'?6:0; const N=typ==='osun'?18:14, od=r.kl.length; for(let i=0;i<N;i++){ const k=all[Math.round(pocz+i/(N-1)*(kon-pocz))].slice(); if(bE){ const t=i/(N-1), u=gl(0.05,0.5,t), m=new THREE.Matrix4().compose(bE.p.clone().lerp(bE.p2,u).setY(bE.p.y+(bE.p2.y-bE.p.y)*Math.min(1,(t/0.45)**2)),bE.q.clone().slerp(bE.q2,u),bE.k), e=m.elements; k.splice((r.n+nb)*12,12,e[0],e[4],e[8],e[12],e[1],e[5],e[9],e[13],e[2],e[6],e[10],e[14]); } r.kl.push(k); }
    r.klipy[n]={od,n:N,petla:false,sek:+(kon/30).toFixed(2)}; (window.opis??=[]).push(n+' '+(kon/30).toFixed(2)+'s glowa '+Hs[kon].toFixed(2)+' bio '+hh.filter((_,i)=>i%9===0).join(',')); p.usun();
  }
  r.sk=s0; r.ob=o0;
}
// ---------- walka: ruchy z src/character/walka.js przeniesione na szkielet postaci, broń ułożona w dłoniach ----------
// karabin: od prawej dłoni do lewej; miecz: w prawej dłoni, kierunek z kanału „b”
async function walka(nazwa, r, kosc0, bron, oburacz, lista){
  const s0=r.sk, o0=r.ob, d0=r.dod; o0.updateMatrixWorld(true); const inv0=o0.matrixWorld.clone().invert(), poz=(b,inv)=>V().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv), obr=(b)=>b.getWorldQuaternion(new THREE.Quaternion());
  const baza=(f,g)=>{ const z=f.clone().normalize(), x=new THREE.Vector3().crossVectors(g,z).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,new THREE.Vector3().crossVectors(z,x),z)); };
  const DL=(k)=>V(0,1,0); // środek dłoni: 9 cm wzdłuż kości
  let M0=null, G=null, gl=null, ll=null, F0=null; const dlon=(k,inv,S)=>k(S+'Hand').getWorldPosition(V()).add(V(0,0.09,0).applyQuaternion(k(S+'Hand').getWorldQuaternion(new THREE.Quaternion()))).applyMatrix4(inv);
  if(bron){ M0=inv0.clone().multiply(bron.matrixWorld); const kp=kosc0('RightHand'), kl=kosc0('LeftHand'); G=dlon(kosc0,inv0,'Right'); if(oburacz) F0=baza(dlon(kosc0,inv0,'Left').sub(G),V(0,1,0)); else { const g=new THREE.Box3(); bron.traverse(m=>{ if(m.isMesh){ m.geometry.computeBoundingBox(); g.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().copy(bron.matrixWorld).invert().multiply(m.matrixWorld))); } }); const w=g.getSize(V()), c=g.getCenter(V()).applyMatrix4(M0); F0=c.sub(G).normalize(); } }
  const rig=new Rig({height:1.75,shadows:false}), skin=await loadSkin(nazwa,rig), ob=skin.holder; r.ob=ob; r.sk=siatka(ob); if(r.sk.skeleton.bones.length!==s0.skeleton.bones.length||r.sk.skeleton.bones.some((b,i)=>b.name!==s0.skeleton.bones[i].name)) throw new Error('inny szkielet');
  const kosc=(n)=>r.sk.skeleton.bones.find(b=>b.name.replace(/mixamorig:?/,'')===n), gn=new THREE.Group(); gn.matrixAutoUpdate=false; ob.add(gn);
  const go=new THREE.Group(); go.matrixAutoUpdate=false; ob.add(go);
  r.dod=d0.map(d=>d.nazwa==='ostrze'?{...d,obj:go}:d.obj===bron?{...d,obj:gn}:{...d,obj:d.kosc?kosc(d.kosc):gn});
  const c=noweCele(), p=newPose(), sk=rig.scale||1;
  for(const [n,id,N,od=0,doT=RUCHY[id].T,ukryj=[],petla=false] of lista){ r.klip(n,petla,N,(u)=>{ celeRuchu(id,od+(doT-od)*u,c); const q=(RUCHY[id].dz||0)*(od+(doT-od)*u)/RUCHY[id].T; c.h[2]-=q; c.fL[2]-=q; c.fR[2]-=q; pozaZCelow(c,p); rig.apply(p); rig.root.updateMatrixWorld(true); skin.update(PALCE.chwyt||PALCE.piesc,PALCE.chwyt||PALCE.piesc); ob.updateMatrixWorld(true); { const inv=ob.matrixWorld.clone().invert(), P=dlon(kosc,inv,'Right'); go.matrix.compose(P,new THREE.Quaternion().setFromUnitVectors(V(0,1,0),V(...c.b).normalize()),V(1,1,1)); go.updateMatrixWorld(true); }
      if(bron){ const inv=ob.matrixWorld.clone().invert(), P=dlon(kosc,inv,'Right'), M=new THREE.Matrix4(); let q; if(oburacz&&id!=='rzut'){ q=baza(id==='przeladuj'?V(...c.b):dlon(kosc,inv,'Left').sub(P),V(0,1,0)).multiply(F0.clone().invert()); M.makeTranslation(P.x,P.y,P.z); } else if(id==='rzut'){ const L=dlon(kosc,inv,'Left'); q=baza(V(0.5,0.5,1),V(0,1,0)).multiply(F0.clone().invert()); const o=V(0,0,1).applyQuaternion(F0).multiplyScalar(0.3); M.makeTranslation(L.x,L.y,L.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-o.x,-o.y,-o.z)); q=null; } else { const kb=oburacz===null?P.clone().sub(kosc('RightForeArm').getWorldPosition(V()).applyMatrix4(inv)):V(...c.b); q=oburacz===null?baza(kb,V(0,1,0)).multiply(baza(F0,V(0,1,0)).invert()):new THREE.Quaternion().setFromUnitVectors(F0,kb.normalize()); M.makeTranslation(P.x,P.y,P.z); }
        if(q) M.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)); M.multiply(new THREE.Matrix4().makeTranslation(-G.x,-G.y,-G.z)).multiply(M0); gn.matrix.copy(M); gn.updateMatrixWorld(true); } },ukryj); r.klipy[n].sek=+(doT-od).toFixed(2); if(RUCHY[id].dz) r.klipy[n].dz=RUCHY[id].dz; if(RUCHY[id].cios) r.klipy[n].cios=RUCHY[id].cios.slice(0,2).map(x=>+((x-od)/(doT-od)).toFixed(3)); (window.opis??=[]).push(n+' biodra '+poz(kosc('Hips'),ob.matrixWorld.clone().invert()).y.toFixed(2)); }
  r.sk=s0; r.ob=o0; r.dod=d0;
}
const ZGONY=[['zgon_tyl','tyl'],['zgon_przod','przod'],['zgon_bok','bok'],['zgon_kolana','kolana'],['zgon_osun','osun']];
// żołnierze z bitwy kosmicznej: pistolet w dłoni albo miecz świetlny (staw „ostrze”: dłoń, oś Y wzdłuż ostrza)
async function kosmiczny(nazwa){ const {p,r,licz,cykl,kosc}=await human(nazwa); const k=await p.wezDoReki('pistolet'); r.dodatek('bron',k); const prosto=(a)=>V(0,1.42+Math.tan(a)*20,20), nisko=V(-0.2,0.3,2.4), B=['bron'];
  licz(1); const os=new THREE.Group(); p.obiekt.updateMatrixWorld(true); const h=kosc('RightHand'); h.add(os); { const hq=h.getWorldQuaternion(new THREE.Quaternion()), sk=h.getWorldScale(V()).x; os.position.set(0,0.09/sk,0); os.quaternion.copy(hq.invert().multiply(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),V(0.1,0.75,0.6).normalize()))); } r.dodatek('ostrze',os,{czysta:1});
  r.klip('stoj',false,1,()=>{}); for(const [n,v] of [['idz',1.35],['biegnij',3.7]]){ p.predkosc(v); licz(1.5); r.klip(n,true,14,cykl(v)); } r.klip('s_biegnij',true,14,cykl(3.7),B);
  p.stoj(); licz(1.5,()=>p.celuj(prosto(0))); r.klip('celuj',false,3,(t)=>{ const a=(t-0.5)*0.6; licz(1,()=>p.celuj(prosto(a))); });
  for(const [n,v] of [['c_idz_0',1.6],['c_biegnij_0',3.4]]){ p.predkosc(v); licz(1.5,()=>p.celuj(prosto(0))); r.klip(n,true,12,(f)=>{ p.celuj(prosto(0)); cykl(v)(f); }); }
  p.stoj(); licz(2,()=>p.celuj(prosto(0))); await zgony(nazwa,r,k,ZGONY);
  await walka(nazwa,r,kosc,k,null,[['lokiec','lokiec',11],['prosty','prosty_l',9],['kop','kop_przod',13],['okrezne','okrezne',15],['traf_glowa','traf_glowa_l',8,0,0.6],['traf_brzuch','traf_brzuch',9,0,0.8],['zatocz','zatocz',14]]);
  await walka(nazwa,r,kosc,k,false,[['garda','garda_m',8,0,1,B,true],['c_gora','ciecie_gora',14,0,1.05,B],['c_bok','ciecie_bok',13,0,1,B],['c_lewe','ciecie_lewe',13,0,1,B],['c_blok','blok_m',10,0,0.8,B],['s_traf','zatocz_m',14,0,1.25,B]]);
  return r.wynik('stoj'); }
const R={
 async zolnierz(){ const {p,r,D,licz,cykl,kosc}=await human('zolnierz'); const k=await p.wezDoReki('karabin'); r.dodatek('bron',k); const nisko=V(-0.35,0.35,2.6), prosto=(a)=>V(0,1.42+Math.tan(a)*20,20);
  p.celuj(nisko); licz(1.5,()=>p.celuj(nisko)); r.klip('stoj',false,1,()=>{});
  for(const [n,v] of [['idz',1.35],['biegnij',3.9]]){ p.predkosc(v); licz(1.5,()=>p.celuj(nisko)); r.klip(n,true,16,cykl(v)); }
  p.stoj(); licz(1.5,()=>p.celuj(prosto(0)));
  r.klip('celuj',false,5,(t)=>{ const a=(t-0.5)*1.0; licz(1.2,()=>p.celuj(prosto(a))); });
  licz(1,()=>p.celuj(prosto(0))); { const zap=[]; const od=r.kl.length; p.kleknij(); const h=[]; for(let i=0;i<150;i++){ p.celuj(prosto(0)); p.update(1/60); r.klatka(); h.push(kosc('Hips').getWorldPosition(V()).y); } const all=r.kl.splice(od), a=h[0], b=h[h.length-1]; for(let j=0;j<5;j++){ const c=a+(b-a)*j/4; let q=0,bd=9; h.forEach((y,i)=>{ if(Math.abs(y-c)<bd-1e-4){bd=Math.abs(y-c);q=i;} }); r.kl.push(all[j===4?all.length-1:q]); } r.klipy.klek={od,n:5,petla:false}; }
  p.wstan(); p.przestan(); licz(3); r.klip('lezy',false,1,()=>{},['bron']); await zgony('zolnierz',r,k,ZGONY);
  p.obiekt.updateMatrixWorld(true); licz(2.5,()=>p.celuj(prosto(0)));
  // bieg i chód z bronią przy oku, nogi skręcone względem celu (strafe): kręgosłup skręca się o tyle, ile trzeba
  const kr=['Spine','Spine1','Spine2'].map(kosc), osY=V(0,1,0); window.kat=[];
  for(const [n,v] of [['c_idz',1.6],['c_biegnij',3.7]]){ p.predkosc(v); licz(1.5,()=>p.celuj(prosto(0))); for(const [s,a] of [['l90',1.4],['l45',0.785],['0',0],['p45',-0.785],['p90',-1.4]]) r.klip(n+'_'+s,true,12,(f)=>{ p.celuj(prosto(0)); cykl(v)(f); p.obiekt.updateMatrixWorld(true); if(a) for(const b of kr) obroc(b,osY,a/3); }); }
  p.stoj(); licz(2.5,()=>p.celuj(prosto(0)));
  await walka('zolnierz',r,kosc,k,true,[['kolba','kolba',13],['pchniecie','pchniecie',14],['kop','kop_b',14],['traf_glowa','traf_glowa_b',8,0,0.6],['traf_brzuch','traf_brzuch_b',9,0,0.8],['zatocz','zatocz_b',14],['przeladuj','przeladuj',20],['rzut','rzut',13]]);
  return r.wynik('stoj'); },
 straznik_kosmiczny:()=>kosmiczny('straznik_kosmiczny'), kosmita:()=>kosmiczny('kosmita'),
 async cywil(){ const {p,r,licz,cykl}=await human('cywil'); licz(1); r.klip('stoj',false,1,()=>{}); for(const [n,v] of [['idz',1.35],['biegnij',4]]){ p.predkosc(v); licz(1.5); r.klip(n,true,16,cykl(v)); } p.stoj(); licz(1); p.gest('radosc'); licz(0.4); r.klip('rece',true,10,()=>licz(0.12)); return r.wynik('stoj'); },
 async rycerz_z_peleryna(){ const {p,r,D,licz,cykl,kosc}=await human('rycerz_z_peleryna'); const m=await p.wezDoReki('miecz_dwureczny'); r.dodatek('miecz',m); r.dodatek('przedramie',kosc('LeftForeArm'),{czysta:1,prosto:1,kosc:'LeftForeArm'}); r.dodatek('dlonP',m.parent,{czysta:1,prosto:1,kosc:'RightHand'});
  p.gest('miecz_gotowy'); licz(1.2); r.klip('stoj',false,1,()=>{});
  for(const [n,v] of [['idz',1.35],['biegnij',3.6]]){ p.predkosc(v); licz(1.5); r.klip(n,true,14,cykl(v)); }
  p.stoj(); licz(1.2); await zgony('rycerz_z_peleryna',r,m,ZGONY); p.gest('ciecie'); licz(0.35); r.klip('atak',false,12,()=>licz(0.1));
  licz(2); p.gest('miecz_gotowy'); licz(1.2);
  const MW=[['garda','garda_m',8,0,1,[],true],['c_gora','ciecie_gora',14],['c_bok','ciecie_bok',13],['c_lewe','ciecie_lewe',13],['c_pchn','pchniecie_m',13],['c_tarcza','uderz_tarcza',10],['c_blok','blok_m',10],['c_kop','kop_m',14],['traf_glowa','traf_glowa_m',8,0,0.6],['traf_brzuch','traf_brzuch_m',9,0,0.8],['zatocz','zatocz_m',14]];
  await walka('rycerz_z_peleryna',r,kosc,m,false,MW); await walka('rycerz_z_peleryna',r,kosc,m,false,[['w_traf','traf_brzuch_m',8,0,0.8,['miecz']],['w_kop','kop_m',12,0,1.05,['miecz']]]);
  p.przestan(); licz(1.2); const b=['miecz']; r.klip('w_stoj',false,1,()=>{},b); for(const [n,v] of [['w_idz',1.35],['w_biegnij',3.6]]){ p.predkosc(v); licz(1.5); r.klip(n,true,14,cykl(v),b); }
  p.stoj(); licz(1.2); p.gest('cios'); licz(0.25); r.klip('w_atak',false,8,()=>licz(0.09),b); licz(2);
  // jeździec: siad z nogami po bokach konia
  p.usiadz(); licz(4); p.gest('trzymaj'); licz(1); const os=V(0,0,1), osY=V(0,1,0); const L=kosc('LeftUpLeg'), P=kosc('RightUpLeg'), L2=kosc('LeftLeg'), P2=kosc('RightLeg'); obroc(L,osY,0.75); obroc(P,osY,-0.75); obroc(L,V(1,0,0),0.55); obroc(P,V(1,0,0),0.55); obroc(L2,V(1,0,0),0.1); obroc(P2,V(1,0,0),0.1);
  const h=kosc('Hips').getWorldPosition(V()); r.dodatek; r.klip('jazda',false,1,()=>{},b); r.biodra=h.toArray(); const w=r.wynik('stoj'); w.h.siodlo=h.toArray(); return w; },
 async rycerz_bez_helmu(){ const {p,r,licz,cykl,kosc}=await human('rycerz_bez_helmu'); const l=await p.wezDoReki('luk',{reka:'lewa'}); r.dodatek('luk',l); licz(1);
  // łuk brzuśćcem do przodu, uchwyt (x=-0.175, y=0.85) w lewej dłoni, pochylony o „kat” (0 = pionowo, w marszu niesiony niżej)
  const chwyt=(kat,dz=0)=>{ p.obiekt.updateMatrixWorld(true); const d=V().setFromMatrixPosition(kosc('LeftHand').matrixWorld), W=new THREE.Matrix4().makeTranslation(d.x+0.03,d.y-0.05,d.z+dz).multiply(new THREE.Matrix4().makeRotationX(kat)).multiply(new THREE.Matrix4().makeRotationY(Math.PI/2)).multiply(new THREE.Matrix4().makeTranslation(0.175,-0.85,0));
    new THREE.Matrix4().copy(l.parent.matrixWorld).invert().multiply(W).decompose(l.position,l.quaternion,l.scale); };
  r.klip('stoj',false,1,()=>chwyt(1.15)); for(const [n,v] of [['idz',1.35],['biegnij',3.8]]){ p.predkosc(v); licz(1.5); { const cy=cykl(v); r.klip(n,true,14,(f)=>{ cy(f); chwyt(1.25); }); } }
  p.stoj(); licz(1); const c=(a)=>V(0,1.42+Math.tan(a)*20,20); r.klip('atak',false,3,(t)=>{ const kat=0.1+t*0.5; licz(1.3,()=>p.procanim.aimAt(c(kat),'celuj_karabin',{hand:'R'})); chwyt(-kat,0.06); }); p.przestan(); licz(1.5); r.klip('lezy',false,1,()=>{},['luk']); chwyt(1.15); await zgony('rycerz_bez_helmu',r,l,ZGONY); await walka('rycerz_bez_helmu',r,kosc,null,false,[['piesci','kombi_p',12],['kop','kop_przod',12],['traf_glowa','traf_glowa_l',8,0,0.6],['traf_brzuch','traf_brzuch',9,0,0.8],['zatocz','zatocz',14]].map(x=>[x[0],x[1]==='kombi_p'?'prosty_p':x[1],x[2],x[3],x[4],['luk']])); return r.wynik('stoj'); },
 async kon_z_siodlem(){ const o=(await A.wczytaj('kon_z_siodlem')).obiekt, r=new Nagranie(o,1.87); r.siatka(siatka(o)); const B={}; r.sk.skeleton.bones.forEach(b=>B[b.name]=b); const rest=r.sk.skeleton.bones.map(b=>[b,b.quaternion.clone(),b.position.clone()]); const X=V(1,0,0), T=Math.PI*2; o.updateMatrixWorld(true);
  const k=(s)=>r.sk.skeleton.bones.find(b=>b.name===s||b.name===s.replace(/\\./g,'')); window.konB=r.sk.skeleton.bones.map(b=>[b.name,b.getWorldPosition(V()).toArray().map(x=>+x.toFixed(2)).join()]);
  const siodlo=new THREE.Group(); o.add(siodlo); r.dodatek('siodlo',siodlo,{czysta:1});
  const poza=(f,A)=>{ for(const [b,q,p] of rest){ b.quaternion.copy(q); b.position.copy(p); } o.updateMatrixWorld(true); const nogi=[['frontUpr.L','frontLeg.L_03','frontHorselink.L','frontToe.L',A.fl,1],['frontUpr.R','frontLeg.R_03','frontHorselink.R','frontToe.R',A.fr,1],['rearLeg.L_01','rearLwr.L','rearHorselink.L','rearFoot.L',A.rl,0],['rearLeg.R_01','rearLwr.R','rearHorselink.R','rearFoot.R',A.rr,0]];
   for(const [a,b,c,d,fz,przod] of nogi){ const u=(f+fz)%1, s=Math.sin(u*T), z=Math.max(0,Math.sin(u*T+Math.PI/2+0.4)); obroc(k(a),X,-A.amp*s-(przod?0:0.05)*A.amp); if(przod){ obroc(k(b),X,A.zg*z); obroc(k(c),X,A.zg*1.1*z);} else { obroc(k(b),X,A.zg*0.55*z); obroc(k(c),X,-A.zg*0.8*z); obroc(k(d),X,A.zg*0.6*z);} }
   const s2=Math.sin((f*A.rz+A.of)*T); obroc(k('neck_01')||k('neck1'),X,A.szyja*s2+A.pochyl); const y=A.skok*Math.sin((f*A.rz+0.1)*T); const root=rest[0][0]; root.position.copy(rest[0][2]); root.updateMatrixWorld(true); const w=root.getWorldPosition(V()); w.y+=y; root.parent.worldToLocal(w); root.position.copy(w); siodlo.position.set(0,y,0); o.updateMatrixWorld(true); };
  r.klip('stoj',false,1,()=>poza(0,{fl:0,fr:0,rl:0,rr:0,amp:0,zg:0,szyja:0,pochyl:0,skok:0,rz:1,of:0}));
  r.klip('idz',true,16,(f)=>poza(f,{fl:0,fr:0.5,rl:0.25,rr:0.75,amp:0.34,zg:0.6,szyja:0.05,pochyl:0.05,skok:0.015,rz:2,of:0}));
  r.klip('biegnij',true,16,(f)=>poza(f,{fl:0.05,fr:0.17,rl:0.5,rr:0.62,amp:0.72,zg:1.15,szyja:0.12,pochyl:0.32,skok:0.09,rz:1,of:0.2}));
  // śmierć konia: 1) w biegu załamują się przednie nogi i koń wali się przez łopatkę na bok; 2) staje dęba i przewraca się na bok
  const zero={fl:0,fr:0,rl:0,rr:0,amp:0,zg:0,szyja:0,pochyl:0,skok:0,rz:1,of:0}, NP=[['frontUpr.L','frontLeg.L_03','frontHorselink.L'],['frontUpr.R','frontLeg.R_03','frontHorselink.R']], NT=[['rearLeg.L_01','rearLwr.L','rearHorselink.L'],['rearLeg.R_01','rearLwr.R','rearHorselink.R']];
  const zgon=(f,deba)=>{ poza(0,zero); const root=rest[0][0], h0=root.getWorldPosition(V()); const zal=gl(0,0.3,f)*(1-gl(0.45,0.85,f)), bok=gl(deba?0.42:0.28,deba?0.88:0.78,f), kop=Math.sin(f*26)*0.22*(1-gl(0.7,1,f))*bok, d=deba?gl(0,0.32,f)*(1-gl(0.4,0.72,f)):0;
    NP.forEach(([a,b,c],i)=>{ const k1=i?1:-1; obroc(k(a),X,deba?-d*1.0+kop*k1:zal*-0.5-bok*0.35+kop*k1); obroc(k(b),X,(deba?d*1.5:zal*1.7)+bok*(0.5+0.35*i)); obroc(k(c),X,(deba?d*0.8:zal*0.6)+bok*0.5); }); NT.forEach(([a,b,c],i)=>{ const k1=i?1:-1; obroc(k(a),X,deba?d*0.35-kop*k1:zal*0.25+bok*0.3-kop*k1); obroc(k(b),X,bok*(0.3+0.3*i)); obroc(k(c),X,-bok*0.3); });
    obroc(k('neck_01')||k('neck1'),X,(deba?-d*0.35:zal*0.75)+bok*0.35); const os=V(1,0,0); obroc(root,os,deba?-d*0.85:zal*0.42); obroc(root,V(0,0,1),bok*1.5); const w=h0.clone(); w.y=h0.y*(1-bok)+0.36*bok-(deba?-d*0.42:zal*0.42)*(1-bok); w.x+=-bok*0.55; w.z+=deba?-d*0.25:zal*0.2; root.parent.worldToLocal(w); root.position.copy(w); o.updateMatrixWorld(true); };
  r.klip('zgon_bieg',false,16,(t)=>zgon(t,false)); r.klip('zgon_deba',false,18,(t)=>zgon(t,true)); r.klipy.zgon_bieg.sek=1.35; r.klipy.zgon_deba.sek=1.9; return r.wynik('stoj'); },
};
window.nagraj=(n)=>R[n](); window.lista=Object.keys(R); window.ok=true;
</script>`;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const lista = wyb.length ? wyb : ['zolnierz', 'cywil', 'rycerz_z_peleryna', 'rycerz_bez_helmu', 'kon_z_siodlem'];
  await Promise.all(lista.map(async (n) => {
    const p = await b.newPage(); p.on('pageerror', (e) => console.log(n, 'ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(n, m.text()); });
    await p.route('**/__ruchy.html', (r) => r.fulfill({ contentType: 'text/html', body: strona }));
    await p.route('**/__paczka/**', (r) => { const f = path.join(paczka, decodeURIComponent(new URL(r.request().url()).pathname.replace('/__paczka/', ''))); r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); });
    await p.goto('http://localhost:8123/__ruchy.html'); await p.waitForFunction('window.ok', null, { timeout: 15000 });
    const w = await p.evaluate((n) => window.nagraj(n), n);
    let h = Buffer.from(JSON.stringify(w.h)); h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(h.length);
    const f = path.join(repo, 'assety-vr/lod', n + '.ruch'); fs.writeFileSync(f, Buffer.concat([l, h, Buffer.from(w.b, 'base64')]));
    console.log(n, await p.evaluate(() => (window.opis || []).join(' | ')));
    console.log(n, w.h.stawy, 'stawów', w.h.klatki, 'klatek', Math.round(fs.statSync(f).size / 1024), 'KB', JSON.stringify(w.h.klipy), w.h.siodlo || '');
    if (n.startsWith('kon')) console.log((await p.evaluate(() => window.konB)).map((x) => x.join(':')).join(' '));
    await p.close();
  }));
  await b.close();
})();
