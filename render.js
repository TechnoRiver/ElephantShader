// WebGL 2. Shadow, camera lighting, participating media and cinematic resolve.
const Studio=(()=>{
const common=`#version 300 es
precision highp float;
precision highp int;
uniform vec3 origin,hx,hy,hz;
uniform float shaft,scatter,aperture,glow,contact;
uniform vec3 eye,focus,rightV,upV,f0,f1,f2,f3;
uniform float reliefScale,gridStep,scale,clock,travel,skin,sun,mist,breeze,exposure;
uniform int level,depth;
// Shared displacement map. The tread stays relatively smooth under the
// pads, with fluted banks, hummocks and broken soil at either side.
float disp(vec2 p){
 float x=p.x,z=p.y;
 float b=smoothstep(.79,2.402903,abs(x)),c=sin(2.26*z-.98*x);
 float path=.046*sin(.685*z+.53*x)+.023*sin(1.83*x+.81*z)+.009*c+.006*sin(4.8*x-3.73*z);
 float margin=.19+.105*sin(1.71*z+1.3*x)+.081*sin(x*3.13-z*2.103)+.065*sin(x*5.9+z*4.1)*c;
 float ridges=.036*sin(8.61*x+3.63*z)*sin(6.7*z+2.78*x)+.023*sin(x*14.-z*9.22)*sin(z*13.);
 float g=sin(x*8.8+z*7.7)+.44*sin(19.*x-5.36*z)+.255*sin(22.*z-23.*x);
 return reliefScale*(path+b*(margin+ridges)+.023*smoothstep(.9,1.55,abs(x))*g);
}
const vec3 L=vec3(.351,.762,-.544);
const vec3 B=vec3(.84028,0.,.54216);
vec3 lamp(vec3 p){
 p.y-=1.42;
 return vec3(dot(p,B)*.235,dot(p,cross(L,B))*.235,-dot(p,L)*.182);
}
`;
const vertex=common+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 norm;
layout(location=2) in vec4 attr;
out vec3 P,N;
out vec4 A;
void main(){
 vec3 p=pos;
 if(attr.z==17.){
   p.z-=mod(travel,gridStep);
   p.y=disp(p.xz+vec2(0.,travel));
 }else if(attr.z>=10.){
   p.z=mod(attr.w-travel+29.,42.)-29.+(p.z-attr.w);
   float track=mod(attr.w-travel+29.,42.);
   p.y-=13.*(1.-smoothstep(0.,5.,track));
   // Open the nearer bank of the forest for the dolly, leaving the trail intact.
   float side=sign(eye.x-focus.x);
   float oblique=abs(rightV.z);
   if(attr.z<14.5&&p.x*side>.72){
    float curve=max(0.,p.z-3.41);
    float widen=smoothstep(.075,.66,oblique)*.996*curve;
    float lane=12.2*smoothstep(.4,1.,oblique);
    p.x+=side*(widen+lane)*smoothstep(.72,2.36,p.x*side);
   }
   if(attr.z==11.||attr.z==12.||attr.z==15.){
    float w=attr.z==12.?.068:(attr.z==11.?.046:.023);
    p.x+=w*sin(clock*1.81+pos.z*1.569+p.x)*breeze*attr.y;
   }
 }
 if(attr.z>=10.&&attr.z<17.){
  // Pins low plants and roots to the same height as the mesh.
  p.y+=disp(p.xz+vec2(0.,travel))*(attr.z==11.?1.-.3*smoothstep(.09,1.37,p.y):1.);
 }
 P=p;N=norm;A=attr;
 vec3 q=p-eye;
 float z=dot(q,normalize(focus-eye));
 gl_Position=depth==1?vec4(lamp(p),1.):vec4(dot(q,rightV)*scale*.5625,dot(q,upV)*scale,1.003*z-.24,z);
}`;
const bgVertex=common+`
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(uv,0.,1.);
}`;
const lighting=`
uniform highp sampler2DShadow shadowMap;
out vec4 colour;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){
 mat2 m=mat2(1.64,1.29,-1.29,1.64);
 float s=.51*noise(p);p=m*p;
 s+=.262*noise(p);p=m*p;
 s+=.14*noise(p);p=m*p;
 return s+.088*noise(p);
}
float shadow(vec3 p,float b){
 vec3 uv=lamp(p)*.5+.5;uv.z-=b;
 if(max(abs(uv.x-.5),abs(uv.y-.5))>.499)return 1.;
 float d=1.25/float(textureSize(shadowMap,0).x);
 if(level<1)return texture(shadowMap,uv);
 float s=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(shadowMap,uv+vec3(float(i)*d,float(j)*d,0.));
 return s/9.;
}
vec2 world(vec3 p){return p.xz+vec2(0,travel);}
float canopy(vec3 p){
 vec2 q=world(p)-p.y*L.xz/L.y;
 float v=fb(q*.78)+.113*noise(q*6.8)+.065*noise(q*22.);
 return smoothstep(.495,.647,v+.08-.045*abs(q.x));
}
// Bounded RGB for an RGBA8 intermediate, decoded to linear energy on read.
vec3 storeRGB(vec3 c){c=max(vec3(0.),c);return .84*c/(1.+.48*c);}
`;
const terrainShader=`float pad(vec3 p,vec3 f){
 float q=length(p.xz-f.xz);
 float sep=max(0.,f.y-disp(world(f)));
 return (.57*exp(-sq(q/.398))+.35*exp(-sq(q/.732)))*exp(-6.*sep);
}
vec3 trail(vec3 p,vec3 V){
 vec2 w=world(p);
 float m=fb(w*1.25),s=fb(w*12.),f=noise(w*124.);
 float edge=smoothstep(.77,2.03,abs(w.x)+.43*(m-.54));
 float grass=smoothstep(.337,.692,m*.57+.42*s+.165*f+.266*edge);
 float grit=noise(w*59.);
 float grain=(f-.5)*.213+(s-.5)*.81+(grit-.5)*.33;
 vec3 soil=mix(vec3(.249,.181,.138),vec3(.473,.379,.265),m);
 vec3 moss=mix(vec3(.066,.118,.054),vec3(.382,.371,.131),s);
 float pebble=smoothstep(.68,.85,grit+.236*(s-.45))*(1.-grass);
 vec3 albedo=mix(soil,moss,grass)*(1.+grain)+pebble*vec3(.161,.136,.119);
 float base=disp(w);
 float h=.028;
 vec2 dx=vec2(h,0.);
 vec2 slope=vec2(disp(w+dx)-disp(w-dx),disp(w+dx.yx)-disp(w-dx.yx))/(2.*h);
 // Small-scale normal variation, attenuated below the sampling footprint.
 float tex=.023*s+.005*f+.006*grit+.009*pebble;
 vec3 px=dFdx(p),py=dFdy(p),n=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 ax=cross(py,n),ay=cross(n,px);
 float det=dot(px,ax);
 float lod=1.-smoothstep(.011,.093,length(fwidth(w)));
 n=normalize(n-reliefScale*lod*.34*sign(det)*(dFdx(tex)*ax+dFdy(tex)*ay)/max(abs(det),.0000001));
 float ao=1.-.68*exp(-sq(p.x/1.46)-sq(p.z/2.35));
 float contactShade=(1.-pad(p,f0))*(1.-pad(p,f1))*(1.-pad(p,f2))*(1.-pad(p,f3));
 float curvature=4.*base-disp(w+vec2(.173,0.))-disp(w-vec2(.173,0.))-disp(w+vec2(0.,.173))-disp(w-vec2(0.,.173));
 float occlamp=clamp(1.+curvature*1.72,.49,1.1);
 float shade=canopy(p);
 vec2 ray=L.xz/L.y;
 float block=max(disp(w+.11*ray)-base-.11,disp(w+.234*ray)-base-.234);
 float light=shadow(p,.00055)*shade*(1.-smoothstep(-.061,.024,block));
 vec3 col=albedo*(vec3(.507,.624,.693)*ao*(.42+.58*n.y)+vec3(1.19,1.06,.78)*light*sun*max(.02,dot(n,L)))*contactShade*occlamp;
 col+=vec3(1.,.806,.518)*pow(sat(dot(n,normalize(V+L))),13.)*light*.111*(1.-grass);
 return col;
}
`;
const bg=common+lighting+`
in vec2 uv;
void main(){
 vec3 d=normalize(normalize(focus-eye)+(rightV*uv.x*1.7777778+upV*uv.y)/scale);
 vec2 sky=d.xy*5.+vec2(0,travel*.012);
 float a=fb(sky*2.7)+.12*noise(sky*16.)+.106*noise(sky*53.);
 float opening=smoothstep(.49,.72,a+.193-1.03*abs(d.x+.08)+.73*d.y);
 vec3 col=mix(vec3(.14,.223,.184),vec3(1.13,1.05,.904),opening);
 colour=vec4(storeRGB(col),0.);
}`;
const frag=common+lighting+terrainShader+`
in vec3 P,N;
in vec4 A;
// Head-space coordinates let the furrows track the underlying facial planes.
float lineSoft(float d,float w){return 1.-smoothstep(.16*w,w,abs(d));}
float cheekRelief(vec3 p){
 vec2 q=vec2(abs(p.x),p.y);
 float j=fb(p.xy*26.);
 float snout=q.y+.47*q.x*q.x+.034*exp(-sq(q.x*7.))+.009*sin(p.x*21.+1.8)+.016*j;
 float fan=snout*14.5+.23*sin(23.*snout)+.114*noise(p.xy*32.);
 float forehead=pow(.5+.5*cos(6.283*fan),5.)*exp(-sq((q.y-.33)*5.56))*(1.-smoothstep(.213,.49,q.x));
 vec2 corner=vec2(q.x-.507+.39*(.52-p.z),q.y-.029);
 float radius=length(corner*vec2(.85,1.03));
 float a=atan(corner.y,corner.x+.00001);
 float bags=radius*29.+.14*sin(4.*a+radius*5.)+.23*j;
 float f=pow(.5+.5*cos(bags*6.283),5.)*exp(-sq((radius-.117)*9.9));
 float crow=pow(.5+.5*cos(a*22.+radius*31.+j*4.),6.)*exp(-sq((radius-.192)*9.))*smoothstep(.02,.11,corner.x);
 float split=.052+.57*sq(q.y-.446)+.009*sin(29.*q.y)+.006*j;
 float vertical=lineSoft((q.x-split),.013)*exp(-sq((q.y-.508)*7.));
 return forehead*.68+f*.95+.81*crow+.66*vertical;
}
float earChannels(vec2 uv){
 float u=uv.x,v=uv.y;
 float theta=22.*(u+.012*sin(6.*v+u*37.)+.004*noise(uv*47.));
 float w=max(.046,.125-.073*v);
 float parent=lineSoft(fract(theta)-.5,w);
 float branches=lineSoft(fract(2.*theta+v*7.)-.5,w*.72)*smoothstep(.51,.76,v);
 return (parent+.4*branches)*(1.-smoothstep(.79,.979,v))*smoothstep(.27,.5,v);
}
vec3 cornea(vec2 q,vec3 V,vec3 normal,float openEye){
 q.y+=.06;
 q.x+=.123*q.y;
 float r=length(q),a=atan(q.y,q.x+.0001);
 float ray=noise(vec2(a*47.,r*5.))+.44*noise(vec2(121.*a,r*12.));
 vec3 iris=mix(vec3(.064,.038,.019),vec3(.286,.179,.084),.79*ray);
 iris*=.4+.53*smoothstep(.17,.55,r);
 vec3 c=mix(vec3(.024,.018,.017),iris,smoothstep(.41,.44,length(q*vec2(.85,1.05))));
 c=mix(c,vec3(.038,.024,.017),smoothstep(.67,.805,r));
 c+=vec3(.07,.035,.024)*smoothstep(1.,1.62,r);
 float cover=1.-smoothstep(.162,.83,q.y);
 c*=.45+.55*cover;
 vec3 e=normalize(vec3(q*.584,sqrt(max(.001,1.-dot(q,q)*.31))));
 float window=smoothstep(.175,.5,e.y+.116*e.x)*(1.-smoothstep(.54,1.1,r));
 vec3 reflected=reflect(-V,normal);
 float shade=fb(reflected.xy*6.73+e.xy*4.1);
 c+=vec3(.31,.415,.491)*window*(.31+.94*smoothstep(.35,.683,shade));
 c+=vec3(1.18,1.11,1.)*exp(-sq(length(q-vec2(-.267,.291))/.107));
 c+=vec3(.27,.287,.32)*exp(-sq(length((q-vec2(.112,-.49))*vec2(.45,1.))/.044));
 return c*smoothstep(.01,.33,openEye);
}
float wrinkle(vec2 q,float f){
 float d=abs(fract(q.y+.47*noise(q*.48)+.128*noise(q*2.)+.17*sin(q.x*1.54))-.5);
 return 1.-smoothstep(.012,.112+f,d);
}
float relief(vec2 q,float f){
 float a=wrinkle(q*vec2(.48,1.),f),b=wrinkle(q.yx*vec2(.57,.868),f);
 b*=.35+.69*noise(q*.429);
 return a+.54*b+.68*noise(q*3.52)+.31*noise(q*7.151);
}
// Surface distance to the seams between irregular plates of dry skin.
// Half the gap between the two closest squared site distances is a
// continuous ridge field, even as cells change neighbourhood.
float cells(vec2 p){
 vec2 k=floor(p),f=fract(p);
 float d1=4.,d2=4.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vec2 u=vec2(i,j),r=k+u;
  vec2 b=u+.16+.68*vec2(hash(r),hash(r+47.47))-f;
  float v=dot(b,b);d2=min(d2,max(v,d1));d1=min(v,d1);
 }
 return (d2-d1)*.5;
}
float seam(float q,float w){float d=abs(fract(q+.5)-.5);return 1.-smoothstep(.016,w,d);}
float leather(vec2 q,float footprint){
 vec2 p=q*vec2(32.,43.);
 vec2 warp=vec2(noise(p*.63),noise(p*.54+11.4))-.5;
 p+=.57*warp+.128*noise(p*2.4);
 float plates=cells(p);
 float skive=1.-smoothstep(.0,.066+footprint*.22,plates);
 float cuts=seam(p.x*.53+.32*p.y+.427*noise(p*.41)+.23*noise(p),.105);
 float grain=noise(p*3.7);
 return (skive*(.39+.66*noise(p*.74))+.69*cuts+.87*grain-.433)*(1.-smoothstep(.17,.59,footprint));
}
// The large folds follow muscle groups and change direction around
// the orbit, cheek and trunk. Offset the lobes to break up symmetry.
float faceFolds(vec3 h,float trunk,float trunkArc){
 vec2 p=vec2(abs(h.x),h.y);
 float warp=noise(h.xy*14.+h.z*3.)-.5;
 float wisp=noise(h.xy*48.)-.5;
 vec2 e=p-vec2(.49,.01);
 e.x-=.69*(h.z-.51);
 float d=length(e*vec2(.811,1.057));
 float a=atan(e.y,e.x+.0001);
 float orbital=seam(d*24.7+.337*sin(3.*a+.14)+.19*sin(7.*a+15.*d)+.51*warp+.204*wisp,.225);
 float temple=(1.-smoothstep(.07,.235,d))*smoothstep(.029,.079,d)*(.25+.75*noise(h.xy*9.));
 float flutes=seam((p.x-.72*h.z)*16.2+.51*sin(7.*p.y-.53)+.21*warp+.06*wisp,.206);
 float cheek=flutes*smoothstep(.437,.603,p.x)*(1.-smoothstep(.07,.45,abs(p.y)));
 float forehead=seam((h.y+.83*p.x*p.x-.036*exp(-sq(p.x*8.)))*17.8+.46*warp+.126*wisp+.18*sin(17.*h.y),.182);
 float bridge=forehead*smoothstep(.213,.451,p.y)*(1.-smoothstep(.155,.41,p.x));
 float arch=p.y+.795*pow(p.x,1.47)+warp*.015+wisp*.004;
 float radiate=seam(a*5.523+d*6.9+.51*warp+.195*wisp,.132)*smoothstep(.057,.156,d)*smoothstep(-.102,.06,e.x)*exp(-sq((d-.202)*5.));
 float arc=mix(-arch,trunkArc-.5*p.x*p.x+.024*sin(p.x*8.+trunkArc*5.),smoothstep(.17,.738,trunkArc));
 float freq=9.94*arc+1.163*arc*arc+.117*sin(24.*arc+2.*h.x)+.35*warp+.11*wisp;
 float transverse=seam(freq,.205)+.54*seam(2.04*freq+.33+.176*sin(h.x*21.),.12)*noise(h.xy*8.);
 float splits=seam(h.x*16.3+.57*sin(h.y*7.8)+1.13*warp+.196*wisp+1.05*h.z+.46*noise(h.xy*22.),.14);
 float crosswise=splits*smoothstep(.18,.64,noise(h.xy*vec2(24.,12.)));
 float snout=max(trunk,(1.-smoothstep(.058,.276,arch))*(1.-smoothstep(.27,.431,p.x)));
 return mix(1.19*orbital*temple+1.04*cheek+.93*bridge+.78*radiate,1.14*transverse+.438*crosswise,snout);
}
// Cook-Torrance reflection with GGX microfacet distribution and Smith masking.
float microfacet(vec3 n,vec3 v,vec3 l,float rough){
 float nl=max(dot(n,l),0.),nv=max(.025,dot(n,v));
 vec3 h=normalize(v+l);
 float a2=pow(rough,4.),nh=max(dot(n,h),0.);
 float d=a2/(3.14159*sq(1.+(a2-1.)*nh*nh));
 float fv=.046+.954*pow(1.-sat(dot(h,v)),5.);
 float vis=.5/max(.018,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
 return min(1.6,d*fv*vis*nl);
}
void main(){
 vec3 V=normalize(eye-P),n=normalize(N);if(dot(V,n)<0.)n=-n;
 vec3 col;float dist=length(eye-P);
 vec2 uv=A.xy;
 int id=int(A.z+.5);
 if(id==17){colour=vec4(storeRGB(trail(P,V)),0.);return;}
 if(id>=10){
  if(P.y<-.95)discard;
  if(id==14&&scale>8.6&&dot(P-eye,normalize(focus-eye))<10.99)discard;
  vec2 q=world(P);float h=hash(vec2(A.w,4.2)),light=canopy(P);
  float l=dot(n,L),back=abs(l),a=sat(.49+n.y*.4),ground=smoothstep(.01,.84,P.y);
  vec3 leaf=mix(vec3(.035,.111,.084),vec3(.236,.334,.081),h);
  if(id==10||id==14){
   vec2 st=vec2(uv.x*6.2,uv.y*1.34);
   float bark=.65*fb(st+3.*noise(st*.36))+.37*noise(st*vec2(6.,2.))+.32*noise(st*vec2(21.,7.));
   float moss=smoothstep(.45,.77,fb(q*3.+P.y*vec2(.39,1.74))-.115*ground);
   col=mix(vec3(.219,.153,.125),vec3(.189,.257,.08),moss)*(.10+bark*1.23)*(.62+.35*ground);
   col*=vec3(.49,.573,.61)*(.6+.44*a)+light*max(0.,l)*sun*vec3(1.7,1.52,1.06);
  }else if(id==12){
   float cover=fb(uv*4.)+.29*noise(uv*25.)+.185*noise(uv*64.);
   if(cover<.716+.16*smoothstep(.15,.51,abs(uv.y/1.7-.5)))discard;
   col=leaf*(.1+cover*.66)*(.56+light*.8)*(.58+.42*a);
  }else if(id==13){
   float moss=fb(q*5.+P.y*8.);
   col=mix(vec3(.231,.186,.148),vec3(.245,.327,.084),smoothstep(.43,.62,moss+.12*n.y))*(.45+moss)*(.46+.38*a+light*1.23*max(0.,l));
  }else{
   float x=abs(uv.x-.5),v=uv.y;
   float u=2.*x;
   float bias=uv.x<.5?.24:.64;
   float row=(v-.152*u+.052*u*u+.015*sin(v*16.)*u)*17.4+bias;
   float mask=fract(row);
   float tear=hash(vec2(floor(row),A.w+bias));
   if(id==11&&tear>.74&&u>.576+.382*(1.-tear)&&abs(mask-.48)<.13*(u-.535)*2.)discard;
   if(id==15)leaf=mix(vec3(.156,.203,.067),vec3(.484,.466,.142),h);
   if(id==16)leaf=mix(vec3(.267,.139,.041),vec3(.653,.389,.161),h);
   float spine=exp(-sq(u*25.));
   float vein=exp(-sq((mask-.49)*15.))*(1.-u)*(1.-smoothstep(.19,.67,fwidth(row)));
   float capillary=.5+.5*sin(37.7*row+sin(19.*u)*.8)*(1.-smoothstep(.047,.117,fwidth(row)));
   float grain=fb(uv*vec2(12.,27.)+h*56.);
   float edge=smoothstep(.861,1.,u);
   float stain=smoothstep(.63,.91,grain+.096*edge);
   if(id==11){
    float bump=.39*spine+.21*vein+.059*capillary+.145*grain;
    vec3 dx=dFdx(P),dy=dFdy(P),b1=cross(dy,n),b2=cross(n,dx);
    float det=dot(dx,b1);
    n=normalize(n-.005*sign(det)*(dFdx(bump)*b1+dFdy(bump)*b2)/max(.0000001,abs(det)));
    leaf=mix(leaf,vec3(.323,.423,.052),.318*grain+.159*v);
    leaf=mix(leaf,vec3(.329,.173,.054),stain*.66);
    leaf*=.57+.48*grain+.11*capillary+.47*vein+.89*spine+.39*edge;
   }
   float Nl=dot(n,L),diff=max(Nl,.0);
   float thin=clamp(.97-.4*spine-.18*vein+.36*edge,.26,1.21);
   float backLight=max(0.,dot(-n,L));
   float tint=(.12+.88*light)*sun;
   vec3 diffuse=leaf*(vec3(.26,.39,.51)*(.69+.49*a)+vec3(1.13,1.052,.782)*diff*tint);
   vec3 transmission=vec3(1.02,1.05,.327)*(.2+1.28*backLight)*thin*leaf*tint*scatter;
   float glossy=pow(max(0.,dot(n,normalize(V+L))),34.);
   float fresnel=pow(1.-sat(dot(n,V)),3.);
   float wet=.27+.68*smoothstep(.36,.68,grain);
   col=diffuse+transmission+wet*(vec3(.844,.983,.994)*glossy*(.089+.534*tint)+vec3(.177,.292,.306)*fresnel);
   col*=(.69+.31*smoothstep(0.,.5,P.y))*(.62+.38*smoothstep(3.6,8.8,dist));
   if(id==15||id==16)col=col*(.42+.58*shadow(P,.001))+vec3(.079,.112,.035)*light;
  }
  colour=vec4(storeRGB(col),0.);return;
 }
 if(id==7){colour=vec4(storeRGB(cornea(uv,V,n,A.w)),.41);return;}
 vec3 local=vec3(dot(P-origin,hx),dot(P-origin,hy),dot(P-origin,hz));
 float vessel=id==3?earChannels(uv):0.;
 float trunk=id==0?smoothstep(1.10,1.22,A.w):0.;
 float occ=mix(A.w,.958,trunk);
 float ndl=dot(n,L);
 float texel=1./float(textureSize(shadowMap,0).x);
 float lit=shadow(P,.00061+min(.0063,2.05*texel*(1.-abs(ndl))/max(.13,abs(ndl))));
 if(id!=3)lit*=smoothstep(-.043,.177,ndl);
 float rim=pow(1.-sat(dot(n,V)),2.);
 vec2 st=uv;

 if(id==3)st*=vec2(3.6,1.24);
 float patchTone=fb(st*4.2),fine=noise(st*224.);
 float bump=0.,cracks=0.,fold=0.;
 vec2 pores=vec2(0.);
 if(id==0||id==1||id==2||id==3){
  vec2 q=st*vec2(12.,19.);
  if(id==0){
   float leg=1.-smoothstep(.85,1.65,st.y);
   float face=smoothstep(1.64,2.28,st.x);
   float flank=1.-max(leg,face);
   vec2 field=mix(st*vec2(11.7,19.3),st.yx*vec2(8.,16.),flank);
   q=field+vec2(.28,.57)*noise(field*.5)+.284*sin(st.yx*16.)+.255*noise(st*31.51);
   // Recessed arcs around the cheeks, roots of the legs and flanks.
   float belly=length((st-vec2(.22,1.1))*vec2(.95,.69));
   float arch=11.*belly+.53*sin(st.y*5.+st.x)+.17*noise(st*7.);
   fold=.4*flank*pow(max(.0,cos(arch*6.283)),6.)*smoothstep(.36,.93,belly)*smoothstep(.21,.76,noise(st*2.16));
   float fan=22.*(st.x+.087*sin(3.*st.y+2.3*st.x))+.586*noise(st*6.76);
   fold+=flank*.944*exp(-sq((st.x-.798)*2.71))*pow(.5+.5*cos(fan*6.283),4.);
   float skull=(st.y+.061*cos(st.x*12.)+.1*sq(st.x-2.8))*13.4+.23*noise(st*13.);
   float forehead=smoothstep(.165,.541,local.z)*smoothstep(-.144,.116,local.y);
   if(local.z>.125&&local.y>-.23){
    fold+=1.12*forehead*(1.-trunk)*cheekRelief(local);
    q=mix(q,(local.xy+vec2(.54,.49))*vec2(20.,27.)+1.01*noise(local.xy*12.),forehead*(1.-trunk));
   }
   fold+=.134*face*(1.-trunk)*pow(.5+.5*cos(skull*6.283),6.);
   float arc=2.422-st.y+.162*sq(st.x-2.8);
   float line=7.24*arc+2.39*arc*arc+.063*sin(13.*arc+8.*st.x-22.4)+.026*noise(st*42.);
   float f0=clamp(fwidth(line),.001,1.);
   float ridge=pow(.5+.5*cos(6.283*line),7.)+.27*pow(.5+.5*cos(12.566*line+1.3),9.);
   fold+=trunk*(1.41-.31*arc)*mix(ridge,.341,smoothstep(.29,.88,f0));
  }
  if(id==2&&local.z>.42){
   float cheek=smoothstep(.011,.32,-local.y)*smoothstep(.42,.57,local.z);
   vec2 at=vec2(abs(local.x),local.y);
   vec2 ridge=at*vec2(12.,22.)+1.1*noise(at*9.);
   q=mix(q,ridge,cheek);
   fold+=.72*cheek*pow(.5+.5*sin(102.*at.y+sin(at.x*18.)*1.5+1.65*noise(at*33.)),5.);
   occ*=1.-.31*exp(-sq((at.x-.49)*7.)-sq((at.y+.04)*7.));
  }
  if(id==3){
   q=q.yx*vec2(.811,.986);
   fold+=.176*wrinkle(q*.53,.06)-.49*vessel;
   occ*=.58+.42*smoothstep(.04,.53,uv.y);
  }
  q+=.715*noise(st*6.3)+.324*noise(st*19.);
  float f=min(.28,length(fwidth(q))*.134);
  bump=relief(q,f)+1.35*fold;
  cracks=(bump-.61)*.209+.145*(.52-fine)+.138*fold;
  if(level>=2){
   float head=(id==0||id==2)?smoothstep(.09,.435,local.z):0.;
   float nasal=trunk*smoothstep(.1,.55,2.422-st.y);
   vec2 chart=vec2(atan(local.x,max(.015,local.z))*.71,local.y-.23*local.z);
   // Locate both ends of the blend in the same chart to avoid
   // compressing the grain where the trunk grows from the face.
   vec2 atlas=mix(vec2((st.x-2.8)*.88,st.y-2.618),chart,head*(1.-nasal));
   if(id==3){
    atlas=vec2(st.x*(.48+.54*uv.y),st.y*1.09);
    float veins=seam(uv.x*41.7+2.2*uv.y+.73*sin(st.x*6.4+st.y*3.1)+.42*noise(st*9.),.17);
    float root=seam(uv.y*22.+.46*sin(st.x*9.)+.29*noise(st*11.)-.53*st.x,.216);
    fold+=.53*veins*smoothstep(.48,.96,uv.y)+1.26*root*(1.-smoothstep(.32,.61,uv.y));
   }
   if(id==2)atlas=mix(atlas,chart,head);
   if(id==0&&head>.01){
    vec3 hideP=mix(local,vec3(st.x-2.8,st.y-2.422,1.),nasal);
    float wrinkles=faceFolds(hideP,trunk,2.422-st.y);
    fold=mix(fold,wrinkles,head*(1.-.42*smoothstep(.8,1.7,2.422-st.y)));
   }
   if(id==2&&local.z>.38){
    fold=mix(fold,faceFolds(local,0.,-local.y),smoothstep(.38,.54,local.z));
   }
   float foot=min(.62,24.*length(fwidth(atlas)));
   float hide=leather(atlas,foot);
   float grain=noise(atlas*177.)-.5;
   bump=.45*relief(atlas*vec2(14.,17.),f)+1.59*fold;
   // Evaluate fine relief at a subpixel interval in material space.
   // Hardware quad derivatives alone duplicate each fine glint.
   vec2 stepX=dFdx(atlas)*.72,stepY=dFdy(atlas)*.72;
   if(foot<.58){
    pores=(vec2(leather(atlas+stepX,foot),leather(atlas+stepY,foot))-hide)/.72;
   }
   cracks=.448*fold+.194*hide+.115*grain-.075;
   patchTone=.22*patchTone+.78*fb(atlas*5.4+.21*noise(atlas*15.));
   fine=.5+grain;
  }
  if(level>0||id==0||id==3){
   vec3 px=dFdx(P),py=dFdy(P),ax=cross(py,n),ay=cross(n,px);
   float det=dot(px,ax);
   n=normalize(n+.00231*skin*sign(det)*((dFdx(bump)+.55*pores.x)*ax+(dFdy(bump)+.55*pores.y)*ay)/max(abs(det),.0000001));
  }
 }
 float diffuse=max(0.,dot(n,L));
 float right=pow(max(0.,dot(n,normalize(vec3(-.6,.72,.465)))),2.);
 float sky=sat(.43+.47*n.y+.12*n.z);
 vec3 albedo=mix(vec3(.162,.171,.171),vec3(.356,.346,.319),patchTone);
 albedo*=max(.19,(1.-skin*cracks))*(.854+.281*fine);
 if(id==3){
  float freckles=smoothstep(.644,.892,noise(st*128.)+.141*noise(st*48.))*smoothstep(.49,.93,uv.y);
  albedo*=vec3(.938,.917,.846)*(.875+.214*uv.y);
  albedo=mix(albedo,vec3(.483,.319,.262),freckles*.43);
  albedo*=1.-.182*vessel;
 }
 if(id==0){
  vec3 ep=vec3(abs(local.x),local.yz)-vec3(.508,.018,.517);
  float orbital=exp(-dot(ep,ep)*52.);
  occ*=1.-.115*orbital;
  float glabella=exp(-sq(local.x/.147)-sq((local.y-.519)/.195))*smoothstep(.15,.52,local.z);
  occ*=1.-.24*glabella;
  float rimSpot=smoothstep(.712,.88,noise(local.xy*111.)+.15*noise(local.yz*37.));
  albedo=mix(albedo,vec3(.512,.345,.269),orbital*rimSpot*.52);
 }
 if(id==0){
  float dust=(.3+.7*patchTone)*(1.-smoothstep(.084,.64,P.y));
  albedo=mix(albedo,vec3(.317,.238,.159),dust*.54);
  albedo*=1.-.086*trunk;
 }
 if(id==5)albedo=vec3(.402,.335,.251)*(.6+.54*patchTone+.064*noise(vec2(st.x*41.,st.y*3.)));
 if(id==4)albedo=mix(vec3(.634,.48,.311),vec3(.967,.926,.849),smoothstep(0.,.54,uv.y))*(.899+.16*noise(uv*vec2(93.,6.)));
 if(id==4&&level>=2){
  vec2 enamel=uv*vec2(1.,2.4);
  float line=seam(uv.x*69.+.5*noise(enamel*11.)+.193*noise(enamel*34.),.16);
  albedo*=.84+.24*fb(enamel*8.)-.091*line-.065*leather(enamel,.11);
 }
 if(id==6)albedo=vec3(.049,.034,.023);
 
 float ao=occ*(.65+.35*smoothstep(-.03,.39,P.y));
 vec3 wrap=vec3(.263,.252,.232)+vec3(.41,.438,.478)*sky+vec3(.316,.348,.377)*right;
 vec3 golden=vec3(1.,.775,.504)*sun*(.62+.43*canopy(P));
 float spec=pow(max(0.,dot(n,normalize(V+L))),id==4?42.:16.);
 if(level>=2){
  float rough=id==4?.38:clamp(.627+.19*patchTone+.11*cracks,.44,.89);
  float sheen=microfacet(n,V,L,rough);
  vec3 soft=normalize(vec3(-.74,1.,.611));
  float openSky=microfacet(n,V,soft,rough);
  col=albedo*wrap*ao+golden*lit*(albedo*diffuse*1.01+sheen*.83+rim*(.13+.56*diffuse));
  col+=ao*vec3(.711,.785,.84)*openSky*.72;
  // Broad reflected light from the clearing models the front planes
  // without flattening the silhouette against the backlight.
  vec3 lightCard=normalize(vec3(.73,.57,.43));
  float card=max(dot(lightCard,n),.0);
  float portrait=smoothstep(-.24,.33,local.z)*smoothstep(-1.54,-.1,local.y);
  if(id==0||id==2){
   col+=portrait*sun*(vec3(1.,.856,.649)*(.25*card*albedo+.273*microfacet(n,V,lightCard,.71)));
  }
  col*=clamp(1.-.27*cracks*skin,.54,1.12);
 }else col=albedo*wrap*ao+golden*lit*(albedo*diffuse*1.19+spec*.262+rim*(.221+.76*diffuse));
 col+=vec3(.78,.825,.88)*rim*.062*sky;
 if(id==1||id==0){
  float crease=wrinkle(st.yx*vec2(4.1,9.)+1.2*noise(st*4.),.07);
  col*=1.-.178*skin*crease*smoothstep(1.,1.86,P.y);
 }
 if(id==4)col*=vec3(.976,.947,.911)*(1.-.28*rim)*(.689+.306*smoothstep(.03,.35,uv.y));
 if(id==0||id==2||id==3)col*=.953+.08*smoothstep(.1,.85,canopy(P));
 if(id==3){
  float edge=smoothstep(.893,1.,uv.y);
  col+=edge*vec3(.089,.066,.048)*lit*sun*(.13+.72*diffuse);
  col+=vec3(.067,.061,.053)*lit*sun*sq(max(.0,dot(n,normalize(vec3(.11,.97,.31)))));
 }
 if(id==3){
  // Optical path of the pinna. The root and visible blood vessels absorb more.
  float thickness=1.93-.991*uv.y+.372*vessel+.26*(1.-patchTone);
  vec3 transmitted=exp(-vec3(1.07,2.12,2.99)*thickness);
  float flaring=.141+.83*max(0.,-ndl);
  col+=scatter*sun*lit*transmitted*flaring*(.024+.044*uv.y);
 }
 if(id==0||id==2){
  float bounce=max(0.,dot(n,normalize(L+V*.36))+.43)*.71;
  col+=vec3(1.,.571,.346)*scatter*sun*lit*albedo*.176*bounce;
  col+=vec3(.041,.044,.048)*pow(sat(dot(n,normalize(vec3(-.54,.81,.14)+V))),28.)*sky;
 }
 if(id==8)col=vec3(1.,.967,.818);
 colour=vec4(storeRGB(col),(id==0||id==2||id==1)?1.:id==3?.766:.41);
}`;
const optics=common+lighting+`uniform highp sampler2D zBuffer;
in vec2 uv;
float viewZ(vec2 q){return min(42.,.12/(1.0015-texture(zBuffer,q).r));}
vec3 ray(vec2 p){return normalize(normalize(focus-eye)+(rightV*p.x*1.77777778+upV*p.y)/scale);}
`;
const atmosphere=optics+`// Half-resolution, single scattering with front-to-back Beer-Lambert
// integration. Stop at the first rasterized surface.
float density3(vec3 p){
 vec3 cell=floor(p);
 float z=fract(p.z);z=z*z*(3.-2.*z);
 vec2 q=p.xy+cell.z*vec2(17.,43.);
 return mix(noise(q),noise(q+vec2(17.,43.)),z);
}
void main(){
 vec2 q=uv*.5+.5;
 vec3 rd=ray(uv);
 float d=min(36.,viewZ(q)/max(.4,dot(rd,normalize(focus-eye))));
 int count=level==0?10:level==1?16:level==2?24:34;
 float ds=d/float(count),T=1.;
 vec3 incoming=vec3(0);
 float j=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 axis=normalize(vec3(-.135,.268,-.954));
 float phase=pow(sat(dot(rd,axis)),14.);
 if(mist<.001){colour=vec4(0.,0.,0.,1.);return;}
 vec3 air=mix(vec3(.047,.112,.119),vec3(.362,.287,.187),phase);
 vec3 radiance=vec3(1.,.703,.326)*sun*(.32+phase*1.39);
 for(int i=0;i<34;i++){
  if(i>=count||T<.018)break;
  float t=ds*(float(i)+.19+.62*j);
  vec3 p=eye+t*rd;
  vec3 field=p+vec3(-.126*clock,.016*clock,travel);
  float w=density3(field*vec3(.49,1.16,.367));
  float wisps=w*w;
  if(level>=1)wisps*=.67+.71*density3(field*vec3(1.33,2.61,1.53)-clock*.065);
  float low=exp(-max(p.y,.0)*1.9);
  float density=(.036+.076*wisps+.103*low*(.18+wisps))*mist;
  // A clearer foreground, with patchy low vapour gathering beyond the trail.
  density*=.012+.98*smoothstep(9.45,19.2,t)+.032*low;
  float tr=exp(-ds*density);
  vec2 lightCell=field.xz+(6.4-field.y)*L.xz/L.y;
  float mask=noise(lightCell*.63)+.328*noise(lightCell*2.2);
  float open=smoothstep(.582,.834,mask);
  vec3 st=lamp(p)*.5+.5;
  float visible=1.;
  if(max(abs(st.x-.5),abs(st.y-.5))<.497)visible=texture(shadowMap,st-vec3(0.,0.,.001));
  float center=exp(-.059*sq(p.x+.155*p.z-.7));
  float source=(.101+.907*open*shaft)*center*visible;
  incoming+=T*(1.-tr)*(air+radiance*source);
  T*=tr;
 }
 colour=vec4(sqrt(max(vec3(0),incoming*.47)),T);
}
`;
const lens=optics+`uniform highp sampler2D beauty,fogMap;
vec3 decode(vec3 x){
 vec3 a=x/max(vec3(.19),.84-.48*x);
 return a*a;
}
float luminance(vec3 p){return dot(p,vec3(.244,.662,.094));}
// Bilateral reconstruction keeps foreground silhouettes out of distant haze.
vec4 volume(vec2 st,float z){
 vec2 size=vec2(textureSize(fogMap,0)),p=st*size-.5,base=floor(p),f=fract(p);
 vec4 sum=vec4(0.);float den=.0;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 d=vec2(i,j),tc=(base+d+.5)/size;
  float dz=abs(viewZ(tc)-z);
  float w=exp(-dot(d-f,d-f)*.975)/(1.+sq(dz*1.41));
  vec4 a=texture(fogMap,tc);
  sum+=w*vec4(a.rgb*a.rgb/.47,a.a);den+=w;
 }
 return sum/max(den,.0000001);
}
float coc(float z,float tag){
 float a=abs(1.-10.42/z);
 return (tag>.19?.0:1.)*aperture*min(1.,max(0.,a-.127)*1.7);
}
// Estimate ambient occlusion using view-space positions. Neighbouring
// samples behind the tangent plane or beyond the chosen radius do not
// shadow the skin. Opposite taps balance the spiral at silhouette edges.
vec3 positionAt(vec2 p,float z){
 return vec3((2.*p-1.)*vec2(1.777778,1.)*z/scale,-z);
}
float cavity(vec2 tc,vec2 px,float z){
 vec3 p=positionAt(tc,z);
 vec2 dx=vec2(px.x,0.),dy=vec2(0.,px.y);
 vec3 a=positionAt(tc+dx,viewZ(tc+dx))-p,b=p-positionAt(tc-dx,viewZ(tc-dx));
 vec3 c=positionAt(tc+dy,viewZ(tc+dy))-p,d=p-positionAt(tc-dy,viewZ(tc-dy));
 vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
 vec2 v=vec2(.887,.462);
 float obscured=0.;
 int N=level==3?12:8;
 float distPerPixel=2.*z*px.y/scale;
 for(int i=0;i<12;i++){
  if(i==N)break;
  v=mat2(-.73737,.67549,-.67549,-.73737)*v;
  float r=(float(i)+.52)/float(N);
  vec2 off=px*round(v*(1.9+.194*r*r/distPerPixel));
  for(int j=-1;j<2;j+=2){
   vec2 q=tc+off*float(j);
   vec3 delta=positionAt(q,viewZ(q))-p;
   float len=length(delta);
   obscured+=max(0.,(dot(delta,n)-.00048)/max(.001,len)-.076)*(1.-smoothstep(.08,.33,len));
  }
 }
 return exp(-contact*obscured*1.61/float(N));
}
void main(){
 vec2 tc=uv*.5+.5,px=1./vec2(textureSize(beauty,0));
 float z=viewZ(tc);
 vec4 src=texture(beauty,tc);
 vec3 base=decode(src.rgb);
 bool skinMat=src.a>.68;
 float radius=coc(z,src.a);

 float blurRadius=max(1.1,radius*.0063/px.y*(.76+.156*scale));
 // A radial diffusion profile for the skin in scene units. Red energy
 // travels further than green or blue. Reject depth and material edges.
 float diffusion=clamp(.024*scale/z/px.y,1.32,13.5);
 bool doSSS=skinMat&&scatter>.001;
 int taps=level==0?8:level==1?12:level==2?16:24;
 vec3 sum=base,weights=vec3(1.),halo=vec3(0.);

 vec2 rot=vec2(.947,.321);

 for(int i=0;i<24;i++){
  if(i>=taps)break;
  float r=(float(i)+.5)/float(taps);
  rot=mat2(-.73737,.67549,-.67549,-.73737)*rot;
  vec2 s=tc+px*rot*(doSSS?diffusion*r:blurRadius*sqrt(r));
  vec4 sampleC=texture(beauty,s);
  float sz=viewZ(s);
  vec3 c=decode(sampleC.rgb);
  float dz=abs(z-sz);
  if(doSSS){
   float same=1.-smoothstep(.064,.138,abs(src.a-sampleC.a));
   vec3 k=exp(-sq(r)*vec3(3.9,8.9,19.1))*same*exp(-sq(15.*dz));
   sum+=k*c;weights+=k;
  }else{
   float valid=1.-smoothstep(.06,.19,abs(src.a-sampleC.a));
   float keep=exp(-sq(dz/(.16+2.95*radius)));
   keep=mix(keep,1.,smoothstep(13.7,18.,min(sz,z)));
   if(max(z,sz)<7.75)keep=mix(keep,1.,.51);
   float w=mix(.22,1.,radius)*valid*keep;
   sum+=w*c;weights+=w;
  }
  if(i<8){
   vec2 tc2=tc+rot*px*max(2.36,.016/px.y)*(.24+.091*float(i));
   vec4 tap=texture(beauty,tc2);
   vec3 val=decode(tap.rgb);
   float lum=luminance(val);
   halo+=val*smoothstep(.31,1.21,lum);
  }
 }
 vec3 scattered=sum/weights;
 if(doSSS){
  float amount=scatter*(src.a<.89?.415:.31);
  base=mix(base,scattered,clamp(amount,0.,.88));
 }else{
  base=mix(base,scattered,src.a>.19?.08:mix(.22,.972,smoothstep(0.,.48,radius)));
 }
 if(level>=2&&src.a>.19&&contact>.01)base*=mix(1.,cavity(tc,px,z),src.a<.6?.34:.87);
 vec4 fog=volume(tc,z);
 // Fall back to local extinction at thin silhouette edges.
 if(src.a>.16){
  float protect=1.-smoothstep(.74,.938,fog.a);
  fog=mix(fog,vec4(fog.rgb*.1,.978),protect);
 }
 vec3 col=base*fog.a+fog.rgb;
 if(z>13.&&level>=2&&aperture>.001){
  // Simulate defocused pinholes in distant canopy layers. The disc
  // sizes follow the lens aperture and the layers track the walk.
  vec3 r=ray(uv);
  vec2 field=r.xy/(.2+abs(r.z))*vec2(49.,51.);
  float energy=0.;
  for(int j=0;j<3;j++){
   float i=float(j);
   vec2 q=field*(1.+i*.56)+i*83.+vec2(-.18,.033)*travel*(1.+.3*i);
   vec2 k=floor(q);
   float seed=hash(k);
   vec2 off=fract(q)-.17-.66*vec2(hash(k+.117),hash(k+13.13));
   float dia=(.083+.072*hash(k+9.3))*min(1.32,aperture)*min(1.,scale*.105);
   float disk=1.-smoothstep(.6*dia,1.28*dia,length(off));
   energy+=disk*smoothstep(.758,.96,seed);
  }
  col+=vec3(.987,.813,.481)*energy*glow*sun*smoothstep(19.,31.,z)*smoothstep(.005,.123,r.y)*smoothstep(.084,.402,luminance(col));
 }
 col+=glow*.0145*halo;
 vec3 dir=ray(uv);
 float flare=pow(sat(dot(dir,normalize(vec3(-.129,.284,-.958)))),25.);
 col+=vec3(.274,.179,.096)*flare*sun*glow*(.078+.922*smoothstep(11.9,28.,z));
 float vignette=1.-.392*smoothstep(.41,1.47,length(uv*vec2(1.,.882)));
 col*=exposure*exposure*vignette*1.27;
 float lum=luminance(col);
 vec3 cool=vec3(.94,.992,1.04),warm=vec3(1.069,1.008,.919);
 col*=mix(cool,warm,smoothstep(.022,.5,lum));
 col=mix(vec3(luminance(col)),col,1.057);
 // Soft film shoulder with a small amount of stable grain.
 col=max(col,vec3(0.));
 col=(col*(2.21*col+.274))/(col*(2.08*col+.751)+.208);
 col=pow(clamp(col,0.,1.),vec3(.493));
 col+=.012*(hash(gl_FragCoord.xy)-.5);
 colour=vec4(col,1.);
}
`;
// Smooth diagonals in display space after the non-linear tone curve.
// The local gradient selects the direction along an edge. Reject samples
// beyond the local contrast range so isolated points of light survive.
const finish=common+`
in vec2 uv;
out vec4 colour;
uniform highp sampler2D exposed;
float Y(vec3 rgb){return dot(rgb,vec3(.242,.661,.097));}
vec3 get(vec2 p){return texture(exposed,p).rgb;}
void main(){
 vec2 p=uv*.5+.5, d=1./vec2(textureSize(exposed,0));
 vec3 center=get(p);
 float v=Y(center);
 float a=Y(get(p+vec2(-d.x,d.y))),b=Y(get(p+d));
 float c=Y(get(p-d)),e=Y(get(p+vec2(d.x,-d.y)));
 float lo=min(min(a,b),min(c,e)),hi=max(max(a,b),max(c,e));
 float contrast=hi-lo;
 vec2 along=vec2(a+b-c-e,a+c-b-e);
 float strength=smoothstep(.044,.207,contrast);
 if(strength>.001){
   along*=d/(max(abs(along.x),abs(along.y))+.062);
   vec3 small=.5*(get(p+along*.55)+get(p-along*.55));
   vec3 wide=.5*small+.25*(get(p+along*1.62)+get(p-along*1.62));
   vec3 filtered=Y(wide)<lo||Y(wide)>hi?small:wide;
   float preserve=smoothstep(.008,.112,max(v-hi,lo-v));
   center=mix(center,filtered,strength*(.74-.65*preserve));
 }
 colour=vec4(center,1.);
}
`;
function create(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 if(!gl)throw Error('Enable WebGL 2 and graphics acceleration to run ElephantShader.');
 const G=gl;
 function link(v,f){
  const pr=G.createProgram();
  for(const [type,code] of [[G.VERTEX_SHADER,v],[G.FRAGMENT_SHADER,f]]){
   const s=G.createShader(type);G.shaderSource(s,code);G.compileShader(s);
   if(!G.getShaderParameter(s,G.COMPILE_STATUS))throw Error(G.getShaderInfoLog(s));
   G.attachShader(pr,s);G.deleteShader(s);
  }
  G.linkProgram(pr);if(!G.getProgramParameter(pr,G.LINK_STATUS))throw Error(G.getProgramInfoLog(pr));
  const u={};for(let i=0;i<G.getProgramParameter(pr,G.ACTIVE_UNIFORMS);i++){
   let name=G.getActiveUniform(pr,i).name;u[name]=G.getUniformLocation(pr,name);
  }
  return {pr,u};
 }
 const figure=link(vertex,frag),depth=link(vertex,common+'void main(){}'),back=link(bgVertex,bg);
 const vao=G.createVertexArray();G.bindVertexArray(vao);
 const vb=G.createBuffer(),ib=G.createBuffer();
 G.bindBuffer(G.ARRAY_BUFFER,vb);G.bindBuffer(G.ELEMENT_ARRAY_BUFFER,ib);
 for(let j=0;j<3;j++){G.enableVertexAttribArray(j);G.vertexAttribPointer(j,j===2?4:3,G.FLOAT,false,40,j*12)}
 const tex=G.TEXTURE_2D;
 const shad=G.createTexture(),fbo=G.createFramebuffer();G.activeTexture(G.TEXTURE1);G.bindTexture(tex,shad);
 for(const p of [G.TEXTURE_MAG_FILTER,G.TEXTURE_MIN_FILTER])G.texParameteri(tex,p,G.LINEAR);
 for(const p of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(tex,p,G.CLAMP_TO_EDGE);
 G.texParameteri(tex,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);
 G.texParameteri(tex,G.TEXTURE_COMPARE_FUNC,G.LEQUAL);
 G.bindFramebuffer(G.FRAMEBUFFER,fbo);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,tex,shad,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 const media=link(bgVertex,atmosphere),grade=link(bgVertex,lens),finishPass=link(bgVertex,finish);
 // Write the material class into alpha, keeping the camera depth available
 // separately for the atmosphere, diffusion and lens passes.
 function target(unit){
  const t=G.createTexture();G.activeTexture(G.TEXTURE0+unit);G.bindTexture(tex,t);
  for(let p of [G.TEXTURE_MAG_FILTER,G.TEXTURE_MIN_FILTER])G.texParameteri(tex,p,unit===2?G.NEAREST:G.LINEAR);
  for(let p of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(tex,p,G.CLAMP_TO_EDGE);
  return t;
 }
 const beauty=target(0),cameraZ=target(2),haze=target(3),exposed=target(4);
 const sceneFbo=G.createFramebuffer(),fogFbo=G.createFramebuffer(),postFbo=G.createFramebuffer();
 let oldWidth=0;
 function configTarget(fb,unit,t,w,h,z=false){
  G.bindFramebuffer(G.FRAMEBUFFER,fb);
  G.activeTexture(G.TEXTURE0+unit);G.bindTexture(tex,t);
  G.texImage2D(tex,0,z?G.DEPTH_COMPONENT24:G.RGBA8,w,h,0,z?G.DEPTH_COMPONENT:G.RGBA,z?G.UNSIGNED_INT:G.UNSIGNED_BYTE,null);
  G.framebufferTexture2D(G.FRAMEBUFFER,z?G.DEPTH_ATTACHMENT:G.COLOR_ATTACHMENT0,tex,t,0);
 }
 function checkTarget(){
  if(G.checkFramebufferStatus(G.FRAMEBUFFER)!==G.FRAMEBUFFER_COMPLETE)throw Error('WebGL framebuffer allocation failed.');
 }
 let oldSize=0;
 function draw(w,t,opt){
  const {level}=opt,h=w*9/16;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const b=Figure.build(t,opt);
  G.bindVertexArray(vao);
  if(b.reindex||!oldSize){
   G.bufferData(G.ARRAY_BUFFER,b.v,G.DYNAMIC_DRAW);
   G.bufferData(G.ELEMENT_ARRAY_BUFFER,b.i,G.STATIC_DRAW);
  }else G.bufferSubData(G.ARRAY_BUFFER,0,b.v,0,b.dynamic);
  const size=[512,768,1280,2048][level];
  if(oldSize!==size){
   oldSize=size;G.activeTexture(G.TEXTURE1);G.bindTexture(tex,shad);G.texImage2D(tex,0,G.DEPTH_COMPONENT24,size,size,0,G.DEPTH_COMPONENT,G.UNSIGNED_INT,null);
  }
  function setup({pr,u},dep=0){
   G.useProgram(pr);
   for(let [n,x] of Object.entries(b.u))if(u[n]){
    if(Array.isArray(x))G.uniform3fv(u[n],x);else G.uniform1f(u[n],x);
   }
   G.uniform1i(u.exposed??null,4);G.uniform1i(u.beauty??null,0);G.uniform1i(u.zBuffer??null,2);G.uniform1i(u.fogMap??null,3);
   G.uniform1i(u.depth??null,dep);G.uniform1i(u.shadowMap??null,1);G.uniform1i(u.level??null,level);
  }
  G.bindFramebuffer(G.FRAMEBUFFER,fbo);G.viewport(0,0,size,size);
  G.enable(G.DEPTH_TEST);G.clear(G.DEPTH_BUFFER_BIT);setup(depth,1);
  G.drawElements(G.TRIANGLES,b.animalIndices,G.UNSIGNED_INT,0);
  const fw=Math.ceil(w*.5),fh=Math.ceil(h*.5);
  if(oldWidth!==w){
   configTarget(sceneFbo,0,beauty,w,h);configTarget(sceneFbo,2,cameraZ,w,h,true);checkTarget();
   configTarget(fogFbo,3,haze,fw,fh);checkTarget();
   configTarget(postFbo,4,exposed,w,h);checkTarget();oldWidth=w;
  }
  G.bindFramebuffer(G.FRAMEBUFFER,sceneFbo);G.viewport(0,0,w,h);G.disable(G.DEPTH_TEST);
  G.clear(G.DEPTH_BUFFER_BIT);setup(back);G.drawArrays(G.TRIANGLES,0,3);
  G.enable(G.DEPTH_TEST);setup(figure);G.drawElements(G.TRIANGLES,b.i.length,G.UNSIGNED_INT,0);
  G.disable(G.DEPTH_TEST);
  G.bindFramebuffer(G.FRAMEBUFFER,fogFbo);G.viewport(0,0,fw,fh);
  setup(media);G.drawArrays(G.TRIANGLES,0,3);
  G.bindFramebuffer(G.FRAMEBUFFER,postFbo);G.viewport(0,0,w,h);setup(grade);G.drawArrays(G.TRIANGLES,0,3);
  G.bindFramebuffer(G.FRAMEBUFFER,null);setup(finishPass);G.drawArrays(G.TRIANGLES,0,3);
 }
 return {draw,gl};
}
return {create};
})();
