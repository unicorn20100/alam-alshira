// عالم الشراء — real product shapes for shop shelves: bottles with necks and caps, cans with rims, TVs on stands,
// fridges with doors and handles, sofas with cushions, soft rice bags, folded shirts. Every shape fills a unit box
// (-0.5..0.5) with its front facing +z, and is scaled to the product's real size in centimetres by the caller.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V=pts=>pts.map(([x,y])=>new THREE.Vector2(x,y));
const lathe=(pts,seg=28)=>new THREE.LatheGeometry(V(pts),seg);
const boxAt=(w,h,d,x=0,y=0,z=0)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
const clean=g=>{ g=g.index?g.toNonIndexed():g; for(const k of Object.keys(g.attributes)) if(!['position','normal','uv'].includes(k)) g.deleteAttribute(k);
  if(!g.attributes.uv) g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2)); return g; };
// one geometry with a material group per part
const parts=list=>mergeGeometries(list.map(clean),true);

// soft bag: a box whose faces bulge out, flattened at the top seam
function bag(){ const g=new THREE.BoxGeometry(1,1,1,8,10,4), p=g.attributes.position;
  for(let i=0;i<p.count;i++){ const x=p.getX(i), y=p.getY(i), z=p.getZ(i), k=1-Math.pow(Math.abs(y*2),3)*.35;
    p.setXYZ(i,x*(.9+.1*k),y,z*(.55+.45*k*(1-x*x*1.2))); }
  g.computeVertexNormals(); return g; }

const SHAPES={
  can:()=>({g:parts([lathe([[.5,-.44],[.5,.44]]),mergeGeometries([lathe([[0,-.5],[.46,-.5],[.5,-.47],[.5,-.44]]),lathe([[.5,.44],[.5,.47],[.46,.5],[0,.5]])])]),m:['label','metal']}),
  soda:()=>({g:parts([lathe([[.5,-.4],[.5,.34]]),mergeGeometries([lathe([[0,-.5],[.38,-.5],[.5,-.43],[.5,-.4]]),lathe([[.5,.34],[.44,.44],[.4,.47],[.41,.5],[0,.5]])])]),m:['label','metal']}),
  water:()=>({g:parts([lathe([[.5,-.12],[.5,.14]]),
      lathe([[0,-.5],[.44,-.5],[.5,-.45],[.48,-.3],[.5,-.2],[.5,-.12]]).toNonIndexed().clone().applyMatrix4(new THREE.Matrix4()),
      lathe([[.5,.14],[.5,.24],[.4,.34],[.2,.41],[.16,.43]]),
      lathe([[.16,.43],[.17,.44],[.17,.5],[0,.5]],16)]),m:['label','plastic','plastic','cap']}),
  rice:()=>({g:parts([bag()]),m:['label']}),
  shirt:()=>({g:parts([boxAt(1,.8,1,0,-.1,0),boxAt(.36,.2,.14,0,.4,.38)]),m:['fabric','fabric2']}),
  tv:()=>({g:parts([boxAt(1,.9,.35,0,.05,0),boxAt(.96,.84,.02,0,.05,.18),boxAt(.36,.06,1,0,-.47,0),boxAt(.08,.12,.2,0,-.38,0)]),m:['dark','screen','dark','dark']}),
  fridge:()=>({g:parts([boxAt(1,1,.9,0,0,-.05),boxAt(.98,.006,.04,0,.18,.41),boxAt(.03,.3,.06,.38,.36,.43),boxAt(.03,.3,.06,.38,-.05,.43)]),m:['white','dark','metal','metal']}),
  sofa:()=>({g:parts([boxAt(1,.42,.9,0,-.29,0),boxAt(1,.5,.22,0,.05,-.34),boxAt(.1,.3,.9,-.45,.0,0),boxAt(.1,.3,.9,.45,.0,0),
      boxAt(.39,.14,.66,-.2,.0,.1),boxAt(.39,.14,.66,.2,.0,.1),boxAt(.36,.34,.12,-.2,.22,-.2),boxAt(.36,.34,.12,.2,.22,-.2)]),m:['fabric','fabric','fabric','fabric','cushion','cushion','cushion','cushion']}),
  table:()=>({g:parts([boxAt(1,.06,1,0,.47,0),boxAt(.06,.94,.06,-.45,-.03,-.45),boxAt(.06,.94,.06,.45,-.03,-.45),boxAt(.06,.94,.06,-.45,-.03,.45),boxAt(.06,.94,.06,.45,-.03,.45)]),m:['wood','wood','wood','wood','wood']}),
  chair:()=>({g:parts([boxAt(1,.08,1,0,-.02,0),boxAt(1,.5,.08,0,.25,-.46),boxAt(.08,.48,.08,-.44,-.26,-.44),boxAt(.08,.48,.08,.44,-.26,-.44),boxAt(.08,.48,.08,-.44,-.26,.44),boxAt(.08,.48,.08,.44,-.26,.44)]),m:['fabric','fabric','wood','wood','wood','wood']}),
  vase:()=>({g:parts([lathe([[0,-.5],[.3,-.5],[.46,-.25],[.5,0],[.36,.3],[.24,.42],[.28,.5],[.24,.5]])]),m:['glaze']}),
  lamp:()=>({g:parts([lathe([[0,-.5],[.3,-.5],[.3,-.46],[.04,-.44],[.04,.1]]),lathe([[.22,.1],[.5,.1],[.36,.5],[.12,.5]])]),m:['metal','shade']}),
};
const BY_NAME=[[/طاول|table|desk/i,'table'],[/كرسي|chair/i,'chair'],[/مزهري|vase/i,'vase'],[/مصباح|ابجور|lamp/i,'lamp'],[/قارور|bottle/i,'water'],[/كنب|sofa/i,'sofa']];
const cache=new Map();
// geometry for a product line, facing +z (big items) or +x (shelf items facing the aisle)
export function productGeometry(ln,facing){
  let id=SHAPES[ln.preset]?ln.preset:null;
  if(!id||ln.preset==='custom'){ const hit=BY_NAME.find(([re])=>re.test(ln.name||'')); id=hit?hit[1]:id; }
  const make=id&&SHAPES[id]; if(!make) return null;
  const key=id+facing; if(cache.has(key)) return cache.get(key);
  const s=make(); const g=s.g.clone(); if(facing==='x') g.rotateY(Math.PI/2);
  const out={g,slots:s.m}; cache.set(key,out); return out;
}
// materials for those slots: the product's label/photo on the label and screen, real finishes elsewhere
const FIN={metal:()=>new THREE.MeshStandardMaterial({color:'#cfd3d8',metalness:1,roughness:.28}),
  plastic:()=>new THREE.MeshPhysicalMaterial({color:'#bfe3f5',roughness:.08,transmission:0,transparent:true,opacity:.55,clearcoat:1}),
  dark:()=>new THREE.MeshStandardMaterial({color:'#121418',metalness:.4,roughness:.35}),
  white:()=>new THREE.MeshStandardMaterial({color:'#e9ecef',metalness:.2,roughness:.3})};
const finCache={};
export function productMaterials(slots,ln,label){
  return slots.map(k=>{
    if(k==='label') return label;
    if(k==='screen'){ const m=label.clone(); m.emissive=new THREE.Color('#ffffff'); m.emissiveMap=m.map; m.emissiveIntensity=.55; m.roughness=.15; return m; }
    if(k==='wood') return new THREE.MeshStandardMaterial({color:ln.color||'#a0764f',roughness:.6});
    if(k==='glaze') return new THREE.MeshPhysicalMaterial({color:ln.color||'#e05ea0',roughness:.2,clearcoat:1});
    if(k==='shade') return new THREE.MeshStandardMaterial({color:'#f4ead8',emissive:'#ffd9a0',emissiveIntensity:.6,roughness:.9,side:THREE.DoubleSide});
    if(k==='cap') return new THREE.MeshStandardMaterial({color:ln.color||'#2a7ad8',roughness:.5});
    if(k==='fabric'||k==='fabric2') return new THREE.MeshStandardMaterial({color:ln.color||'#7a5c48',roughness:.95});
    if(k==='cushion') return new THREE.MeshStandardMaterial({color:new THREE.Color(ln.color||'#7a5c48').lerp(new THREE.Color('#ffffff'),.25),roughness:1});
    return finCache[k]||(finCache[k]=FIN[k]());
  });
}
