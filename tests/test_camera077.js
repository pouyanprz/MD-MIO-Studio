// Execute the actual pure camera remapping helper from the webview script.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../media/tree.js'),'utf8');
const start=source.indexOf('function remapCardCamera('),end=source.indexOf("\n$('cardMode').onchange",start);
assert.ok(start>=0&&end>start,'Camera helper missing');
const remap=vm.runInNewContext('('+source.slice(start,end).trim()+')');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
for(const initial of [[-300,-100,1000,700],[450,-200,280,150],[1200,1800,430,700]]){
 const baseWidth=initial[2]*3.6;
 const detailed=remap(initial,baseWidth,206,136,300,250);
 close(detailed.baseWidth/detailed.view[2],baseWidth/initial[2]);
 close((detailed.view[0]+detailed.view[2]/2)/300,(initial[0]+initial[2]/2)/206);
 close((detailed.view[1]+detailed.view[3]/2)/250,(initial[1]+initial[3]/2)/136);
 close(detailed.view[2]/detailed.view[3],initial[2]/initial[3]);
 const hover=remap(detailed.view,detailed.baseWidth,300,250,206,136);
 initial.forEach((v,i)=>close(v,hover.view[i]));close(hover.baseWidth,baseWidth);
 const compact=remap(hover.view,hover.baseWidth,206,136,206,136);
 hover.view.forEach((v,i)=>close(v,compact.view[i]));close(compact.baseWidth,hover.baseWidth);
}
const layoutStart=source.indexOf('function layoutModifierRows('),layoutEnd=source.indexOf('\nlet modifierMeasure=',layoutStart);
assert.ok(layoutStart>=0&&layoutEnd>layoutStart);const layout=vm.runInNewContext('('+source.slice(layoutStart,layoutEnd).trim()+')');const long='P · production capacity factor: 0.0123456789';const rows=layout([long],31,s=>s.length,5);assert.equal(rows.hidden,0);assert.equal(rows.rows.join(' '),long);assert.ok(layout([long,long,long,long,long,long],31,s=>s.length,5).hidden>0);
const fitStart=source.indexOf('function fitCamera('),fitEnd=source.indexOf('\nlet fitPending=',fitStart);
assert.ok(fitStart>=0&&fitEnd>fitStart);
const fit=vm.runInNewContext('('+source.slice(fitStart,fitEnd).trim()+')');
const bounds=[-100,-100,2400,1600];
for(const [w,h] of [[0,0],[900,0],[900,1],[0,700],[1,700],[900,32],[Infinity,100]])assert.equal(fit(bounds,w,h),null);
for(const [w,h] of [[600,550],[1200,600],[400,800]]){
 const v=fit(bounds,w,h);assert.ok(v.every(Number.isFinite));close(v[2]/v[3],w/h);assert.ok(v[2]>=bounds[2]&&v[3]>=bounds[3]);close(v[0]+v[2]/2,bounds[0]+bounds[2]/2);close(v[1]+v[3]/2,bounds[1]+bounds[3]/2);
}
console.log('PASS: card-mode camera center, zoom ratio, aspect ratio, round trip and hidden viewport guard');
