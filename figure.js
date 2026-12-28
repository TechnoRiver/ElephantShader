// Elephant and rainforest geometry. Metres, Y up, +Z forward.
const Figure=(()=>{
const {pow,sin,cos,sqrt,abs,max,min,PI,hypot,exp,atan2}=Math,D=PI/180,T=2*PI;
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],I=[X,Y,Z];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
 mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],mad=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],
 unit=a=>mul(a,1/(hypot(...a)||1)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 mix=(a,b,t)=>a+(b-a)*t,lerp=(a,b,t)=>mad(a,sub(b,a),t),sat=a=>min(1,max(0,a)),sm=a=>sat(a)*sat(a)*(3-2*sat(a)),
 gauss=x=>exp(-x*x),rot=(m,p)=>[m[0][0]*p[0]+m[1][0]*p[1]+m[2][0]*p[2],m[0][1]*p[0]+m[1][1]*p[1]+m[2][1]*p[2],m[0][2]*p[0]+m[1][2]*p[1]+m[2][2]*p[2]],
 M=(a,b)=>b.map(v=>rot(a,v)),rx=a=>[X,[0,cos(a),sin(a)],[0,-sin(a),cos(a)]],
 ry=a=>[[cos(a),0,-sin(a)],Y,[sin(a),0,cos(a)]],rz=a=>[[cos(a),sin(a),0],[-sin(a),cos(a),0],Z],
 angles=(a,b,c)=>M(ry(a*D),M(rz(c*D),rx(b*D))),
 at=(p,m,x,y,z)=>add(p,rot(m,[x,y,z]));
function align(axis,ref=X){
 const y=unit(axis),z=unit(cross(ref,y)),x=cross(y,z);return [x,y,z];
}
function interp(arr,v){
 let i=1;while(i<arr.length-1&&v>arr[i][0])i++;
 const a=arr[i-1],b=arr[i],t=sat((v-a[0])/(b[0]-a[0]));
 const l=arr[max(i-2,0)],r=arr[min(i+1,arr.length-1)];
 const o=[];
 for(let j=1;j<a.length;j++){
  const m=(b[j]-l[j])/(b[0]-l[0]),n=(r[j]-a[j])/(r[0]-a[0]);
  o.push(mix(a[j],b[j],sm(t))+t*(1-t)*(b[0]-a[0])*((1-t)*m-t*n));
 }
 return o;
}
const vertex=new Float32Array(900000*10),indices=new Uint32Array(5050000);
let draftForest=false,keepDetail=0;
let count=0,index=0,detail=1,reindex=true,prior=-1;
function surface(rows,cols,id,fn,loop=true){
 const start=count;
 // Cheap geometry for the two lower resolution levels. Keep the PRNG
 // sequence identical for surfaces whose callbacks sample the generator.
 if(draftForest){
  if(id===11)rows=rows===3?2:(keepDetail?8:6);
  if(id===16)rows=2;
  if(id===14&&rows>5)rows=keepDetail?5:3;
  if(id===10)cols=Math.max(4,Math.round(cols*(keepDetail?.85:.65)));
 }
 const step=cols+1;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=count++*10,u=i/cols,v=j/rows;
  const a=fn(u,v,u*T-PI);
  vertex[k]=a[0];vertex[k+1]=a[1];vertex[k+2]=a[2];
  vertex[k+6]=a[3]??u;vertex[k+7]=a[4]??v;vertex[k+8]=id;vertex[k+9]=a[5]??1;
  if(i&&j&&reindex){
   const n=count-1;
   indices[index++]=n-step-1;indices[index++]=n-step;indices[index++]=n;
   indices[index++]=n-step-1;indices[index++]=n;indices[index++]=n-1;
  }
 }
 if(!reindex)index+=6*rows*cols;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=(start+j*step+i)*10,l=i?k-10:loop?k+10*(cols-1):k,r=i<cols?k+10:loop?k-10*(cols-1):k;
  const t=j?k-step*10:k,b=j<rows?k+step*10:k;
  const x=vertex[r]-vertex[l],y=vertex[r+1]-vertex[l+1],z=vertex[r+2]-vertex[l+2],
        a=vertex[b]-vertex[t],d=vertex[b+1]-vertex[t+1],c=vertex[b+2]-vertex[t+2];
  let nx=y*c-z*d,ny=z*a-x*c,nz=x*d-y*a;
  const s=1/(sqrt(nx*nx+ny*ny+nz*nz)||1);
  vertex[k+3]=nx*s;vertex[k+4]=ny*s;vertex[k+5]=nz*s;
 }
}
const Q=n=>Math.round(n*detail);
function ball(p,m,w,h,d,id=0,shade=1,n=12){
 surface(max(5,Q(n*.6)),max(7,Q(n)),id,(u,v,a)=>{
  const b=(v-.5)*3.137;
  return [...at(p,m,w*cos(b)*sin(a),h*sin(b),d*cos(b)*cos(a)),u,v,shade];
 });
}
function band(p,m,w,d,h,y,id,shade,bump=.0025){
 surface(6,Q(44),id,(u,v,a)=>{
  const q=sin(PI*v)*bump;
  return [...at(p,m,(w+q)*sin(a),y+h*(v-.5),(d+q)*cos(a)),u,v,shade];
 });
}
// Parallel transport maintains the cross section around a bending centreline.
function hose(points,radii,cols,id,k=1,up=X){
 const N=points.length-1,frames=[];
 for(let i=0;i<=N;i++){
  const m=align(sub(points[min(N,i+1)],points[max(0,i-1)]),up);
  frames.push(m);up=m[0];
 }
 surface(N,cols,id,(u,v,a)=>{
  const j=Math.round(v*N),r=radii[j];
  return [...at(points[j],frames[j],r*sin(a),0,r*cos(a)),u,v,k];
 });
 return frames[N];
}
function tube(n,cols,id,fn,k=1,up=X){
 const p=[],r=[];
 for(let i=0;i<=n;i++){let [x,y,z,w]=fn(i/n);p.push([x,y,z]);r.push(w)}
 return hose(p,r,cols,id,k,up);
}
// A closed Catmull-Clark cage. Each quad contributes four equal quarters
// to its face point. Store the incidence lists once for all subsequent poses.
function refine(n,faces){
 const nf=faces.length/4, edges=[], edgeIndex=new Map(), split=new Uint32Array(faces.length),val=new Uint8Array(n);
 for(let i=0;i<faces.length;i++){
  let a=faces[i],b=faces[(i&~3)+((i+1)&3)],key=min(a,b)*n+max(a,b),e=edgeIndex.get(key);
  if(e===undefined){e=edges.length;edgeIndex.set(key,e);edges.push(a,b,n+(i>>2),-1)}
  else {if(edges[e+3]!==-1)throw Error("Non-manifold edge");edges[e+3]=n+(i>>2)}
  val[a]++;split[i]=n+nf+e/4;
 }
 if(edges.includes(-1))throw Error("Open edge in the subdivision cage");
 let next=new Uint32Array(faces.length*4);
 for(let i=0;i<faces.length;i++){
  next[i*4]=faces[i];next[i*4+1]=split[i];next[i*4+2]=n+(i>>2);next[i*4+3]=split[(i&~3)+((i+3)&3)];
 }
 const size=n+nf+edges.length/4,buf=new Float32Array(size*6),E=new Uint32Array(edges);
 function step(src){
  buf.fill(0,0,n*6);
  for(let i=0;i<faces.length;i+=4){
   const a=faces[i]*6,b=faces[i+1]*6,c=faces[i+2]*6,d=faces[i+3]*6,m=(n+i/4)*6;
   for(let k=0;k<6;k++){
    const f=(src[a+k]+src[b+k]+src[c+k]+src[d+k])*.25;
    buf[m+k]=f;buf[a+k]+=f;buf[b+k]+=f;buf[c+k]+=f;buf[d+k]+=f;
   }
  }
  for(let i=0;i<E.length;i+=4){
   const a=E[i]*6,b=E[i+1]*6,c=E[i+2]*6,d=E[i+3]*6,m=(n+nf+i/4)*6;
   for(let k=0;k<6;k++){
    buf[m+k]=(src[a+k]+src[b+k]+buf[c+k]+buf[d+k])*.25;
    buf[a+k]+=src[b+k];buf[b+k]+=src[a+k];
   }
  }
  for(let i=0;i<n;i++){
   const r=1/(val[i]||1),a=i*6;
   for(let k=a;k<a+6;k++)buf[k]=buf[k]*r*r+src[k]*(1-2*r);
  }
  return buf;
 }
 return {size,next,step};
}
const subdivisionCache=new Map();
function sculpt(lod){
 let points=[],quads=[],topology=subdivisionCache.get(lod);
 function point(p,u,v,occ){points.push(...p,u,v,occ);return points.length/6-1}
 function quad(a,b,c,d){if(!topology)quads.push(a,b,c,d)}
 function stitch(prev,row){
  if(!topology)for(let j=0;j<row.length;j++){
   const k=(j+1)%row.length;quad(prev[j],prev[k],row[k],row[j]);
  }
 }
 function cap(row,p,u,v,occ,reverse=false){
  const ctr=point(p,u,v,occ),r=reverse?row.slice().reverse():row;
  for(let i=0;i<r.length;i+=2)quad(r[i],r[i+1],r[(i+2)%r.length],ctr);
 }
 function emit(){
  if(!topology){
   let faces=new Uint32Array(quads),size=points.length/6,levels=[];
   for(let i=0;i<lod;i++){
    const op=refine(size,faces);
    levels.push(op.step);faces=op.next;size=op.size;
   }
   topology={levels,faces,size};subdivisionCache.set(lod,topology);
  }
  let raw=points;
  for(const fn of topology.levels)raw=fn(raw);
  const start=count,faces=topology.faces;
  for(let i=0;i<topology.size;i++){
   let n=i*6,b=count++*10;
   // Model the transverse compression folds after subdivision so that they
   // conform to the flexed trunk. Its last channel encodes arc length.
   vertex[b]=raw[n];vertex[b+1]=raw[n+1];vertex[b+2]=raw[n+2];
   vertex[b+3]=vertex[b+4]=vertex[b+5]=0;
   vertex[b+6]=raw[n+3];vertex[b+7]=raw[n+4];vertex[b+8]=0;vertex[b+9]=raw[n+5];
  }
  for(let i=0;i<faces.length;i+=4){
   const v0=faces[i]+start,v1=faces[i+1]+start,v2=faces[i+2]+start,v3=faces[i+3]+start;
   if(reindex){
    indices[index++]=v0;indices[index++]=v1;indices[index++]=v2;
    indices[index++]=v0;indices[index++]=v2;indices[index++]=v3;
   }else index+=6;
   const a=v0*10,b=v1*10,c=v2*10,d=v3*10;
   let x=vertex[c]-vertex[a],y=vertex[c+1]-vertex[a+1],z=vertex[c+2]-vertex[a+2],
    u=vertex[d]-vertex[b],v=vertex[d+1]-vertex[b+1],w=vertex[d+2]-vertex[b+2];
   let nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
   for(let j=0;j<4;j++){
    const k=(faces[i+j]+start)*10;
    vertex[k+3]+=nx;vertex[k+4]+=ny;vertex[k+5]+=nz;
   }
  }
  for(let i=start*10;i<count*10;i+=10){
   const x=vertex[i+3],y=vertex[i+4],z=vertex[i+5],r=1/(sqrt(x*x+y*y+z*z)||1);
   vertex[i+3]=x*r;vertex[i+4]=y*r;vertex[i+5]=z*r;
   if(vertex[i+9]>1.15){
    const a=vertex[i+6]-2.8,d=2.422-vertex[i+7],f=d/2.443;
    const q=7.24*d+2.39*d*d+1.93*a*a+.063*sin(13*d+8*a)+.023*sin(41*a-41*d);
    const delta=sm(f*11)*sm((1-f)*14)*(.01-.004*f)*(-.46+.97*pow(.5+.5*cos(T*q),2.6));
    vertex[i]+=x*r*delta;vertex[i+1]+=y*r*delta;vertex[i+2]+=z*r*delta;
   }
  }
  return {offset:start,indexOffset:index-topology.faces.length*1.5,base:points.length/6,vertices:topology.size,faces:faces.length/4,lod};
 }
 return {point,quad,stitch,cap,emit};
}

// This low-frequency displacement is also evaluated by the GLSL vertex shader.
function ground(x,z){
 const b=sm((abs(x)-.79)*.62),a=sin(1.83*x+.81*z),c=sin(2.26*z-.98*x);
 return .046*sin(.685*z+.53*x)+.023*a+.009*c+.006*sin(4.8*x-3.73*z)
       +b*(.19+.105*sin(1.71*z+1.3*x)+.081*sin(x*3.13-z*2.103)+.065*sin(x*5.9+z*4.1)*c);
}
const defaults={speed:1,ears:1,tusks:1,swing:1,lift:1,skin:1,mist:1,sun:1,breeze:1,exposure:1,relief:1,scatter:1,shaft:1,aperture:1,glow:1,contact:1};
const cycle=2.32, stride=2.31, contact=.672;
let stats,faceFrame;
function animal(t,o){
 const beat=t/cycle+.08,w=beat*T,travel=t*stride/cycle,weight=.062*sin(w-.59),
   rise=(ground(0,travel+1)+ground(0,travel-1))*.5*o.relief,
   bob=-.027*cos(2*w-.53)+rise,roll=.024*sin(w-1.5);
 const feet=[],mesh=sculpt(detail<.7?1:detail<1.18?2:3);
 const {point,quad,stitch,cap}=mesh;
 const ribs=[],legs=[],profile=[
  // Z, half breadth, lower contour, upper contour
  [-2.03,.17,1.57,2.05],[-1.982,.41,1.31,2.32],[-1.862,.639,1.16,2.61],
  [-1.73,.76,1.07,2.82],[-1.52,.856,1.026,2.972],[-1.25,.911,1.01,3.04],
  [-.976,.943,1.023,3.02],[-.71,.967,1.014,2.976],[-.505,1.007,.99,2.936],
  [-.256,1.007,.978,2.903],[.033,1.004,1.003,2.934],[.253,1.019,1.03,3.008],
  [.433,.961,1.071,3.076],[.646,.942,1.128,3.124],[.879,.919,1.164,3.131],
  [1.096,.882,1.219,3.105],[1.304,.815,1.324,3.04],[1.477,.72,1.495,2.973]
 ];
 const hipStart=3,shoulderStart=12,S=24;
 for(const end of [1,-1])for(const s of [-1,1]){
  const fore=end>0,p=(beat+(s>0?.5:0)+(fore?0:.207))%1,sw=sat((p-contact)/(1-contact)),lift=sin(PI*sw)**2,
    z0=fore?.984:-1.106,z=z0+stride*(contact*.5-p+sm(sw)),x=s*((fore?.536:.493)+.049*lift),
    y=o.relief*ground(x,z+travel),up=(fore?.196:.178)*lift,
    pitch=atan2(o.relief*(ground(x,z+travel-.25)-ground(x,z+travel+.25)),.5),
    slope=atan2(o.relief*(ground(x+.22,z+travel)-ground(x-.22,z+travel)),.44),
    tilt=lift*((fore?.46:.263)*sin(sw*T)+.188),
    pivot=M(rz(slope*(1-lift)),M(rx(pitch*(1-lift)),angles(7*s,tilt/D,s*lift*3))),
    foot=[x,y+up,z],hinge=z0+.108*cos(T*(p-.08));
  legs.push({fore,s,p,sw,lift,z0,z,x,y,up,tilt,pivot,foot,hinge});
  feet.push(foot);
 }
 // Two cutouts on each side of the torso extend into the leg rings.
 // The perimeter of each 5 x 5 opening is a 20-vertex loop.
 for(let i=0;i<profile.length;i++){
  const [z,r,b,h]=profile[i],v=(z+2.03)/3.51,row=[];
  for(let j=0;j<S;j++){
   const a=j*T/S,k=min(j,S-j),co=cos(a),si=sin(a),s=j>12?-1:1;
   const hole=(i>3&&i<8||i>12&&i<17)&&(k>6&&k<11);
   if(hole){row.push(-1);continue}
   let y=(h+b)*.5+co*(h-b)*.5;
   const fore=i>=12,leg=legs[(fore?0:2)+(s>0?1:0)],mass=gauss((z-leg.z0)*2.12),
    push=mass*gauss((y-2.1)*1.73),muscle=.055*push+.044*gauss((z-.88)*4)*gauss((y-2.5)*3);
   const x=si*(r+muscle+.011*sin(t*1.44)*gauss(z*1.74)+.028*cos(16*z+4.5*co)*gauss((z-.86)*3.05)*si*si)+weight*(1.32*v-.49);
   const side=abs(si);
   let zz=z+(leg.hinge-leg.z0)*push*side*.76+.023*sin(w)*x;
   // Tuck at the flank, with arching shoulder blades over the ribs.
   y+=bob*(.87+.13*v)+roll*x-.074*push*side*leg.lift+.028*cos(2*w+.7)*gauss((z+1.4)*1.52);
   row.push(point([x,y,zz],z+.39*si,(b+h+co*(h-b))*.5+.26*si,.60+.39*sm(co+.82)-.12*sm((z-1.07)*3)));
  }
  if(i)for(let a=0;a<S;a++){
   if((i>3&&i<=8||i>12&&i<=17)&&(a>=6&&a<11||a>=13&&a<18))continue;
   const b=(a+1)%S;quad(ribs[i-1][a],ribs[i-1][b],row[b],row[a]);
  }
  ribs.push(row);
 }
 cap(ribs[0],[weight*-.45,1.84+bob,-2.055],-2.075,1.84,.85,true);
 for(const l of legs){
  const {x,z,y,up,fore,p,s,lift,foot,pivot,hinge,z0,tilt}=l;
  const i0=fore?shoulderStart:hipStart,a0=s>0?6:13;
  let ring=[];
  for(let k=0;k<5;k++)ring.push(ribs[i0][a0+k]);
  for(let k=0;k<5;k++)ring.push(ribs[i0+k][a0+5]);
  for(let k=0;k<5;k++)ring.push(ribs[i0+5][a0+5-k]);
  for(let k=0;k<5;k++)ring.push(ribs[i0+5-k][a0]);
  const pt=(x,h,z)=>at(foot,pivot,x,h+abs(sin(tilt))*.189,z);
  const R=fore?1:.934;
  // The wrist folds in swing. Hind stifle and hock have opposite poles.
  const wrist=mix(z,hinge,.41)+.158*lift-.009;
  const elbow=mix(z,hinge,.805)-.121-.132*lift;
  const hock=mix(z,hinge,.352)-.112-.047*lift;
  const knee=mix(z,hinge,.694)+.126+.195*lift;
  const path=fore?[[0,z],[.25,z-.019],[.66,wrist],[.86,mix(wrist,elbow,.257)],[1.26,elbow],[1.81,hinge+.042]]:
    [[0,z],[.22,z-.034],[.564,hock],[.844,mix(hock,knee,.452)],[1.211,knee],[1.7,hinge]];
  const section=[
   // y, transverse radius, depth radius, outer shoulder rise
   [1.326,.367,.469,.511],[1.12,.314,.38,.248],[.972,.275,.32,.108],
   [.836,.242,.283,.041],[.706,.237,.271,0],[.62,.248,.267,0],
   [.564,.243,.249,0],[.46,.23,.232,0],[.381,.216,.224,0],[.31,.229,.234,0],
   [.256,.247,.262,0],[.18,.265,.298,0],[.104,.284,.314,0],[.039,.295,.33,0],
   [.012,.29,.324,0],[-.006,.248,.286,0],[-.007,.132,.137,0]
  ];
  for(let i=0;i<section.length;i++){
   let [h,r,d,flare]=section[i],next=[];
   for(let j=0;j<20;j++){
    const a=T*(j/20+.375),sa=sin(a),ca=cos(a),side=sa*s,top=sm((h-.47)/.94);
    const dr=R+(fore?0:.206*top),wr=.009*cos(3*a+h*51)*gauss((h-.35)*8),
     rx=(r*dr+wr)*sa,rz=(d*(fore?1:1+.137*top)+wr)*ca;
    const outer=sm(.5+.5*side),height=h+flare*(outer*1.26-.54)-.09*top*ca*(fore?1:-1);
    const f=sm((height-.074)/1.535),blend=sm((h-.12)/.37);
    let centerZ=interp(path,height)[0];
    const topX=s*(fore?.581:.537)+weight*(fore?.77:-.45);
    const q=[mix(x,topX,f)+rx,height+mix(y+up,bob+roll*s,f),centerZ+rz];
    const pos=lerp(pt(rx,h,rz),q,blend);
    next.push(point(pos,z0+rz+.53*rx+.24*s,height+.056*sa+.022*cos(a*2),.66+.29*sm(h*3.2)-.14*top+.089*side));
   }
   stitch(ring,next);ring=next;
  }
  cap(ring,pt(0,-.005,0),z0,0,.36);
  for(let j=0;j<(fore?4:3);j++){
   const a=(j-(fore?1.5:1))*.47+s*.047;
   // A shallow nail plate follows the arc and taper of the pad.
   surface(9,12,5,(u,v)=>{
    const b0=2*u-1,angle=a+.217*b0*(1-.125*v);
    const h=.017+v*(.107*sqrt(max(.04,1-.936*b0*b0))+.007*cos(4*a));
    const depth=.003+.005*sin(PI*v)*cos(b0*1.55);
    const rx=.293-.208*h+depth,rz=.334-.226*h+depth;
    return [...pt(R*rx*sin(angle),h,rz*cos(angle)),u,v,.76+.116*v];
   },false);
  }
 }
 // Cranial vault, temporal hollows, zygomatic arches and nasal bridge.
 const hm=angles(3.05*sin(w*.51)+1.53*sin(w-1),2.48*cos(w*2-.92)-1.2+1.53*sin(.829*t),-2.1*sin(w-1.01));
 const base=[weight*1.19,2.476+bob+.024*sin(w*2-.7),1.684+.034*sin(w*2)];
 const H=(x,y,z)=>at(base,hm,.985*x,y,z);
 faceFrame={origin:add(base,[0,.145,0]),hx:hm[0],hy:hm[1],hz:hm[2]};
 let previous=ribs.at(-1);
 const head=[
  // longitudinal station, breadth, lower jaw, crown, brow rake
  [-.121,.671,-.899,.515,-.055],[-.022,.678,-.826,.704,-.019],
  [.126,.689,-.773,.722,-.056],[.279,.67,-.698,.741,-.054],
  [.401,.638,-.626,.695,-.039],[.511,.564,-.535,.624,-.031],
  [.625,.501,-.447,.54,-.011],[.718,.437,-.402,.416,.063],
  [.785,.382,-.363,.278,.051]
 ];
 for(let i=0;i<head.length;i++){
  const [z,r,lo,hi,rake]=head[i],row=[];
  for(let j=0;j<S;j++){
   const a=j*T/S,c=cos(a),s=sin(a),side=abs(s);
   const eye=gauss((z-.513)*10)*gauss(c*6),temple=gauss((z-.313)*8)*gauss((c-.46)*4.1);
   const brow=gauss((z-.543)*7.9)*gauss((c-.264)*10);
   const x=s*(r+.101*brow-.081*eye-.039*temple+.041*gauss((c+.46)*5)*gauss((z-.51)*8));
   const y=mix(lo,hi,.5+.5*c)-.041*gauss(x*7)*sm(c*1.9)+.018*sin(z*21)*c+.014*sin(x*9.8)*c;
   const forward=z+rake*c+.09*brow-.046*eye+.103*gauss(x*3.55)*gauss((z-.593)*7)*sm(c*3)
     +.013*cos(29*y+14*x*x+.41*sin(x*23))*gauss((y-.395)*5.4)*sm((z-.21)*5)
     +.012*gauss((abs(x)-.236)*8)*gauss((y-.39)*6)-.031*gauss(8*x)*gauss(6*(y-.503));
   row.push(point(H(x,y,forward),mix(1.49+.39*s,2.8+x,sm((z+.21)*1.45)),2.45+y+.09*s,.76+.21*sm(z*2)+.07*c-.36*eye));
  }
  stitch(previous,row);previous=row;
 }
 // Tubular extrusion continues directly out of the forehead. Parallel
 // transport preserves the dorsal groove and the paired finger-like lobes.
 const reach=o.lift*gauss((t%13.7-7.53)/1.19),N=59;
 let pos=H(0,-.055,.785),ref=hm[0],tip;
 const arc=[];
 for(let i=1;i<=N;i++){
  const v=i/N,phi=.97*gauss((v+.006)*8.17)+.047+.143*sin(w-3.6*v+.71)*o.swing+
    reach*(1.57*sm((v-.047)/.614)+1.42*sm((v-.48)/.38));
  let side=o.swing*(.259*sin(w-4.1*v+1.8)+.106*cos(.79*t))*sm(v*3.4)+reach*(.055+.532*sin(PI*sm((v-.067)/.878)));
  const curl=(1.824+1.207*cos(t*1.425+.212))*sm((v-.66)/.331)*(1-reach*.956),plane=1.064+.609*sin(t*.671);
  let dir=rot(ry(plane),rot(rx(-curl),rot(ry(-plane),[sin(side),-cos(phi)*cos(side),sin(phi)*cos(side)])));
  arc.push({dir:rot(hm,dir),plane,weight:sm((v-.48)/.46)});
 }
 // A predictive ground constraint bends the distal half of the trunk.
 // Transport unit tangents instead of shortening the centreline.
 let liftAngle=0;
 for(let pass=0;pass<6;pass++){
  let test=pos,clear=5;
  for(let j=0;j<N;j++){
   const a=arc[j],r=ry(a.plane);
   a.pose=liftAngle===0?a.dir:rot(r,rot(rx(-liftAngle*a.weight),rot(ry(-a.plane),a.dir)));
   test=mad(test,a.pose,2.506/N);
   if(test[1]<.42)clear=min(clear,test[1]-o.relief*ground(test[0],test[2]+travel));
  }
  if(clear>.204)break;
  liftAngle+=min(.387,(.208-clear)*2.16);
 }
 for(let i=1;i<=N;i++){
  const v=i/N,dir=arc[i-1].pose;
  pos=mad(pos,dir,2.506/N);
  let right=unit(sub(ref,mul(dir,dot(ref,dir)))),dorsal=unit(cross(dir,right));
  const r=interp([[0,.365],[.084,.346],[.167,.294],[.258,.249],[.412,.202],[.717,.151],[.911,.121],[.97,.095],[1,.108]],v)[0];
  const row=[];ref=right;tip=[right,dir,dorsal];
  for(let j=0;j<S;j++){
   let a=j*T/S,c=cos(a),s=sin(a),crease=.014*gauss(s*5)*sm(c*2);
   let d=.004*sin(7*a+23*v)*sm(v*9)
    +.009*sin(116*v+.41*sin(36*v)+.54*sin(a*4+v*11))*(.77+.23*c)*(1-sm(v*2.5));
   row.push(point(at(pos,tip,(r+d)*s,0,((r+d)*(.92-.053*c)-crease)*c),
     2.8+s*(r+.019)+.031*c,2.422-v*2.443+.017*c+.006*sin(5*a+38*v),1.22+.19*v));
  }
  stitch(previous,row);previous=row;
 }
 cap(previous,pos,2.8,-.02,1.27);stats=mesh.emit();
 for(let s of [-1,1]){
  ball(at(pos,tip,s*.044,.004,0),tip,.027,.007,.041,6,.76,14);
  ball(at(pos,tip,0,.009,s*.083),tip,.038,s>0?.042:.033,.019,2,.88,14);
 }
 for(let s of [-1,1]){
  const flap=.137*sin(t*2.27+s*.18+.619*sin(1.36*t))+.398*gauss(2.59*sin(t*1.018-.54+s*.115));
  const border=[[0,.397,.457],[.086,.624,.655],[.196,1.09,.709],[.29,1.355,.627],[.432,1.643,.294],[.497,1.707,.122],[.56,1.596,-.041],[.71,1.29,-.386],[.896,.871,-.731],[1,.578,-.827]];
  function ear(u,v){
   const [r,h]=interp(border,u);
   const k=sin(63*u+3*v)+.476*sin(u*102-3.5*v)+.26*cos(143*u+1.8*v);
   const scallop=.004*k+.003*sin(191*u+s)+.002*sin(423*u)
    -.033*gauss((u-.674-s*.025)*155)-.022*gauss((u-.426+s*.045)*155)-.021*gauss((u-.57+s*.079)*195);
   const len=v*(1+v**4*scallop+.014*s*sin(17*u));
   const x=mix(.419,r,len),y=mix(.441-.865*u,h,len)+.047*v*sin(t*2.1-u*3+s*.3);
   const hinge=-.212+o.ears*(flap-.207+.069*sin(w+3.1*u-v*2.37));
   const z=.096+.161*sin(4.26*u)-.123*u+(.109-.366*u)*v-.036*k*v*v*v*(1.-.72*gauss((u-.313)*6))+.086*sin(12.15*u+2.3*v)*v
    +.186*sin(PI*v)-.124*gauss((u-.198)*10)*v-.082*gauss((u-.298)*10)*sin(PI*v)+.077*gauss((v-.272)*12)
    -.126*gauss((u-.148-.075*v)*12.)*sm(1.5*v)+.048*gauss((u-.263)*13.)*v
    +.009*sin(57*u+1.7*sin(9*u+v*5+s))*sm(v*4)*(1-sm((v-.45)*2.6))
    +.023*sin(81*v+4*sin(u*6)+1.5*cos(u*21+v*8))*gauss((v-.27)*6)
    +.065*gauss((v-.32)*7)-.041*gauss((v-.48)*10)
    +.033*sin(86*u+12*v+1.13*sin(33*u))*sm(3.4*(v-.59))*sm(6*(u-.43))
    +.026*gauss((v-.91)*26)*sin(u*35)+.036*sin((u-.36)*38+5*v)*v*v*sm((u-.425)*7);
   return H(s*(.418+(x-.418)*cos(hinge)),y,z+(x-.418)*sin(hinge));
  }
  surface(Q(69),Q(184),3,(u,v)=>[...ear(u,v),u,v,.42+.58*sm(v*1.47)],false);
  // A cartilage roll that thins out into the scalloped lower margin.
  tube(Q(184),8,2,v=>[...ear(v,1),.003+.016*gauss((v-.156)*5)+.005*gauss((v-.686)*7)],.913,Z);
  // The ivory grows out of the maxilla, flares outward and sweeps upward.
  tube(Q(28),Q(32),2,v=>{
   let r=interp([[0,.163],[.21,.23],[.54,.211],[.77,.182],[.95,.144],[1,.111]],v)[0];
   r+=.003*sin(59*v+1.67*s)+.019*gauss((v-.48)*9)+.011*gauss((v-.892)*46);
   return [...H(s*(.236+.131*v),.094-.726*v,.263+.517*v+.054*sin(PI*v)),r];
  },.91);
  tube(Q(46),Q(28),4,v=>{
   const k=v*o.tusks*(1+s*.019);
   return [...H(s*(.372+.249*k+.099*k*k),-.551-1.32*k+.659*k*k+.121*k*k*k,.701+.73*k+.48*k*k),
     .103*pow(1.001-v,.445)*(1-.16*v)];
  });
  // A single corneal patch is bounded by a moving almond-shaped aperture.
  // Eyelids grow from the same curve, avoiding detached spheres in profile.
  const em=M(hm,ry(s*.816)),ctr=H(s*.503,.014,.515);
  const E=(x,y,z)=>at(ctr,em,x*s,y,z);
  const blink=.994*gauss(15.75*sin(t*.775+1.07))+.234*gauss(12*sin(t*1.177-.06));
  const aperture=1-.991*sat(blink),gaze=.0045*sin(.74*t)+.0021*sin(t*3);
  const lid=(a,u)=>{
   let q=2*u-1,b=pow(max(0,1-q*q),.601),x=q*.069;
   const y=+.014*q-.005+.001*cos(3.8*q)+b*(a>0?.029*aperture-.011*blink:-.025*aperture-.011*blink);
   return [x,y,.028+.021*b-.011*sqEye(y/.047)];
  };
  function sqEye(x){return x*x}
  surface(12,32,7,(u,v)=>{
   const bot=lid(-1,u),top=lid(1,u),[x,y,z]=lerp(bot,top,v);
   return [...E(x,y,z+.012*sin(v*PI)*sin(PI*u)),s*(x-gaze)/.036,y/.036,aperture];
  },false);
  for(let a of [-1,1]){
   // Tarsal ridge, wet inner margin, upper hood and the lower eye bag.
   const widths=a>0?[[0,0,.005],[.044,.008,.014],[.087,.015,.009],[.133,.02,.001],[.17,.031,.01],[.246,.046,.015],
    [.31,.058,-.001],[.375,.066,.004],[.43,.078,-.003],[.55,.105,.008],[.678,.141,.017],[.824,.188,-.018],[1,.237,-.129]]:
    [[0,0,.004],[.08,.009,.01],[.127,.018,.002],[.19,.03,-.006],[.28,.043,.005],[.37,.056,.005],[.432,.067,-.008],[.56,.092,.002],[.749,.14,-.021],[1,.189,-.12]];
   surface(Q(39),Q(58),2,(u,v)=>{
    const [x,y,z]=lid(a,u),[dy,dz]=interp(widths,v);
    const q=u*2-1,f=sqrt(max(0,1-q*q));
    const dx=x+q*v*(a>0?.18:.149);
    const yy=y+a*dy*f-.055*v*q+.007*v*sin(13*u+a)*f;
    const outer=.05-.18*q*q*v+.009*sin(12*u+v*8)*v;
    const depth=mix(z,outer,sm(3.1*v))+dz*f-.098*v*v*q*q-.02*v*q;
    return [...E(dx,yy,depth),dx+.23,yy+.24,.53+.41*sm(1.52*v)+.095*f];
   },false);
   tube(27,6,6,v=>{
    const [x,y,z]=lid(a,v);return [...E(x,y,z+.006),(.001+.0024*sin(v*PI))];
   },.69,Z);
  }
  for(let j=0;j<15;j++){
   const u=.135+j*.05,[x,y,z]=lid(1,u);
   tube(4,4,6,v=>[...E(x+v*(.002+.013*(u-.5)),y+.003+.014*v*v+.004*v*sin(j*3.6),z+.009+.018*v),.00152*(1.07-v)],.68,Z);
  }

 }
 const tail=v=>[weight*-.49+v*(.17*sin(w*.72-v*2)+.49*sin(1.48*t-v*1.9)),2.446+bob-v*1.783+v*v*.134,-1.88-.246*sm(v*3.74)-.118*sin(v*3.3+t*2.12)*v];
 tube(29,10,1,v=>[...tail(v),.078-.052*sm(v*2)+.004*sm(v)],.84);
 for(let j=-7;j<=7;j++)tube(10,5,6,v=>[...add(tail(1+v*.188),[.009*j*sin(v*2.5),.007*abs(j)*v,.014*sin(j+v*4)]),.013*(1-v*.964)],.81);
 // Scale the long bones and torso relative to the ground while keeping
 // the soles planted. Corrections at the trunk tip keep the finger shapes.
 for(let k=0;k<count*10;k+=10){
  const y=vertex[k+1];
  vertex[k+1]=y+.145*sm((y-.246)/1.69);
 }
 return feet;
}
// Static scenery. attribute w stores the cluster origin. The entire plant
// goes round the far end of the track together, including its overhangs.
function terrain(level){
 // Nonuniform spacing puts most of the triangles inside the tracking lane.
 const cols=[94,142,224,308][level],rows=[180,286,456,636][level];
 surface(rows,cols,17,(u,v)=>{
  const q=2*u-1;
  return [q*(4.+24*q**4),0,-29+46*v,0,0,0];
 },false);
}
function jungle(){
 let seed=676471;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
 const zpos=()=>rnd()*42-30,dir=a=>[sin(a),0,cos(a)];
 function leaf(p,a,h,r,width,fall,z,type=11,steps=8){
  const d=dir(a),e=dir(a+PI/2),curv=(rnd()-.5)*.28*r;
  const broad=type===11&&steps>4;
  surface(broad?12:steps,broad?(draftForest?4:6):2,type,(u,v)=>{
   const k=2*u-1,F=width*pow(max(0,sin(PI*v)),.737)*(.8+.23*v),q=mad(mad(p,d,v*r*(.71+.29*v)),e,F*k+curv*v*v);
   const rib=.22*abs(k)-.095*k*k+.21*k*sin(a+5*v);
   q[1]+=h*v-fall*v*v+.042*width*sin(v*35+z)+F*(rib+.119*k*k*sin(18*v+a+z));
   if(broad){
    const rip=.066*k*F*sin(v*28+a)*k*k;
    q[0]+=e[0]*rip;q[2]+=e[2]*rip;
   }
   return [...q,u,v,z];
  },false);
 }
 function plume(x,y,z,r,n,h){
  // Keep the longest inward-facing fronds clear of the tracking lane.
  if(abs(x)<3.0)x=3.82*Math.sign(x);
  for(let i=0;i<n;i++){
   const a=i*2.4+z,d=dir(a),e=dir(a+PI/2),len=r*(.69+.4*rnd()),droop=h*(.31+.52*rnd());
   const stem=f=>[x+d[0]*f*len,y+f*h-f*f*droop,z+d[2]*f*len];
   tube(7,4,14,v=>[...stem(v),.022*(1.1-v)],z,Z);
   for(let j=1;j<=12;j++)for(let s of [-1,1]){
    const v=(j+rnd()*.38)/13,sz=len*(1-.67*v)*(.34+.14*rnd());
    if(!draftForest||keepDetail||j%2===0)leaf(stem(v),a+s*(1.19-.71*v),sz*.37,sz,sz*(.114+.11*v),sz*.88,z,11,3);else rnd();
   }
  }
 }
 function tree(x,z,r,h,sign,close){
  const dx=(rnd()-.5)*2.3,dz=(rnd()-.5)*1.8,bend=(rnd()-.5)*r;
  const point=v=>[x+dx*v+bend*sin(v*6.78),v*h-.21,z+dz*v];
  surface(14,close?16:8,10,(u,v,a)=>{
   const b=point(v),w=r*(1+exp(-v*16)*(.79+.49*sin(6*a+v*9))-.41*v)*(.993+.065*cos(5*a-v*3)+.064*sin(9*a+v*2));
   return [b[0]+sin(a)*w,b[1],b[2]+cos(a)*w,u*6*r,v*h,z];
  });
  if(close)for(let i=0;i<6;i++){
   let d=dir(i*1.047+rnd()*.6);
   tube(6,6,10,u=>[...mad([x,r*(1.35*(1-u)**3)-.165,z],d,u*r*3.94),r*(.394-.33*u)],z);
  }
  for(let j=0;j<(close?4:2);j++){
   const d=dir((j===0?-sign*1.58:rnd()*T)+.7*(rnd()-.5)),start=point((3.32+2.98*rnd())/h),len=1.9+2.71*rnd(),b=1.46+rnd()*1.06;
   const B=u=>mad(add(start,[.29*sin(u*5)*u,b*u+.193*sin(u*7)+.33*u*u,0]),d,u*len);
   tube(9,7,10,u=>[...B(u),r*(.59-.55*u)],z);
   if(close){
    for(let k=0;k<3;k++){
     const f=rnd()*.88+.11,end=min(B(f)[1]-.3,1.151+4.2*rnd());
     tube(11,4,14,u=>[...add(B(f),[.158*sin(u*8+f*22)*u,-u*end,.144*sin(u*6)*u]),.004+rnd()*.009],z);
    }
   }
   for(let n=0;n<3;n++){
    const center=B(.5+n*.24),rr=.84+rnd();
    surface(5,9,12,(u,v,a)=>{
     const s=cos((v-.5)*3.13),rad=rr*s*(.85+.27*rnd());
     return [...add(center,[rad*sin(a),(.74*v-.28)*rr+.24*rnd(),rad*cos(a)]),u*rr*6,v*rr*1.3,z];
    });
   }
  }
 }
 for(let side of [-1,1]){
  for(let j=0;j<26;j++){
   const c=j<10,x=side*(c?4.21+2.92*rnd():6.7+10*rnd()),z=c?j*4.2-29+rnd()*2:zpos();
   tree(x,z,.245+.49*rnd(),9.6+3*rnd(),side,c);
  }
  for(let j=0;j<50;j++){
   const x=side*(2.73+4.23*rnd()),z=zpos(),r=.512+1.03*rnd();
   for(let i=0;i<14;i++){
    const len=(.19+rnd()*.89)*r;
    leaf([x,-.06,z],i*2.4+z,r*(1.376+rnd()*.62),len,.07+.153*rnd(),.23+len*1.12,z);
   }
  }
  for(let j=0;j<13;j++){
   let z=j*3.28-30+rnd()*1.52;
   plume(side*(2.77+1.23*rnd()),0,z,1.07+rnd()*.83,6,1.15+1.53*rnd());
  }
  for(let j=0;j<110;j++){
   const z=zpos(),x=side*(1.56+2.54*rnd()),r=.066+.55*rnd()**3;
   surface(4,7,13,(u,v,a)=>{
    let c=cos((v-.5)*3.136)*r*(1+.26*rnd());
    return [x+c*sin(a),r*(v-.622),z+c*.76*cos(a),u*r*6,v*r,z];
   });
  }
 }
 // Tufts of grass, plus dry leaves catching patches of sunlight.
 for(let j=0;j<3100;j++){
  const z=zpos(),x=(rnd()-.5)*8.6,size=.022+(.034+.22*sm((abs(x)-1.)*.7))*rnd();
  for(let k=0;k<6;k++){
   const a=rnd()*T,l=size*(.4+.61*rnd()),w=.008+l*.067,xx=x+rnd()*.32,zz=z+rnd()*.33;
   if(draftForest&&k>=(keepDetail?4:2))continue;
   surface(1,1,15,(u,v)=>[xx+(u-.5)*2*w*(1-.95*v)+l*v*.72*sin(a),v*l-.009,zz+(u-.5)*w*(1-.95*v)+l*v*.81*cos(a),u,v,z],false);
  }
  if(j<970)leaf([x,.009,z],rnd()*T,.052,.04+.126*rnd(),.04,.046,z,16,2);
 }
 // Drooping sprays on the low branches break up the skyline.
 for(let side of [-1,1])for(let j=0;j<18;j++){
  let z=j*2.32-29,x=side*(2.41+1.59*rnd()),y=4.21+1.83*rnd();
  for(let k=0;k<5;k++){
   const a=-side*1.57+(rnd()-.5)*3,d=dir(a),len=1.54*rnd()+.74;
   let tip=v=>[x+v*len*d[0],y+.21*sin(v*4.65)-v*.63,z+v*len*d[2]];
   tube(6,4,14,v=>[...tip(v),.033*(1.05-v)],z,Z);
   for(let i=0;i<12;i++)for(let sign of [-1,1]){
    let t=.09+i*.077,sz=.19+.33*rnd();
    const width=.055+rnd()*.077;
    if(!draftForest||i%(keepDetail?2:3)===0)leaf(tip(t),a+sign*(1.36-.636*t),.126,sz,width,sz*.96,z,11,3);else rnd();
   }
  }
 }
}
let total=0,tri=0;
function build(t,opt={}){
 const o={...defaults,...opt},level=opt.level??2;
 detail=[.54,.76,1,1.22][level];count=index=0;reindex=detail!==prior;prior=detail;
 const feet=animal(t,o),dynamic=count*10,animalIndices=index;
 if(reindex){
  draftForest=level<2;keepDetail=level;
  jungle();draftForest=false;terrain(level);total=count;tri=index;
  if(count>vertex.length/10||index>indices.length)throw Error('Scene buffer overflow');
 }
 const yaw=opt.yaw??.32,pitch=opt.pitch??-.045;
 const rightV=[cos(yaw),0,-sin(yaw)],dir=[sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)],
 focus=mad([0,1.61+(opt.panZ||0),.68],rightV,opt.panX||0),eye=mad(focus,dir,11.9);
 let u={...faceFrame,scatter:o.scatter,shaft:o.shaft,aperture:o.aperture,glow:o.glow,contact:o.contact,focus,eye,rightV,upV:cross(dir,rightV),scale:3.72*(opt.zoom||1),clock:t,travel:t*stride/cycle,
   f0:feet[0],f1:feet[1],f2:feet[2],f3:feet[3],mist:o.mist,sun:o.sun,skin:o.skin,breeze:o.breeze,exposure:o.exposure,reliefScale:o.relief,gridStep:46/[180,286,456,636][level]};
 return {v:vertex.subarray(0,total*10),i:indices.subarray(0,tri),dynamic,animalIndices,reindex,u,stats};
}
return {build,defaults,ground};
})();
