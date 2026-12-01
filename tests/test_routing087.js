const assert=require('node:assert/strict'),R=require('../media/routing087');
const g={sx:206,sy:136,W:176,H:100},T=(id,ax,ay)=>({id,ax,ay}),E=(from,to,kind='all_parents',index=null)=>({from,to,kind,index});
function route(ts,e){return R.plan(ts,[e],g).get(R.key(e));}
function safe(r,ts,e,geo=g){
 assert.ok(!r.fallback,'unexpected fallback');
 for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i];assert.ok(a.x===b.x||a.y===b.y,'nonorthogonal');
  for(const t of ts.filter(t=>t.id!==e.from&&t.id!==e.to))assert.ok(!R.intersects(a,b,R.rect(t,geo,0)),t.id+' obstructed');
 }
}
let ts=[T('A',0,0),T('B',0,3),T('C',0,1)],e=E('A','B'),r=route(ts,e);
safe(r,ts,e);assert.notEqual(r.d,R.path(R.classic(ts[0],ts[1],g)));
const moved=[ts[0],ts[1],T('C',2,1)];assert.equal(route(moved,e).d,R.path(R.classic(ts[0],ts[1],g)));
assert.deepEqual(ts,[T('A',0,0),T('B',0,3),T('C',0,1)]);
// Horizontal blocker and negative positions.
ts=[T('A',-3,-1),T('B',3,-1),T('C',0,-1)];safe(route(ts,e),ts,e);
// More demanding obstacle pattern; actual route must be orthogonal and clear.
ts=[T('A',0,0),T('B',0,5),...Array.from({length:4},(_,i)=>T('C'+i,0,i+1)),T('D',1,2),T('E',-1,3)];safe(route(ts,e),ts,e);
const detailed={sx:300,sy:250,W:268,H:220};safe(R.plan(ts,[e],detailed).get(R.key(e)),ts,e,detailed);
// Multiple semantic edge types must not have identical visual paths.
ts=[T('A',0,0),T('B',0,3)];const edges=['all_parents','any_parent','parent','mutually_exclusive'].map(k=>E('A','B',k));
const rs=R.plan(ts,edges,g);assert.equal(new Set([...rs.values()].map(v=>v.d)).size,4);
for(const edge of edges)safe(rs.get(R.key(edge)),ts,edge);
assert.deepEqual([...R.plan(ts,edges,g)],[...rs],'non-deterministic routing');
const sharedEdges=[E('A','B'),E('C','B')],group=[T('A',-1,0),T('C',1,0),T('B',0,2)];
const shared=R.plan(group,sharedEdges,g);assert.equal(shared.size,2);
assert.ok([...shared.values()].every(r=>!r.fallback));
// Dense grid forces a route through multiple narrow corridors.
const maze=[T('A',0,0),T('B',4,4)];
for(let y=0;y<5;y++)for(let x=0;x<5;x++)if(!(x===0&&y===0)&&!(x===4&&y===4))maze.push(T('M'+x+'_'+y,x,y));
const mazeRoute=route(maze,e);safe(mazeRoute,maze,e);assert.ok(mazeRoute.points.length>=5);
// Impossible / capped routes are labelled rather than silently claiming obstacle avoidance.
ts=[T('A',0,0),T('B',0,3),T('C',0,1)];assert.equal(R.plan(ts,[e],g,{maxWork:0}).get(R.key(e)).fallback,true);
assert.equal(R.distanceToPath({x:0,y:20},[{x:0,y:0},{x:0,y:50}]),0);
// Large synthetic tree: bounded completion and stable identities; no mutation.
ts=Array.from({length:360},(_,i)=>T('T'+i,i%12,Math.floor(i/12)));const many=ts.slice(12).map((t,i)=>E(ts[i].id,t.id,i%3===0?'any_parent':'all_parents'));
const snapshot=JSON.stringify(ts),start=Date.now(),large=R.plan(ts,many,g);
assert.equal(large.size,many.length);assert.equal(JSON.stringify(ts),snapshot);assert.ok(Date.now()-start<15000,'routing exceeded regression budget');
console.log('PASS smart routing: obstacle avoidance, lane identity, drag geometry, bounded fallback and large tree');
