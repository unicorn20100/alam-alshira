// عالم الشراء — real UAE road map (© OpenStreetMap contributors, ODbL): every road, street names, search and driving directions.
// Data in ./map/ is cut from OpenStreetMap: major.json / mid.json for the overview, tiles/ for every street, graph.json for routing.
const Q=1e-5, TILE=.05, KX=Math.cos(24.5*Math.PI/180);
const CLS=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service',
  'motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','pedestrian','footway','path','cycleway','track','steps','road','busway'];
// [fill, casing, width at street zoom (m), min zoom (px per degree) to show]
const STYLE={0:['#f0a64a','#b8742a',14],1:['#f7c46a','#c39342',12],2:['#fde29a','#cfae5c',11],3:['#fff3c4','#cdbb84',9],4:['#ffffff','#c9c0b0',8],
  5:['#ffffff','#cfc6b6',6],6:['#ffffff','#cfc6b6',6],7:['#ffffff','#cfc6b6',5],8:['#fbf8f2','#d8d0c2',3.5],9:['#f0a64a','#b8742a',7],10:['#f7c46a','#c39342',7],
  11:['#fde29a','#cfae5c',6],12:['#fff3c4','#cdbb84',6],13:['#ffffff','#c9c0b0',6],14:['#efe6f4','#cbbfd3',4],15:['#d98f7a',null,1.4],16:['#b58a5a',null,1.3],
  17:['#4a8fd8',null,1.6],18:['#a9875a',null,2],19:['#d98f7a',null,1.4],20:['#ffffff','#cfc6b6',6],21:['#e6d7ff','#b6a3d6',5]};
const ORDER=[18,16,15,19,17,8,14,7,6,5,20,21,13,12,11,10,9,4,3,2,1,0];
const DASH={15:[3,3],16:[4,3],18:[6,4],19:[2,2]};

export class RoadMap {
  constructor(canvas,{onChange}={}){
    this.c=canvas; this.x=canvas.getContext('2d'); this.onChange=onChange;
    this.lon=55.27; this.lat=25.2; this.s=600;           // centre and zoom (pixels per degree of latitude)
    this.tiles=new Map(); this.pending=new Set(); this.overview={}; this.pins=[]; this.route=null; this.marks={};
    this.dpr=Math.min(devicePixelRatio||1,2); this.dirty=true;
    this.resize(); addEventListener('resize',()=>this.resize());
    this.bindInput(); this.loadOverview();
    const loop=()=>{ if(this.dirty){ this.dirty=false; this.draw(); } requestAnimationFrame(loop); }; loop();
  }
  async loadOverview(){
    const [idx,major,mid,low,lmid,cidx]=await Promise.all(['index','major','mid','coast/land-low','coast/land-mid','coast/index'].map(n=>fetch(`map/${n}.json`).then(r=>r.json())));
    this.index=new Set(idx.tiles.map(([a,b])=>a+'_'+b)); this.coastIdx=new Set(cidx.map(([a,b])=>a+'_'+b)); this.coastTiles=new Map();
    this.land={low:low.map(p=>decodePoly(p,0,0)),mid:lmid.map(p=>decodePoly(p,0,0))};
    this.overview.major=major.map(decodeAbs); this.overview.mid=mid.map(decodeAbs); this.dirty=true;
  }
  resize(){ const r=this.c.getBoundingClientRect(); this.w=r.width; this.h=r.height; this.c.width=r.width*this.dpr; this.c.height=r.height*this.dpr; this.dirty=true; }
  // screen <-> geo
  toScreen(lon,lat){ return [(lon-this.lon)*this.s*KX+this.w/2,(this.lat-lat)*this.s+this.h/2]; }
  toGeo(px,py){ return [this.lon+(px-this.w/2)/(this.s*KX),this.lat-(py-this.h/2)/this.s]; }
  flyTo(lon,lat,s){ const a={lon:this.lon,lat:this.lat,s:this.s}, t0=performance.now(), T=900;
    const step=()=>{ const k=Math.min(1,(performance.now()-t0)/T), e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
      this.lon=a.lon+(lon-a.lon)*e; this.lat=a.lat+(lat-a.lat)*e; this.s=Math.exp(Math.log(a.s)+(Math.log(s||a.s)-Math.log(a.s))*e); this.changed(); if(k<1) requestAnimationFrame(step); }; step(); }
  changed(){ this.dirty=true; this.onChange?.(); }
  zoomAt(px,py,f){ const [gx,gy]=this.toGeo(px,py); this.s=Math.min(400000,Math.max(180,this.s*f)); const [nx,ny]=this.toGeo(px,py); this.lon+=gx-nx; this.lat+=gy-ny; this.changed(); }
  bindInput(){
    const c=this.c, pts=new Map(); let last=null, moved=0, pinch=null;
    c.addEventListener('wheel',e=>{ e.preventDefault(); this.zoomAt(e.offsetX,e.offsetY,Math.exp(-e.deltaY*.0018)); },{passive:false});
    c.addEventListener('pointerdown',e=>{ c.setPointerCapture(e.pointerId); pts.set(e.pointerId,[e.offsetX,e.offsetY]); moved=0; last=[e.offsetX,e.offsetY];
      if(pts.size===2){ const [a,b]=[...pts.values()]; pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),s:this.s}; } });
    c.addEventListener('pointermove',e=>{ if(!pts.has(e.pointerId)) return; pts.set(e.pointerId,[e.offsetX,e.offsetY]);
      if(pts.size===2&&pinch){ const [a,b]=[...pts.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]); const cx=(a[0]+b[0])/2, cy=(a[1]+b[1])/2; this.zoomAt(cx,cy,pinch.s*d/pinch.d/this.s); moved=99; return; }
      const dx=e.offsetX-last[0], dy=e.offsetY-last[1]; moved+=Math.abs(dx)+Math.abs(dy); last=[e.offsetX,e.offsetY];
      this.lon-=dx/(this.s*KX); this.lat+=dy/this.s; this.changed(); });
    const up=e=>{ const was=pts.has(e.pointerId); pts.delete(e.pointerId); if(pts.size<2) pinch=null; if(was&&moved<6&&pts.size===0) this.onTap?.(e.offsetX,e.offsetY); };
    c.addEventListener('pointerup',up); c.addEventListener('pointercancel',e=>{ pts.delete(e.pointerId); pinch=null; });
  }
  // ---- street tiles ----
  tile(tx,ty){
    const k=tx+'_'+ty; if(this.tiles.has(k)) return this.tiles.get(k);
    if(!this.index?.has(k)||this.pending.has(k)) return null;
    this.pending.add(k);
    fetch(`map/tiles/${k}.json`).then(r=>r.json()).then(j=>{ const ox=tx*TILE, oy=ty*TILE;
      const ways=j.w.map(w=>{ const n=(w.length-3)/2, xs=new Float64Array(n), ys=new Float64Array(n); let x=w[3], y=w[4];
        xs[0]=ox+x*Q; ys[0]=oy+y*Q; for(let i=1;i<n;i++){ x+=w[3+i*2]; y+=w[4+i*2]; xs[i]=ox+x*Q; ys[i]=oy+y*Q; }
        return {c:w[0],name:w[1]>=0?j.n[w[1]]:'',f:w[2],xs,ys}; });
      this.tiles.set(k,ways); this.pending.delete(k); this.dirty=true;
      if(this.tiles.size>220){ const first=this.tiles.keys().next().value; this.tiles.delete(first); } })
    .catch(()=>this.pending.delete(k));
    return null;
  }
  // ---- sea: overview land shapes everywhere, exact coast tiles when zoomed in ----
  coastTile(tx,ty){
    const k=tx+'_'+ty; if(this.coastTiles.has(k)) return this.coastTiles.get(k);
    if(!this.coastIdx?.has(k)) return undefined;
    this.coastTiles.set(k,null);
    fetch(`map/coast/${k}.json`).then(r=>r.json()).then(j=>{ this.coastTiles.set(k,{bg:j.bg,p:j.p.map(p=>decodePoly(p,tx*TILE,ty*TILE))}); this.dirty=true; })
      .catch(()=>this.coastTiles.delete(k));
    return null;
  }
  drawSea(){
    const x=this.x, B=[51,22.4,56.6,26.5], polyPath=(list)=>{ for(const p of list){ const n=p.xs.length; for(let i=0;i<n;i++){ const px=(p.xs[i]-this.lon)*this.s*KX+this.w/2, py=(this.lat-p.ys[i])*this.s+this.h/2; i?x.lineTo(px,py):x.moveTo(px,py); } x.closePath(); } };
    const land=this.land?.[this.s<3000?'low':'mid']; if(!land) return;
    const [ax,ay]=this.toScreen(B[0],B[3]), [bx,by]=this.toScreen(B[2],B[1]);
    x.beginPath(); x.rect(ax,ay,bx-ax,by-ay); polyPath(land); x.fillStyle=SEA; x.fill('evenodd');
    // open water past the edge of the data: Gulf of Oman to the east, the Gulf to the north
    x.fillStyle=SEA; for(const [l0,b0,r0,t0] of [[56.6,24.55,62,30],[51,26.5,56.6,30]]){ const [p1,q1]=this.toScreen(l0,t0), [p2,q2]=this.toScreen(r0,b0); x.fillRect(p1,q1,p2-p1,q2-q1); }
    if(this.s<9000) return;
    const [l,t]=this.toGeo(0,0), [r,b]=this.toGeo(this.w,this.h);
    for(let tx=Math.floor(l/TILE);tx<=Math.floor(r/TILE);tx++) for(let ty=Math.floor(b/TILE);ty<=Math.floor(t/TILE);ty++){
      const c=this.coastTile(tx,ty); if(!c) continue;
      const [px,py]=this.toScreen(tx*TILE,(ty+1)*TILE), [qx,qy]=this.toScreen((tx+1)*TILE,ty*TILE);
      x.save(); x.beginPath(); x.rect(px,py,qx-px,qy-py); x.clip(); x.fillStyle=c.bg?LAND:SEA; x.fillRect(px-1,py-1,qx-px+2,qy-py+2);
      if(c.p.length){ x.beginPath(); polyPath(c.p); x.fillStyle=LAND; x.fill('evenodd'); }
      x.restore(); }
  }
  visibleWays(){
    const [l,t]=this.toGeo(0,0), [r,b]=this.toGeo(this.w,this.h), out=[];
    if(this.s<9000){ out.push(...(this.overview.major||[])); if(this.s>700) out.push(...(this.overview.mid||[])); return {ways:out,detail:false}; }
    for(let tx=Math.floor(l/TILE);tx<=Math.floor(r/TILE);tx++) for(let ty=Math.floor(b/TILE);ty<=Math.floor(t/TILE);ty++){ const w=this.tile(tx,ty); if(w) out.push(...w); }
    if(!out.length) out.push(...(this.overview.major||[]),...(this.overview.mid||[]));
    return {ways:out,detail:true};
  }
  draw(){
    const x=this.x, d=this.dpr; x.setTransform(d,0,0,d,0,0);
    x.fillStyle=LAND; x.fillRect(0,0,this.w,this.h); this.drawSea();
    const {ways,detail}=this.visibleWays(), mpp=111320/this.s;                // metres per pixel
    const byC=new Map(); for(const w of ways){ if(!detail&&w.c>4&&w.c<9) continue; (byC.get(w.c)||byC.set(w.c,[]).get(w.c)).push(w); }
    const path=(list)=>{ x.beginPath(); for(const w of list){ const n=w.xs.length; for(let i=0;i<n;i++){ const px=(w.xs[i]-this.lon)*this.s*KX+this.w/2, py=(this.lat-w.ys[i])*this.s+this.h/2; i?x.lineTo(px,py):x.moveTo(px,py); } } };
    x.lineCap='round'; x.lineJoin='round';
    const width=c=>Math.max(c<=2||c===9||c===10?1.6:c<=4?1.1:.7,STYLE[c][2]/mpp);
    // casings first, then fills, minor to major
    if(this.s>6000) for(const c of ORDER){ const l=byC.get(c); if(!l||!STYLE[c][1]) continue; path(l); x.strokeStyle=STYLE[c][1]; x.lineWidth=width(c)+2; x.setLineDash([]); x.stroke(); }
    for(const c of ORDER){ const l=byC.get(c); if(!l) continue; path(l); x.strokeStyle=STYLE[c][0]; x.lineWidth=width(c); x.setLineDash(DASH[c]||[]); x.stroke(); }
    x.setLineDash([]);
    if(this.route) this.drawRoute();
    this.overlay?.(x);
    if(detail&&this.s>60000) this.drawLabels(ways);
    for(const [k,m] of Object.entries(this.marks)) if(m) this.drawMark(m,k);
    for(const p of this.pins) this.drawPin(p);
  }
  drawLabels(ways){
    const x=this.x, grid=new Set(), seen=new Set(); x.font='600 12px "Tajawal",system-ui'; x.textAlign='center'; x.textBaseline='middle'; x.direction='rtl';
    for(const w of ways){ if(!w.name||w.c>14||seen.has(w.name+w.xs[0])) continue;
      let best=0, bi=-1; for(let i=1;i<w.xs.length;i++){ const L=Math.hypot((w.xs[i]-w.xs[i-1])*KX,w.ys[i]-w.ys[i-1]); if(L>best){best=L;bi=i;} }
      const L=best*this.s, tw=x.measureText(w.name).width; if(L<tw+20) continue;
      const [ax,ay]=this.toScreen(w.xs[bi-1],w.ys[bi-1]), [bx,by]=this.toScreen(w.xs[bi],w.ys[bi]), cx=(ax+bx)/2, cy=(ay+by)/2;
      if(cx<0||cy<0||cx>this.w||cy>this.h) continue;
      const key=Math.round(cx/110)+','+Math.round(cy/28); if(grid.has(key)) continue; grid.add(key); seen.add(w.name+w.xs[0]);
      let a=Math.atan2(by-ay,bx-ax); if(a>Math.PI/2) a-=Math.PI; if(a<-Math.PI/2) a+=Math.PI;
      x.save(); x.translate(cx,cy); x.rotate(a); x.lineWidth=3; x.strokeStyle='rgba(255,255,255,.9)'; x.strokeText(w.name,0,0); x.fillStyle='#4a3f32'; x.fillText(w.name,0,0); x.restore(); }
  }
  drawRoute(){ const x=this.x, r=this.route; x.beginPath();
    for(let i=0;i<r.xs.length;i++){ const [px,py]=this.toScreen(r.xs[i],r.ys[i]); i?x.lineTo(px,py):x.moveTo(px,py); }
    x.strokeStyle='#1d5fd1'; x.lineWidth=Math.max(5,9/ (111320/this.s)); x.globalAlpha=.25; x.stroke(); x.globalAlpha=1; x.lineWidth=Math.max(3.5,6/(111320/this.s)); x.strokeStyle='#2f7bff'; x.stroke(); }
  drawMark(m,k){ const [px,py]=this.toScreen(m.lon,m.lat), x=this.x; x.beginPath(); x.arc(px,py,8,0,Math.PI*2); x.fillStyle=k==='from'?'#2f7bff':'#e04b3c'; x.fill(); x.lineWidth=3; x.strokeStyle='#fff'; x.stroke(); }
  drawPin(p){ const [px,py]=this.toScreen(p.lon,p.lat), x=this.x; if(px<-30||py<-40||px>this.w+30||py>this.h+10) return;
    x.save(); x.translate(px,py); x.beginPath(); x.moveTo(0,0); x.bezierCurveTo(-11,-14,-11,-30,0,-30); x.bezierCurveTo(11,-30,11,-14,0,0);
    x.fillStyle=p.color||'#c99a52'; x.fill(); x.lineWidth=2; x.strokeStyle='#fff'; x.stroke(); x.beginPath(); x.arc(0,-20,4,0,Math.PI*2); x.fillStyle='#fff'; x.fill();
    if(this.s>15000&&p.label){ x.font='700 12px "Tajawal",system-ui'; x.textAlign='center'; x.direction='rtl'; x.lineWidth=3; x.strokeStyle='#fff'; x.strokeText(p.label,0,-38); x.fillStyle='#5a3e1c'; x.fillText(p.label,0,-38); }
    x.restore(); }
  // is a point on land? (exact coast tile when loaded, else the 25 m overview)
  isLand(lon,lat){
    const t=this.coastTiles?.get(Math.floor(lon/TILE)+'_'+Math.floor(lat/TILE));
    const inside=list=>{ let c=false; for(const p of list){ const n=p.xs.length; for(let i=0,j=n-1;i<n;j=i++){ const yi=p.ys[i], yj=p.ys[j];
      if((yi>lat)!==(yj>lat)&&lon<(p.xs[j]-p.xs[i])*(lat-yi)/(yj-yi)+p.xs[i]) c=!c; } } return c; };
    if(t) return t.p.length?inside(t.p):!!t.bg;
    return this.land?inside(this.land.mid):true;
  }
  // corners of a w x d metre rectangle centred at lon,lat, turned by rot degrees
  static rect(lon,lat,w,d,rot=0){ const a=rot*Math.PI/180, c=Math.cos(a), s=Math.sin(a), mx=1/(111320*KX), my=1/111320;
    return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([x,y])=>[lon+(x*c-y*s)*mx,lat+(x*s+y*c)*my]); }
  static overlap(A,B){ // separating-axis test for two convex quads, in metres
    const k=111320, P=q=>q.map(([x,y])=>[(x-A[0][0])*k*KX,(y-A[0][1])*k]), a=P(A), b=P(B);
    for(const poly of [a,b]) for(let i=0;i<4;i++){ const [x1,y1]=poly[i], [x2,y2]=poly[(i+1)%4], nx=y2-y1, ny=x1-x2;
      let amin=1e18,amax=-1e18,bmin=1e18,bmax=-1e18; for(const [x,y] of a){ const v=x*nx+y*ny; amin=Math.min(amin,v); amax=Math.max(amax,v); }
      for(const [x,y] of b){ const v=x*nx+y*ny; bmin=Math.min(bmin,v); bmax=Math.max(bmax,v); } const tol=.05*Math.hypot(nx,ny); if(amax<=bmin+tol||bmax<=amin+tol) return false; }
    return true; }
  fillQuad(q,fill,stroke,label){ const x=this.x; x.beginPath(); q.forEach(([lo,la],i)=>{ const [px,py]=this.toScreen(lo,la); i?x.lineTo(px,py):x.moveTo(px,py); }); x.closePath();
    x.fillStyle=fill; x.fill(); x.lineWidth=2; x.strokeStyle=stroke; x.stroke();
    if(label&&this.s>40000){ let cx=0,cy=0; q.forEach(([lo,la])=>{ const [px,py]=this.toScreen(lo,la); cx+=px/4; cy+=py/4; });
      x.font='700 12px "Tajawal",system-ui'; x.textAlign='center'; x.direction='rtl'; x.lineWidth=3; x.strokeStyle='#fff'; x.strokeText(label,cx,cy); x.fillStyle='#3a2a12'; x.fillText(label,cx,cy); } }
  pinAt(px,py){ return this.pins.find(p=>{ const [x,y]=this.toScreen(p.lon,p.lat); return Math.abs(px-x)<14&&py<y+4&&py>y-34; }); }
}
const SEA='#a8d5e2', LAND='#f4ecdd';
function decodePoly(p,ox,oy){ const n=p.length/2, xs=new Float64Array(n), ys=new Float64Array(n); let x=p[0], y=p[1];
  xs[0]=ox+x*Q; ys[0]=oy+y*Q; for(let i=1;i<n;i++){ x+=p[i*2]; y+=p[i*2+1]; xs[i]=ox+x*Q; ys[i]=oy+y*Q; } return {xs,ys}; }
function decodeAbs(w){ const n=(w.length-1)/2, xs=new Float64Array(n), ys=new Float64Array(n); let x=w[1], y=w[2];
  xs[0]=x*Q; ys[0]=y*Q; for(let i=1;i<n;i++){ x+=w[1+i*2]; y+=w[2+i*2]; xs[i]=x*Q; ys[i]=y*Q; } return {c:w[0],name:'',f:0,xs,ys}; }

/* ---------------- driving directions over the whole UAE road graph ---------------- */
export class Router {
  static async load(){ const g=await fetch('map/graph.json').then(r=>r.json()); return new Router(g); }
  constructor(g){
    const N=g.nodes.length/2, nx=this.nx=new Int32Array(N), ny=this.ny=new Int32Array(N);
    let x=0,y=0; for(let i=0;i<N;i++){ x+=g.nodes[i*2]; y+=g.nodes[i*2+1]; nx[i]=x; ny[i]=y; }
    const E=g.eu.length, eu=new Int32Array(E), ev=new Int32Array(E), go=new Int32Array(E+1); let u=0, gofs=0;
    for(let e=0;e<E;e++){ u+=g.eu[e]; eu[e]=u; ev[e]=u+g.ev[e]; go[e]=gofs; gofs+=g.eg[e]*2; } go[E]=gofs;
    this.eu=eu; this.ev=ev; this.el=g.el; this.ec=g.ec; this.ef=g.ef; this.eg=g.eg; this.g=g.g; this.go=go; this.speed=g.speed;
    // directed arcs in CSR form: weight = seconds
    const deg=new Int32Array(N+1); for(let e=0;e<E;e++){ if(!(g.ef[e]&16)) deg[eu[e]+1]++; if(!(g.ef[e]&1)) deg[ev[e]+1]++; }
    for(let i=0;i<N;i++) deg[i+1]+=deg[i];
    const A=deg[N], to=new Int32Array(A), w=new Float32Array(A), ed=new Int32Array(A), fill=deg.slice(0,N);
    for(let e=0;e<E;e++){ const t=g.el[e]/((g.speed[g.ec[e]]||30)/3.6);
      if(!(g.ef[e]&16)){ const k=fill[eu[e]]++; to[k]=ev[e]; w[k]=t; ed[k]=e; }
      if(!(g.ef[e]&1)){ const k=fill[ev[e]]++; to[k]=eu[e]; w[k]=t; ed[k]=-e-1; } }
    this.N=N; this.off=deg; this.to=to; this.w=w; this.ed=ed;
    // keep only the big connected network for snapping (ignores little private loops)
    const comp=new Int32Array(N).fill(-1), sizes=[]; const und=[];
    const adjU=new Int32Array(N+1); for(let e=0;e<E;e++){ adjU[eu[e]+1]++; adjU[ev[e]+1]++; } for(let i=0;i<N;i++) adjU[i+1]+=adjU[i];
    const au=new Int32Array(adjU[N]), f2=adjU.slice(0,N); for(let e=0;e<E;e++){ au[f2[eu[e]]++]=ev[e]; au[f2[ev[e]]++]=eu[e]; }
    const stack=new Int32Array(N);
    for(let s=0;s<N;s++){ if(comp[s]>=0) continue; const id=sizes.length; let sp=0, cnt=0; stack[sp++]=s; comp[s]=id;
      while(sp){ const v=stack[--sp]; cnt++; for(let k=adjU[v];k<adjU[v+1];k++){ const t=au[k]; if(comp[t]<0){ comp[t]=id; stack[sp++]=t; } } } sizes.push(cnt); }
    this.comp=comp; this.okComp=new Set(sizes.map((n,i)=>n>2000?i:-1).filter(i=>i>=0));
    // grid for nearest-node lookups (cells of 0.01 degree)
    this.grid=new Map(); for(let i=0;i<N;i++){ if(!this.okComp.has(comp[i])) continue; const k=Math.floor(nx[i]/1000)+'_'+Math.floor(ny[i]/1000); (this.grid.get(k)||this.grid.set(k,[]).get(k)).push(i); }
  }
  nearest(lon,lat){ const qx=lon/Q, qy=lat/Q, cx=Math.floor(qx/1000), cy=Math.floor(qy/1000); let best=-1, bd=Infinity;
    for(let r=0;r<6&&best<0;r++) for(let i=cx-r;i<=cx+r;i++) for(let j=cy-r;j<=cy+r;j++){ const l=this.grid.get(i+'_'+j); if(!l) continue;
      for(const n of l){ const d=((this.nx[n]-qx)*KX)**2+(this.ny[n]-qy)**2; if(d<bd){bd=d;best=n;} } }
    return best; }
  route(a,b){
    const N=this.N, dist=new Float64Array(N).fill(Infinity), prev=new Int32Array(N).fill(-1), done=new Uint8Array(N);
    const hx=this.nx[b], hy=this.ny[b], H=n=>Math.hypot((this.nx[n]-hx)*KX,this.ny[n]-hy)*1.1132/(120/3.6);
    const heap=[], push=(n,f)=>{ heap.push([f,n]); let i=heap.length-1; while(i){ const p=(i-1)>>1; if(heap[p][0]<=heap[i][0]) break; [heap[p],heap[i]]=[heap[i],heap[p]]; i=p; } };
    const pop=()=>{ const top=heap[0], last=heap.pop(); if(heap.length){ heap[0]=last; let i=0; for(;;){ const l=i*2+1, r=l+1; let m=i;
      if(l<heap.length&&heap[l][0]<heap[m][0]) m=l; if(r<heap.length&&heap[r][0]<heap[m][0]) m=r; if(m===i) break; [heap[m],heap[i]]=[heap[i],heap[m]]; i=m; } } return top; };
    dist[a]=0; push(a,H(a));
    while(heap.length){ const [,v]=pop(); if(done[v]) continue; done[v]=1; if(v===b) break;
      for(let k=this.off[v];k<this.off[v+1];k++){ const t=this.to[k], nd=dist[v]+this.w[k]; if(nd<dist[t]){ dist[t]=nd; prev[t]=k; push(t,nd+H(t)); } } }
    if(!isFinite(dist[b])) return null;
    const arcs=[]; for(let v=b;v!==a;){ const k=prev[v]; arcs.push(k); const e=this.ed[k]; v=e>=0?this.eu[e]:this.ev[-e-1]; }
    arcs.reverse(); const xs=[], ys=[]; let metres=0;
    for(const k of arcs){ const e=this.ed[k]>=0?this.ed[k]:-this.ed[k]-1, fwd=this.ed[k]>=0; metres+=this.el[e];
      const pts=[[this.nx[this.eu[e]],this.ny[this.eu[e]]]]; let x=pts[0][0], y=pts[0][1];
      for(let i=0;i<this.eg[e];i++){ x+=this.g[this.go[e]+i*2]; y+=this.g[this.go[e]+i*2+1]; pts.push([x,y]); }
      pts.push([this.nx[this.ev[e]],this.ny[this.ev[e]]]); if(!fwd) pts.reverse();
      for(const [px,py] of (xs.length?pts.slice(1):pts)){ xs.push(px*Q); ys.push(py*Q); } }
    return {xs,ys,metres,seconds:dist[b]};
  }
}
