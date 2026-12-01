/* Deterministic, bounded, read-only orthogonal routing for MD MIO Studio.
 * Coordinates are Designer pixels. No game code or trait positions are modified.
 * Fast candidate paths first; bounded A* only when these cannot avoid obstacles.
 */
(function(root){
'use strict';
const PAD=8, BEND=23, MAX_STATES=6000, MAX_GRID=4800, MAX_WORK=1000000;
const eq=(a,b)=>a.x===b.x&&a.y===b.y;
const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const pt=(x,y)=>({x,y});
const key=e=>JSON.stringify([e.from,e.to,e.kind,e.index??null]);
function simplify(points){
 const out=[];
 for(const p of points){if(out.length&&eq(out.at(-1),p))continue;
  if(out.length>=2){const a=out.at(-2),b=out.at(-1);
   if((a.x===b.x&&b.x===p.x&&(b.y-a.y)*(p.y-b.y)>=0)||(a.y===b.y&&b.y===p.y&&(b.x-a.x)*(p.x-b.x)>=0))out.pop();}
  out.push(p);
 }return out;
}
function path(points){return points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');}
function rect(t,g,pad=PAD){return {id:t.id,l:t.ax*g.sx-g.W/2-pad,r:t.ax*g.sx+g.W/2+pad,u:t.ay*g.sy-g.H/2-pad,d:t.ay*g.sy+g.H/2+pad};}
function inside(p,r){return p.x>r.l&&p.x<r.r&&p.y>r.u&&p.y<r.d;}
function intersects(a,b,r){
 if(eq(a,b))return inside(a,r);
 if(a.x===b.x)return a.x>r.l&&a.x<r.r&&Math.max(a.y,b.y)>r.u&&Math.min(a.y,b.y)<r.d;
 if(a.y===b.y)return a.y>r.u&&a.y<r.d&&Math.max(a.x,b.x)>r.l&&Math.min(a.x,b.x)<r.r;
 return true;
}
function clear(a,b,rects){return !rects.some(r=>intersects(a,b,r));}
function segments(points){return points.slice(1).map((b,i)=>({a:points[i],b,h:b.y===points[i].y}));}
function classic(p,t,g){
 const x=p.ax*g.sx,y=p.ay*g.sy,X=t.ax*g.sx,Y=t.ay*g.sy;
 if(y===Y){const s=Math.sign(X-x);return [pt(x+s*g.W/2,y),pt(X-s*g.W/2,Y)];}
 const s=Math.sign(Y-y),a=y+s*g.H/2,b=Y-s*g.H/2,m=(a+b)/2;
 return simplify([pt(x,a),pt(x,m),pt(X,m),pt(X,b)]);
}
function preferred(p,t,g){
 const x=(t.ax-p.ax)*g.sx/g.W,y=(t.ay-p.ay)*g.sy/g.H;
 return y===0?(x<0?'left':'right'):(y<0?'top':'bottom');
}
const opposite={top:'bottom',bottom:'top',left:'right',right:'left'};
function ports(t,g,edge,sidePreference){
 const offsets={all_parents:0,any_parent:-12,parent:12,mutually_exclusive:24};
 const lane=offsets[edge.kind]||0,x=t.ax*g.sx,y=t.ay*g.sy;
 const make=(side,dx,dy,nx,ny)=>({side,p:pt(x+dx,y+dy),q:pt(x+dx+nx*PAD,y+dy+ny*PAD),penalty:side===sidePreference?0:side===opposite[sidePreference]?20:10});
 return [make('top',lane,-g.H/2,0,-1),make('bottom',lane,g.H/2,0,1),make('left',-g.W/2,lane,-1,0),make('right',g.W/2,lane,1,0)].sort((a,b)=>a.penalty-b.penalty);
}
function shared(a,b){return a.to===b.to&&a.kind===b.kind&&(a.index??null)===(b.index??null)&&a.kind!=='mutually_exclusive';}
function overlap(a,b,c,d){
 const ah=a.y===b.y,bh=c.y===d.y;
 if(ah!==bh)return 0;
 if(ah&&a.y===c.y)return Math.max(0,Math.min(Math.max(a.x,b.x),Math.max(c.x,d.x))-Math.max(Math.min(a.x,b.x),Math.min(c.x,d.x)));
 if(!ah&&a.x===c.x)return Math.max(0,Math.min(Math.max(a.y,b.y),Math.max(c.y,d.y))-Math.max(Math.min(a.y,b.y),Math.min(c.y,d.y)));
 return 0;
}
function crosses(a,b,c,d){
 if((a.y===b.y)===(c.y===d.y))return false;
 if(a.y!==b.y)return crosses(c,d,a,b);
 return c.x>Math.min(a.x,b.x)&&c.x<Math.max(a.x,b.x)&&a.y>Math.min(c.y,d.y)&&a.y<Math.max(c.y,d.y);
}
function congestion(a,b,used,edge){
 let v=0;
 for(const s of used){const n=overlap(a,b,s.a,s.b);
  if(n&&!shared(edge,s.edge))v+=n*3+45;
  else if(crosses(a,b,s.a,s.b))v+=26;
 }return v;
}
function score(points,used,edge,penalty=0){
 let total=penalty+(points.length-2)*BEND;
 for(const s of segments(points))total+=dist(s.a,s.b)+congestion(s.a,s.b,used,edge);
 return total;
}
function validFull(points,rects,p,t){
 if(points.length<2)return false;
 const a=points[0],b=points.at(-1);
 // The endpoint's own expanded obstacle is exempt only for its entry/exit leg.
 for(let i=1;i<points.length;i++){
  const start=points[i-1],end=points[i];
  for(const r of rects){
   if(i===1&&r.id===p.id||i===points.length-1&&r.id===t.id)continue;
   if(intersects(start,end,r))return false;
  }
 }
 // The route may never cross through its own actual source/target card.
 const inset=r=>({...r,l:r.l+PAD,r:r.r-PAD,u:r.u+PAD,d:r.d-PAD});
 const self=rects.filter(r=>r.id===p.id||r.id===t.id).map(inset);
 return segments(points).every(s=>clear(s.a,s.b,self));
}
function nearRects(rects,a,b,g){
 const l=Math.min(a.x,b.x)-g.sx*2,r=Math.max(a.x,b.x)+g.sx*2,u=Math.min(a.y,b.y)-g.sy*2,d=Math.max(a.y,b.y)+g.sy*2;
 return rects.filter(o=>o.r>=l&&o.l<=r&&o.d>=u&&o.u<=d);
}
function candidates(p,t,g,edge,rects,used){
 let best=null,quality=Infinity;
 const a0=classic(p,t,g),pref=preferred(p,t,g);
 function add(raw,penalty){
  const points=simplify(raw);if(!validFull(points,rects,p,t))return;
  const cost=score(points,used,edge,penalty);
  if(cost<quality){best=points;quality=cost;}
 }
 // Keep the familiar common-parent branch geometry when it is safe.
 if(edge.kind==='all_parents')add(a0,0);
 const src=ports(p,g,edge,pref),dst=ports(t,g,edge,opposite[pref]);
 for(const a of src)for(const b of dst){
  if(!clear(a.p,a.q,rects.filter(r=>r.id!==p.id))||!clear(b.p,b.q,rects.filter(r=>r.id!==t.id)))continue;
  const A=a.q,B=b.q,pen=a.penalty+b.penalty;
  const xs=[(A.x+B.x)/2],ys=[(A.y+B.y)/2];
  // Three simple routes; nearby parallel lanes let unlike rules separate.
  for(const offset of [0,-9,9,-18,18]){
   const x=xs[0]+offset,y=ys[0]+offset;
   add([a.p,A,pt(x,A.y),pt(x,B.y),B,b.p],pen);
   add([a.p,A,pt(A.x,y),pt(B.x,y),B,b.p],pen);
   if(!offset){add([a.p,A,pt(B.x,A.y),B,b.p],pen);add([a.p,A,pt(A.x,B.y),B,b.p],pen);}
  }
 }
 return {points:best,cost:quality};
}
// A binary heap with deterministic insertion ordering.
class Heap{
 constructor(){this.a=[];this.seq=0;}
 push(v,f){const a=this.a,o={v,f,n:this.seq++};let i=a.length;a.push(o);while(i){const p=(i-1)>>1;if(this.less(a[p],o))break;a[i]=a[p];i=p;}a[i]=o;}
 less(a,b){return a.f<b.f||a.f===b.f&&a.n<b.n;}
 pop(){const a=this.a,r=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&this.less(a[j+1],a[j]))j++;if(this.less(last,a[j]))break;a[i]=a[j];i=j;}a[i]=last;}return r?.v;}
 get size(){return this.a.length;}
}
function astar(p,t,g,edge,all,used,budget){
 const pc=pt(p.ax*g.sx,p.ay*g.sy),tc=pt(t.ax*g.sx,t.ay*g.sy);
 const rects=nearRects(all,pc,tc,g),pref=preferred(p,t,g);
 const src=ports(p,g,edge,pref).filter(a=>clear(a.p,a.q,rects.filter(r=>r.id!==p.id)));
 const dst=ports(t,g,edge,opposite[pref]).filter(a=>clear(a.p,a.q,rects.filter(r=>r.id!==t.id)));
 if(!src.length||!dst.length)return null;
 const xset=new Set(),yset=new Set(),add=q=>{xset.add(q.x);yset.add(q.y);};
 for(const a of [...src,...dst])add(a.q);
 for(const r of rects){add(pt(r.l,r.u));add(pt(r.r,r.d));}
 const xs=[...xset].sort((a,b)=>a-b),ys=[...yset].sort((a,b)=>a-b),w=xs.length,h=ys.length;
 if(w*h>MAX_GRID)return null;
 const xi=new Map(xs.map((x,i)=>[x,i])),yi=new Map(ys.map((y,i)=>[y,i]));
 const goals=new Map(),startPorts=new Map();
 const idx=q=>yi.get(q.y)*w+xi.get(q.x),direction=a=>a.side==='left'||a.side==='right'?0:1;
 for(const b of dst){const i=idx(b.q);if(!goals.has(i))goals.set(i,[]);goals.get(i).push(b);}
 const heur=q=>Math.min(...dst.map(b=>dist(q,b.q)));
 const heap=new Heap(),cost=new Map(),prev=new Map();let best=null,bestCost=Infinity,visits=0;
 function offer(i,dir,c,from,start){
  const k=i*2+dir;if(c>= (cost.get(k)??Infinity))return;
  cost.set(k,c);prev.set(k,from);if(start)startPorts.set(k,start);
  heap.push({k,c},c+heur(pt(xs[i%w],ys[Math.floor(i/w)])));
 }
 for(const a of src)offer(idx(a.q),direction(a),PAD+a.penalty,null,a);
 while(heap.size&&visits++<MAX_STATES&&budget.left>0){
  budget.left--;const {k,c}=heap.pop();if(c!==cost.get(k))continue;
  const i=Math.floor(k/2),dir=k%2,x=i%w,y=Math.floor(i/w),q=pt(xs[x],ys[y]);
  if(c+heur(q)>=bestCost)continue;
  for(const b of goals.get(i)||[]){const total=c+PAD+b.penalty+(direction(b)!==dir?BEND:0);
   if(total>=bestCost)continue;
   const chain=[];let z=k;
   while(z!==null){const n=Math.floor(z/2);chain.push(pt(xs[n%w],ys[Math.floor(n/w)]));const parent=prev.get(z);
    if(parent===null){const start=startPorts.get(z);if(start){const points=simplify([start.p,...chain.reverse(),b.p]);if(validFull(points,all,p,t)){best=points;bestCost=total;}}break;}z=parent;
   }
  }
  for(const [nx,ny,nd] of [[x-1,y,0],[x+1,y,0],[x,y-1,1],[x,y+1,1]]){
   if(nx<0||nx>=w||ny<0||ny>=h)continue;const r=pt(xs[nx],ys[ny]);
   if(!clear(q,r,rects)||rects.some(o=>inside(r,o)))continue;
   offer(ny*w+nx,nd,c+dist(q,r)+(dir!==nd?BEND:0)+congestion(q,r,used,edge),k);
  }
 }
 return best;
}
function plan(traits,edges,g,options={}){
 const by=new Map(traits.map(t=>[t.id,t])),rects=traits.map(t=>rect(t,g)),used=[],routes=new Map(),budget={left:MAX_WORK};
 const limit=Number.isFinite(options.maxWork)?Math.max(0,options.maxWork):MAX_WORK;budget.left=limit;
 for(const edge of edges){
  const p=by.get(edge.from),t=by.get(edge.to);if(!p||!t)continue;
  const fallback=classic(p,t,g),same=p.id===t.id||p.ax===t.ax&&p.ay===t.ay;
  let points=null,failed=false;
  // Limit cost on extreme trees. Ordinary nonintersecting paths stay cheap.
  const local=nearRects(rects,pt(p.ax*g.sx,p.ay*g.sy),pt(t.ax*g.sx,t.ay*g.sy),g);
  const recent=used.filter(s=>Math.max(s.a.x,s.b.x)>=Math.min(p.ax,t.ax)*g.sx-2*g.sx&&Math.min(s.a.x,s.b.x)<=Math.max(p.ax,t.ax)*g.sx+2*g.sx&&Math.max(s.a.y,s.b.y)>=Math.min(p.ay,t.ay)*g.sy-2*g.sy&&Math.min(s.a.y,s.b.y)<=Math.max(p.ay,t.ay)*g.sy+2*g.sy);
  if(!same){
   const laneClear=edge.kind==='all_parents'&&validFull(fallback,local,p,t)&&segments(fallback).every(s=>congestion(s.a,s.b,recent,edge)===0);
   if(laneClear)points=fallback;
   else if(budget.left>0){
    // Charge for the candidate scan as well as A* visits; deterministic cap.
    budget.left-=Math.max(1,local.length+recent.length)*12;
    points=candidates(p,t,g,edge,local,recent).points;
    if(!points&&budget.left>0)points=astar(p,t,g,edge,rects,recent,budget);
   }
   if(!points&&validFull(fallback,local,p,t))points=fallback;
  }
  if(!points){points=fallback;failed=true;}
  const result={points,d:path(points),fallback:failed};
  routes.set(key(edge),result);for(const s of segments(points))used.push({...s,edge});
 }
 return routes;
}
function distanceToPath(p,points){
 let d=Infinity;
 for(const {a,b} of segments(points)){
  const x=Math.max(Math.min(a.x,b.x),Math.min(Math.max(a.x,b.x),p.x));
  const y=Math.max(Math.min(a.y,b.y),Math.min(Math.max(a.y,b.y),p.y));
  d=Math.min(d,Math.hypot(p.x-x,p.y-y));
 }return d;
}
const api={key,plan,classic,path,rect,intersects,distanceToPath};
if(typeof module==='object'&&module.exports)module.exports=api;else root.MioRouting=api;
})(typeof globalThis!=='undefined'?globalThis:this);
