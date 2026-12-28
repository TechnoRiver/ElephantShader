// From the source directory run node tests/walk.cjs. No dependencies.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const Figure=new Function(readFileSync(join(__dirname,'../figure.js'),'utf8')+';return Figure')();

function inspect(level){
 const mesh=Figure.build(0,{level});
 const {v,i,stats,dynamic}=mesh;
 assert.ok(v.every(Number.isFinite));
 assert.ok(i.every(j=>j<v.length/10));
 for(let j=0;j<i.length;j+=3){
  const a=i[j]*10,b=i[j+1]*10,c=i[j+2]*10;
  assert.equal(v[a+8],v[b+8]);
  assert.equal(v[a+8],v[c+8]);
  if(v[a+8]>=10){
   assert.equal(v[a+9],v[b+9]);
   assert.equal(v[a+9],v[c+9]);
  }
 }
 // The nail plates precede the closed subdivided core. Every triangulated
 // edge must be used exactly twice, once in each direction.
 const edges=new Map(),nv=stats.vertices;
 for(let j=stats.indexOffset;j<stats.indexOffset+stats.faces*6;j+=3)for(let k=0;k<3;k++){
  const a=i[j+k]-stats.offset,b=i[j+(k+1)%3]-stats.offset;
  assert.ok(a>=0&&b>=0&&a<nv&&b<nv&&a!==b);
  const key=Math.min(a,b)*nv+Math.max(a,b);
  edges.set(key,(edges.get(key)||0)+(a<b?1:4));
 }
 for(let val of edges.values())assert.equal(val,5);
 assert.equal(nv-edges.size+stats.faces*2,2);
 assert.equal(stats.faces,3364*4**stats.lod);
 assert.ok(dynamic>nv*10);
 console.log('Quality',level,'CC passes',stats.lod,'closed quads',stats.faces,'total triangles',i.length/3);
}
for(let level=0;level<4;level++)inspect(level);

const feet=['f0','f1','f2','f3'];
const terrain=(x,z)=>Figure.ground(x,z)*1.5;
let prev=null,slip=0,clearance=Infinity,penetration=0,gap=0,stance=0;
for(let i=0;i<=480;i++){
 const {v,u,stats,dynamic}=Figure.build(i/10,{level:0,relief:1.5});
 assert.ok(v.subarray(0,dynamic).every(Number.isFinite));
 const f=feet.map(k=>u[k]);
 let soles=[Infinity,Infinity,Infinity,Infinity];
 for(let j=stats.offset*10;j<(stats.offset+stats.vertices)*10;j+=10){
  const y=v[j+1];if(y>.61)continue;
  const x=v[j],z=v[j+2],dy=y-terrain(x,z+u.travel);
  if(v[j+9]>1.2)clearance=Math.min(clearance,dy);
  if(y>.21)continue;
  for(let k=0;k<4;k++)if(Math.abs(x-f[k][0])<.19&&Math.abs(z-f[k][2])<.22)soles[k]=Math.min(soles[k],dy);
 }
 for(let k=0;k<4;k++){
  const onGround=(foot,travel)=>Math.abs(foot[1]-terrain(foot[0],travel+foot[2]))<1e-7;
  if(!onGround(f[k],u.travel))continue;
  stance++;
  penetration=Math.min(penetration,soles[k]);gap=Math.max(gap,soles[k]);
  if(prev&&onGround(prev[feet[k]],prev.travel)){
   const p=prev[feet[k]];
   slip=Math.max(slip,Math.hypot(f[k][0]-p[0],f[k][1]-p[1],f[k][2]+u.travel-p[2]-prev.travel));
  }
 }
 prev=u;
}
assert.ok(stance>1000&&clearance>.05&&slip<1e-7&&gap<.018&&penetration>-.023);
console.log({stance,slip,clearance,penetration,gap});
