(() => {
'use strict';
const $=id=>document.getElementById(id), canvas=$('canvas'),stage=$('stage');

const opts={...Figure.defaults}, clamp=(a,x,y)=>Math.max(x,Math.min(y,a));
const controls=[], sleep=n=>new Promise(resolve=>setTimeout(resolve,n));
let gl,program,time=0,playing=true,dirty=true,busy=false;
let startWidth=1280,width=startWidth,last=0,stamp=0,frames=0,mode=0,pitch=-.045,yaw=.32,zoom=1,panX=0,panZ=0;

function fill(el){el.style.setProperty('--fill',(el.value-el.min)/(el.max-el.min)*100+'%')}
function group(tab,name,rows){
  const box=$(tab),h=document.createElement('h3');h.textContent=name;box.append(h);
  for(const [key,title,min,max,step=.01] of rows){
    const el=document.createElement('label');
    el.innerHTML='<span class="label"><span>'+title+'</span><output for="'+key+'"></output></span>'+
      '<input type="range" aria-label="'+title+'" id="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'">';
    box.append(el);
    const input=$(key),out=el.querySelector('output');
    function update(){
      opts[key]=+input.value;
      out.textContent=step===1?input.value:key==='speed'?opts.speed.toFixed(2)+'×':Math.round(opts[key]*100)+'%';
      
      fill(input);dirty=true;
    }
    input.oninput=update;
    const reset=()=>{input.value=Figure.defaults[key];update()};
    input.ondblclick=reset;controls.push(reset);reset();
  }
}
group('anatomy','Gait & motion',[
 ['speed','Walking pace',.25,1.65,.05],['swing','Trunk swing',0,1.23],['lift','Trunk lift',0,1.1],['ears','Ear flap',0,1.5]
]);
group('anatomy','Anatomy',[['tusks','Tusk length',.55,1.26],['skin','Skin relief',0,1.65]]);
group('light','Sun & materials',[
 ['sun','Sunlight',0,1.6],['scatter','Subsurface scattering',0,1.8]
]);
group('light','Lens & colour',[
 ['aperture','Depth of field',0,1.8],['glow','Highlight glow',0,1.65],['contact','Contact shadows',0,1.6],['exposure','Exposure',.58,1.46]
]);
group('scene','Atmosphere',[['mist','Mist density',0,1.65],['shaft','Sun shafts',0,2]]);
group('scene','Ground & foliage',[['relief','Terrain height',0,1.5],['breeze','Breeze',0,1.75]]);
$('scene').insertAdjacentHTML('beforeend','<p>Set terrain height to zero for a flat trail. The elephant’s feet follow the slope as it walks.</p>');
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{
  for(const t of document.querySelectorAll('[data-tab]')){
    t.classList.toggle('on',b===t);$(t.dataset.tab).hidden=t!==b;
  }
};
function camera(i){
  mode=i;
  pitch=[-.045,-.033,.016,-.045,-.045][i];
  yaw=[.32,0,1.37,.32,.374][i];
  panZ=[0,0,0,.94,.885][i];
  panX=[0,0,0,-.45,-.314][i];
  zoom=[1,1.04,1.16,2.35,2.8][i];
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',+b.dataset.view===mode));
  setZoom(zoom);
}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>camera(+b.dataset.view);
function setZoom(z){zoom=clamp(z,.75,5.2);$('zoom').textContent=Math.round(100*zoom)+'%';dirty=true}
$('less').onclick=()=>setZoom(zoom/1.2);$('more').onclick=()=>setZoom(zoom*1.2);
canvas.onwheel=e=>{e.preventDefault();setZoom(zoom*Math.exp(-.001*e.deltaY))};
canvas.ondblclick=()=>{if(stage.classList.contains('wide'))stage.classList.remove('wide');else camera(0)};
let drag=null;
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,move:e.shiftKey||e.button===2};
};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointermove=e=>{
  if(!drag)return;
  const dx=(e.clientX-drag.x)/canvas.clientWidth,dy=(e.clientY-drag.y)/canvas.clientHeight;
  drag.x=e.clientX;drag.y=e.clientY;
  if(drag.move){
    panX=clamp(panX-dx*10/zoom,-3,3);
    panZ=clamp(panZ+dy*6/zoom,-1,1.58);
  }else{
    yaw=clamp(yaw-dx*2.7,-1.53,1.53);pitch=clamp(pitch+dy*.91,-.093,.35);
  }
  dirty=true;
};
canvas.onlostpointercapture=canvas.onpointercancel=()=>drag=null;
async function fullscreen(){
  if(document.fullscreenElement)return document.exitFullscreen();
  if(stage.classList.contains('wide'))return stage.classList.remove('wide');
  try{await stage.requestFullscreen()}catch{stage.classList.add('wide')}
}
$('full').onclick=fullscreen;
function play(v){
  playing=v;last=stamp=frames=0;$('play').setAttribute('aria-label',v?'Pause':'Play');
  $('play').querySelector('use').setAttribute('href',v?'#pauseIcon':'#playIcon');
  $('state').textContent=v?'Live':'Paused';$('state').parentNode.classList.toggle('paused',!v);
  $('rate').textContent='';dirty=true;
}
$('play').onclick=()=>play(!playing);
$('restart').onclick=()=>{time=0;dirty=true};
$('seek').oninput=()=>{time=+$('seek').value;dirty=true};
$('quality').onchange=()=>{width=+$('quality').value||startWidth;stamp=frames=0;dirty=true};
$('reset').onclick=()=>{
  controls.forEach(f=>f());time=0;camera(4);$('quality').value=String(startWidth);$('quality').onchange();play(true);
};
document.onkeydown=e=>{
  if($('saveBox').open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='Escape')stage.classList.remove('wide');
  if(e.target.tagName==='SELECT'||e.target.tagName==='BUTTON'&&e.code==='Space')return;
  if(e.code==='Space'){e.preventDefault();play(!playing)}
  if(e.code==='KeyF')fullscreen();
};
document.onvisibilitychange=()=>{last=stamp=frames=0};
function init(){
  program=Studio.create(canvas);
  gl=program.gl;
}
function draw(w,t){
  const level=w<=320||w<=480&&zoom<1.6?0:w<=960?1:w<=1440?2:3;
  program.draw(w,t,{...opts,level,yaw,pitch,zoom,panX,panZ});
}
function loop(now){
  if(!busy&&!$('saveBox').open&&(playing||dirty)&&!document.hidden){
    if(last&&playing)time+=Math.min(.4,(now-last)*.001)*opts.speed;
    last=now;
    draw(width,time);
    dirty=false;$('loading').hidden=true;
    if(playing){
      if(!stamp){stamp=now;frames=0}
      frames++;
      if(now-stamp>1250){
        const rate=(frames-1)*1000/(now-stamp);
        $('rate').textContent=Math.round(rate)+' fps · '+canvas.height+'p';
        if(+$('quality').value===0){
          if(rate<22)width=Math.max(320,width-160);
          if(rate>48)width=Math.min(960,width+160);
        }
        stamp=now;frames=1;
      }
    }
    $('seek').max=60*(1+Math.floor(time/60));$('seek').value=time;fill($('seek'));
    $('clock').textContent=String(Math.floor(time/60)).padStart(2,'0')+':'+(Math.floor(time*10)%600/10).toFixed(1).padStart(4,'0');
  }
  requestAnimationFrame(loop);
}
const dialog=$('saveBox'),bar=$('bar');
let cancel=false,remain;
$('export').onclick=()=>{
  $('message').textContent='';$('again').hidden=true;dialog.showModal();
};
dialog.onclose=()=>{last=stamp=frames=0;dirty=true};
$('format').onchange=()=>{
  const png=$('format').value==='png';
  for(const el of dialog.querySelectorAll('.video'))el.hidden=png;
  $('save').textContent='Render '+$('format').value.toUpperCase();
  $('message').textContent='';$('again').hidden=true;
  $('note').textContent=png?'Saves the current view without controls.':'Renders each frame at the selected speed. Video encoding requires a compatible WebCodecs browser.';
};
function saveFile(blob,type){
  if(!blob)throw Error('This browser could not encode the image.');
  if(remain)URL.revokeObjectURL(remain);
  const a=$('again');a.href=remain=URL.createObjectURL(blob);a.download='ElephantShader-v4-'+time.toFixed(2)+'.'+type;
  a.hidden=false;a.click();$('message').textContent='Saved · '+(blob.size/1048576).toFixed(2)+' MB';
}
function check(){
  if(cancel)throw Error('Cancelled.');
  if(gl.isContextLost())throw Error('Graphics context lost. Reload and reduce resolution.');
}
async function renderFrame(w,t,index,total){
  check();draw(w,t);gl.flush();
  bar.value=(index+1)/total;$('message').textContent='Rendering '+(index+1)+' / '+total;
  await sleep(0);check();
  if(gl.getError()!==gl.NO_ERROR)throw Error('GPU render error. Try a smaller frame size.');
}
async function record(w,h,type){
  if(!window.VideoEncoder||!window.VideoFrame)throw Error('This browser lacks WebCodecs. Try a recent desktop Chrome or Edge.');
  const fps=+$('fps').value,frames=Math.round(+$('seconds').value*fps),mp4=type==='mp4';
  if(!$('seconds').checkValidity()||!frames)throw Error('Choose 1 to 60 seconds.');
  const cfg={width:w,height:h,framerate:fps,bitrate:Math.min(70000000,Math.max(4500000,w*h*fps*.29))|0,
    codec:mp4?(w>1920?'avc1.640034':'avc1.64002a'):'vp09.00.51.08'};
  if(mp4)cfg.avc={format:'avc'};
  if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error('Unsupported encoder settings. Try WebM at 720p, 24 fps.');
  const lib=mp4?Mp4Muxer:WebMMuxer;
  const mux=new lib.Muxer({target:new lib.ArrayBufferTarget(),video:{codec:mp4?'avc':'V_VP9',width:w,height:h,frameRate:fps},...(mp4?{fastStart:'in-memory'}:{})});
  let err;
  const enc=new VideoEncoder({output:(data,meta)=>{try{mux.addVideoChunk(data,meta)}catch(e){err=e}},error:e=>err=e});
  try{
    enc.configure(cfg);
    for(let i=0;i<frames;i++){
      await renderFrame(w,time+i*opts.speed/fps,i,frames);
      if(err)throw err;
      const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
      try{enc.encode(frame,{keyFrame:i%(2*fps)===0})}finally{frame.close()}
      while(enc.encodeQueueSize>3){check();if(err)throw err;await sleep(8)}
    }
    await enc.flush();if(err)throw err;check();mux.finalize();
    saveFile(new Blob([mux.target.buffer],{type:'video/'+type}),type);
  }finally{if(enc.state!=='closed')enc.close()}
}
$('cancel').onclick=()=>cancel=true;
dialog.oncancel=e=>{if(busy){e.preventDefault();cancel=true}};
function state(value){
  busy=value;
  for(const el of dialog.querySelectorAll('input,select,#close'))el.disabled=value;
  bar.hidden=$('cancel').hidden=!value;$('save').hidden=value;
}
$('save').onclick=async()=>{
  if(busy||!program)return;
  state(true);cancel=false;$('again').hidden=true;bar.value=0;
  const w=+$('size').value,type=$('format').value;
  try{
    if(type==='png'){
      await renderFrame(w,time,0,1);
      const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));check();saveFile(blob,'png');
    }else await record(w,w*9/16,type);
  }catch(e){$('message').textContent=e.message}
  finally{state(false);dirty=true;last=0}
};
function error(e){$('loading').hidden=false;$('loading').textContent=e.message;console.error(e)}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();play(false);cancel=true;error(Error('Graphics context lost. Reload to restart.'))});
try{init();camera(4);play(true);requestAnimationFrame(loop)}catch(e){error(e)}
})();
