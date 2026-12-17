"use strict";

// Both entry points use identical physics, style codes and export logic.
const isEn = document.documentElement.lang === "en";
const word = (zh, en) => isEn ? en : zh;

const $ = selector => document.querySelector(selector);
const stage = $("#stage");
let photo = $("#photo");
$("#ambient").src = photo.src;
const status = $("#status");
const micButton = $("#mic");
const micLabel = $("#micLabel");
const hold = $("#hold");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Reset the launch sequence for a comparable normal-speed and slow-motion pass.
let sequence = 16121;
function unit() {
  sequence=(Math.imul(sequence,1664525)+1013904223)>>>0;
  return sequence/4294967296;
}
const random = (lo,hi) => lo + unit() * (hi-lo);
const normal = () => (unit()+unit()+unit()-1.5)*2;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let canvas = $("canvas");
let width = 1024, height = 1536;
let view = {x:0, y:0, w:width, h:height};
let custom = false;
const capacity = 1960;
const stride = 12;
const data = new Float32Array(capacity * stride);
let count = 0;

// One instanced quad per flake, projected from the virtual camera onto the photo.
const finishes = [
  {name:word("直闪银", "Silver"), colors:["#f7f8ff","#c1c8ef","#97f7ff","#ffbef2","#e6d5ff","#e7e9fc"], size:1, stars:87, weight:1},
  {name:word("香槟金", "Gold"), colors:["#ffeab0","#d89945","#fff4cd","#c17b3a","#ffcf69","#eab886"], size:1.04, stars:62, weight:1.13},
  {name:word("玫瑰星", "Rose"), colors:["#ffdee9","#ff769f","#ffa4b3","#ff88c0","#ffceca","#db506c"], size:1.08, stars:13, weight:.95},
  {name:word("冰蓝", "Frost"), colors:["#b0eaff","#61adff","#78e9ff","#789dff","#9dd6ff","#acdfff"], size:.84, stars:41, weight:.78},
  {name:word("镭射", "Holo"), colors:["#a6fdeb","#ce92ff","#f990e8","#99b2ff","#b6ff82","#ffdfa2"], size:1.24, stars:26, weight:.9},
  {name:word("圣诞夜", "Noël"), colors:["#ff2244","#cc002b","#009961","#12ca95","#ffcf55","#fff2b0"], size:1.05, stars:27, weight:1.02},
  {name:word("缤纷混合", "Mix"), colors:["#ff6471","#5dda9e","#ffdd70","#8ebdff","#c68bff","#ff91e7","#faf3ff"], size:1, stars:22, weight:1}
];
let finish=5;
const mixer=$("#mixer"), tune=$("#tune"), ratio=$("#ratio"), grain=$("#grain");
const presetRatios=[22,27,31,15,34,32,35];
const mixtures=presetRatios.map(coarse=>({coarse,scale:100}));
function setFinish(index) {
  finish=index;
  const f=finishes[index], mix=mixtures[index];
  flakes.forEach((p,i)=>{
    const coarse=(i*811%capacity)<capacity*mix.coarse/100;
    const star=i%f.stars===0;
    const foil=index===6 ? (i*7%13<6) : index===1 || index===5 ? i%4!==0 : p.baseKind===2;
    p.kind=star ? 1 : foil ? 2 : 0;
    const v=Math.abs(p.spin)*.25;
    const fine=star ? 3.7+v : .75+2.05*v*v;
    const chunky=star ? 6.6+v*6.5 : 3.15+v*v*3.25;
    p.radius=(coarse ? chunky : fine)*f.size*mix.scale/100;
  });
  for (const button of $("#strip").children) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.index)===index));
  }
  $("#finishName").textContent=f.name;
  tune.setAttribute("aria-label",word("颗粒与对焦 · ", "Glitter and focus · ")+f.name);
  ratio.value=mix.coarse;
  grain.value=mix.scale;
  $("#ratioValue").textContent=mix.coarse+"%";
  $("#grainValue").textContent=(mix.scale/100).toFixed(2)+"×";
  for (const b of document.querySelectorAll("[data-ratio]")) {
    b.setAttribute("aria-pressed",String(+b.dataset.ratio===mix.coarse));
  }
  render();
}
// Lens settings belong to the shot, independent of the material being previewed.
const distanceInput=$("#focusDistance"), fieldInput=$("#depthOfField"), prismInput=$("#iridescence");
const lens={plane:1, aperture:0, prism:0};
function updateLens() {
  if(take && (!take.review || take.playing) && !recording) freezeTake();
  const distance=+distanceInput.value, field=+fieldInput.value;
  // Control focus in inverse distance, matching the perspective projection in pack().
  lens.plane=1+.30*(1-distance/100)+.14*(1-distance/100)**3;
  lens.aperture=83*(1-field/100)**1.42;
  lens.prism=+prismInput.value/100;
  const distanceText=(distance<36?word("近景", "Near"):distance<70?word("中景", "Mid"):word("远景", "Far"))+" "+distance;
  const fieldText=(field<36?word("浅", "Low"):field<70?word("中", "Mid"):word("深", "High"))+" "+field;
  $("#distanceOut").textContent=distanceText;
  $("#depthOut").textContent=fieldText;
  $("#prismOut").textContent=prismInput.value+"%";
  distanceInput.setAttribute("aria-valuetext",distanceText);
  fieldInput.setAttribute("aria-valuetext",fieldText);
  if (flakes.length) render();
}
for (const input of [distanceInput,fieldInput,prismInput]) input.addEventListener("input",updateLens);
function switchPanel(optics) {
  $("#grainsPane").hidden=optics;
  $("#lensPane").hidden=!optics;
  $("#grainsTab").setAttribute("aria-pressed",String(!optics));
  $("#lensTab").setAttribute("aria-pressed",String(optics));
}
$("#grainsTab").addEventListener("click",()=>switchPanel(false));
$("#lensTab").addEventListener("click",()=>switchPanel(true));
function toggleMixer(open) {
  if(recording && open) return;
  if(mixer.hidden===!open) return;
  const replay=$("#replay");
  if (open) $("#restoreMix").before(replay);
  else $(".modes").prepend(replay);
  mixer.hidden=!open;
  $(".materials").classList.toggle("editing",open);
  tune.setAttribute("aria-expanded", String(open));
  if(open && take && !recording) freezeTake();
  if(take) refreshTrack();
}
tune.addEventListener("click",()=>toggleMixer(mixer.hidden));
$("#done").addEventListener("click",()=>{toggleMixer(false);tune.focus({preventScroll:true});});
$("#restoreMix").addEventListener("click",()=>{
  if (!$("#lensPane").hidden) {
    for (const input of [distanceInput,fieldInput,prismInput]) input.value=input.defaultValue;
    updateLens();
    return;
  }
  mixtures[finish]={coarse:presetRatios[finish],scale:100};
  setFinish(finish);
});
for(const b of document.querySelectorAll("[data-ratio]")) {
  b.addEventListener("click",()=>{mixtures[finish].coarse=+b.dataset.ratio; setFinish(finish);});
}
for(const slider of [ratio,grain]) {
  slider.addEventListener("input",()=>{
    mixtures[finish]={coarse:+ratio.value,scale:+grain.value};
    setFinish(finish);
  });
}
document.addEventListener("pointerdown",event=>{
  if (!mixer.hidden && !event.target.closest(".materials, #track")) toggleMixer(false);
},true);

// Paint the swatches with their own seeded sequence, independent of the flight simulation.
function swatch(f,index) {
  const el=document.createElement("canvas");
  el.width=192;
  el.height=160;
  el.setAttribute("aria-hidden","true");
  const ctx=el.getContext("2d");
  let seed=1173+index*29;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  ctx.translate(96,80);
  ctx.rotate(-.45);
  ctx.globalCompositeOperation="source-over";
  for(let i=0;i<630;i++) {
    const u=rnd()*2-1, spray=i%9===0;
    const x=u*(spray ? 88:68);
    const y=(rnd()+rnd()+rnd()-1.5)*(spray?43:27)*(1-.59*u*u)-4*u*u;
    const size=(spray? .9:1.6)+rnd()**2*(i>530?8.3:5.1);
    const star=i%(f.stars+1)===0;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(rnd()*Math.PI);
    ctx.scale(1,rnd()*.65+.39);
    const sides=star?10:i%3?6:4;
    ctx.beginPath();
    for(let j=0;j<sides;j++) {
      const angle=j*Math.PI*2/sides;
      const r=star ? (j%2?.63:1.65)*size : size;
      ctx.lineTo(Math.cos(angle)*r,Math.sin(angle)*r);
    }
    ctx.closePath();
    const color=f.colors[Math.floor(rnd()*f.colors.length)];
    const facet=ctx.createLinearGradient(-size,0,size,0);
    facet.addColorStop(0,"#3c3240");
    facet.addColorStop(.28,color);
    facet.addColorStop(.7,color);
    facet.addColorStop(1,"#fffefa");
    ctx.fillStyle=facet;
    ctx.globalAlpha=.45+.55*rnd();
    ctx.fill();
    if(!spray && i%5===0) {
      ctx.fillStyle=i%15===0?"white":"#1b101e99";
      ctx.fill();
    }
    ctx.restore();
  }
  for(const [x,y,r] of [[-35,-6,14],[29,5,20],[7,-25,8]]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(.52);
    ctx.fillStyle="#fff";
    ctx.shadowColor="white";
    ctx.shadowBlur=8;
    ctx.beginPath();
    for(let k=0;k<4;k++) {
      ctx.lineTo(0,-r);
      ctx.quadraticCurveTo(.06*r,-.06*r,r,0);
      ctx.rotate(Math.PI/2);
    }
    ctx.fill();
    ctx.restore();
  }
  return el;
}
function makeStrip() {
  for(const index of [5,0,1,2,3,4,6]) {
    const f=finishes[index];
    const button=document.createElement("button");
    button.dataset.index=index;
    button.title=f.name;
    button.setAttribute("aria-label",f.name);
    button.append(swatch(f,index));
    button.addEventListener("click",()=>{
      if (index===finish) toggleMixer(mixer.hidden);
      else setFinish(index);
    });
    $("#strip").append(button);
  }
  setFinish(finish);
}

const vertexSource = `#version 300 es
precision highp float;
layout(location=0) in vec4 position;
layout(location=1) in vec4 shape;
layout(location=2) in vec4 optics;
out vec2 uv;
flat out vec4 material;
flat out vec4 light;
flat out vec2 glint;
flat out vec2 fieldPos;
flat out float sizePx;
uniform vec3 viewport;
void main() {
  vec2 v = vec2(float((gl_VertexID & 1)*2-1), float((gl_VertexID & 2)-1));
  float radius = position.z;
  float blur = position.w;
  float extent = max(radius*1.6 + blur*1.47 + 1.75, optics.x*(24.+radius*3.1));
  vec2 pixel = position.xy + extent*v;
  gl_Position = vec4(pixel * 2. / viewport.xy * vec2(1.,-1.) + vec2(-1.,1.),0.,1.);
  uv = v * extent;
  material = shape;
  light = vec4(radius,blur,optics.zw);
  glint = optics.xy;
  fieldPos = position.xy*2./viewport.xy-1.;
  sizePx = viewport.z;
}`;
const fragmentSource = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec4 material;
flat in vec4 light;
flat in vec2 glint;
flat in vec2 fieldPos;
flat in float sizePx;
uniform int finishId;
uniform float iridescence;
out vec4 frag;
const float PI = 3.14159265;
float polygon(vec2 p, float n) {
  float angle = atan(p.y,p.x) + PI;
  float slice = 2.*PI/n;
  return length(p)*cos(mod(angle,slice)-slice*.5)-cos(slice*.5);
}
float star(vec2 p) {
  float a = mod(atan(p.y,p.x)+PI, 1.25663706);
  float b = min(a,1.25663706-a);
  vec2 q = length(p)*vec2(cos(b),sin(b));
  vec2 edge = vec2(-.64,.261);
  return dot(q-vec2(1.,0.),normalize(vec2(edge.y,-edge.x)));
}
void main() {
  float theta=material.x, aspect=material.y, kind=material.z, seed=material.w;
  float radius=light.x, blur=light.y, spec=light.z, alpha=light.w;
  float c=cos(theta), s=sin(theta);
  vec2 p=mat2(c,-s,s,c)*uv;
  float aa=max(.54,.65/sizePx);
  vec2 q=p/vec2(radius,max(.36,radius*aspect));
  float edge;
  if (kind<.5) edge=polygon(q,6.);
  else if (kind<1.5) edge=star(q);
  else edge=max(abs(q.x+.22*q.y)-.91,abs(q.y)-.7);
  float f=smoothstep(.04,1.,blur/(.97+radius*.49));
  float dist=edge*radius*max(aspect,.36);
  float radial=length(uv)/(radius+blur+.01);
  float bloom=exp(-2.2*radial*radial)*spec*spec;
  float hue=seed+theta*.52+aspect*1.2;
  vec3 phase=vec3(.45,2.45,4.1);
  vec3 prism=.5+.5*cos(hue+phase+(uv.x*1.64+uv.y*1.05)/(radius+blur));
  vec3 silver=vec3(.87,.91,1.);
  vec3 tint=mix(silver,vec3(.41,.49,.79)+prism*vec3(.68,.60,.42),iridescence*(.10+.80*smoothstep(.33,.83,fract(seed*12.1))));
  float pick=fract(seed*17.29);
  if(finishId==1) tint=mix(vec3(1.,.48,.09),vec3(1.,.86,.47),pick);
  if(finishId==2) tint=mix(vec3(.99,.14,.36),vec3(1.,.71,.76),pick);
  if(finishId==3) tint=mix(vec3(.19,.42,1.),vec3(.52,.98,1.),pick);
  if(finishId==4) tint=.57+.43*cos(seed*3.7+spec*2.+vec3(0.,2.09,4.19));
  if(finishId==5) {
    tint=pick<.36 ? vec3(.96,.028,.11) : pick<.70 ? vec3(.015,.71,.38) : vec3(1.,.72,.21);
    if(kind>.5 && kind<1.5) tint=vec3(1.,.83,.32);
    tint*=.85+.26*prism;
  }
  if(finishId==6) {
    float family=floor(pick*7.);
    tint=family<1. ? vec3(1.,.18,.27) : family<2. ? vec3(.09,.82,.47) :
      family<3. ? vec3(1.,.74,.21) : family<4. ? vec3(.29,.57,1.) :
      family<5. ? vec3(.78,.34,1.) : family<6. ? vec3(1.,.42,.8) : silver;
    tint=mix(tint,prism,.14);
  }
  float bevel=1.-smoothstep(0.,aa*1.7,abs(dist));
  float facet=clamp(.53+.2*q.x-.3*q.y,.1,1.);
  float split=smoothstep(-.06,.06,q.x+.62*q.y);
  float ridge=1.-smoothstep(.0,.18,abs(q.x+.62*q.y));
  float reflection=mix(.78,1.09,facet)+.19*(split-.5)*sin(theta*3.+seed);
  vec3 foil=tint*reflection*(.18+1.24*spec)+(.14+.28*spec)*bevel;
  foil+=iridescence*prism*spec*spec*(.12+.35*bevel+.26*ridge);
  float coverage=1.-smoothstep(-aa,aa,dist);
  vec3 color=foil;
  if(f>.001) {
    // A fixed, rounded diaphragm viewed obliquely near the edge of the lens.
    float pupil=radius*.76+blur*.91;
    vec2 z=uv/pupil;
    float offAxis=min(1.,length(fieldPos));
    vec2 axis=fieldPos/(.001+length(fieldPos));
    z+=axis*dot(z,axis)*(.22*offAxis*offAxis);
    float ring=length(z);
    float aperture=mix(polygon(z,7.),ring-.94,.22);
    float stopEdge=length(z+axis*.23*offAxis)-1.06;
    float boundary=max(aperture,stopEdge);
    float width=aa/pupil+.13+.08*(1.-f);
    float disk=1.-smoothstep(-width,width,boundary);
    float rim=1.-smoothstep(0.,.09+width,abs(boundary+.09));
    // Wavelength-dependent separation at the rim, reversing across the focal plane.
    vec2 incident=vec2(cos(hue*.65),sin(hue*.65));
    float travel=dot(z,incident);
    float side=glint.y<0.?-1.:1.;
    float cut=dot(z,vec2(-incident.y,incident.x));
    // Colour fans out along one bright facet, not around the whole perimeter.
    float band=seed*.81+side*(cut*3.8+travel*1.7)+.64*spec;
    vec3 spectral=.5+.5*cos(band+phase);
    float dispersion=iridescence*min(1.,pupil/6.);
    float arc=smoothstep(.12,.94,travel);
    float bevelLight=smoothstep(.37,.43,travel-.28*abs(cut));
    float prismLight=dispersion*(.10+.29*bevelLight+.40*arc+.15*rim*arc);
    vec3 base=mix(tint,vec3(1.,.978,.958),.28+.30*spec);
    vec3 glass=mix(base,.16+spectral*1.11,prismLight);
    glass*=.74+.41*spec+.11*travel+.08*bevelLight;
    glass+=rim*arc*.22*mix(vec3(1.),spectral*1.65,dispersion);
    float edgeGlint=exp(-abs(cut)*7.)*rim*arc;
    glass+=edgeGlint*(.24+.48*spec);
    float veil=.57+.11*spec+.055*rim+.12*arc;
    color=mix(foil,glass,f);
    coverage=mix(coverage,disk*veil,f);
  }
  float rays=0.;
  if(glint.x>.001) {
    // Two narrow diffraction spikes, fixed to the lens rather than the tumbling flake.
    vec2 a=abs(mat2(.977,-.213,.213,.977)*uv);
    float reach=glint.x*(24.+radius*3.1);
    float taper=max(0.,1.-max(a.x,a.y)/reach);
    float edgeWidth=.6+aa*.56+taper*taper*1.75;
    rays=glint.x*pow(taper,1.35)*exp(-min(a.x,a.y)/edgeWidth);
    rays+=.22*glint.x*exp(-length(uv)*.13);
  }
  float shine=clamp(rays*2.25,0.,1.);
  color=mix(color+bloom*(.43-.28*f),vec3(1.38,1.36,1.4),shine);
  float opacity=clamp(coverage*.95+bloom*(.23-.14*f)+shine,0.,1.)*alpha;
  // Front highlights can exceed diffuse white, with a gentler rim behind focus.
  float peak=1.06+.34*smoothstep(.015,.19,glint.y);
  frag=vec4(min(color,vec3(peak))*opacity,opacity);
}`;

function gpuPainter(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const tone=gl.getUniformLocation(program,"finishId");
  const spectrum=gl.getUniformLocation(program,"iridescence");
  const viewport = gl.getUniformLocation(program, "viewport");
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
  for (let i=0; i<3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,4,gl.FLOAT,false,stride*4,i*16);
    gl.vertexAttribDivisor(i,1);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  return () => {
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform3f(viewport,view.w,view.h,canvas.width/view.w);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,count*stride);
    gl.uniform1i(tone,finish);
    gl.uniform1f(spectrum,lens.prism);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
  };
}

// Use the same flight and reflection data if the device has no WebGL 2 context.
function canvasPainter() {
  const pen = canvas.getContext("2d");
  const shapes = [6,10,4].map((sides,kind) => {
    const path = new Path2D();
    for(let j=0;j<sides;j++) {
      const a = Math.PI*2*j/sides;
      const r = kind===1 && j%2 ? .44 : 1;
      path.lineTo(Math.cos(a)*r, Math.sin(a)*r);
    }
    path.closePath();
    return path;
  });
  return () => {
    const colors=finishes[finish].colors;
    const scale = canvas.width/view.w;
    pen.resetTransform();
    pen.clearRect(0,0,canvas.width,canvas.height);
    for (let i=0; i<count*stride; i+=stride) {
      const [x,y,r,blur,angle,aspect,kind,seed,fire,error,shine,alpha] = data.subarray(i,i+stride);
      const c=Math.cos(angle)*scale, s=Math.sin(angle)*scale;
      const spread=clamp(blur/(.97+r*.49),0,1);
      const rx=r*(1-.28*spread)+blur, ry=r*aspect*(1-spread)+(.72*r)*spread+blur;
      const base=colors[Math.floor((seed*17.29%1)*colors.length)];
      pen.setTransform(c*rx,s*rx,-s*ry,c*ry,x*scale,y*scale);
      pen.globalAlpha=alpha*(.94-.2*spread);
      pen.fillStyle=shine>.86 ? "#fff" : shine<.23 ? "#383649" : base;
      pen.fill(shapes[spread>.65 ? 0 : kind]);
      if(spread>.2 && lens.prism>.01) {
        const direction=error<0?-1:1;
        const spectrum=pen.createLinearGradient(-direction,-.4,direction,.4);
        spectrum.addColorStop(0,"#94dcff");
        spectrum.addColorStop(.3,"#cca9ff");
        spectrum.addColorStop(.54,"#ffdeed");
        spectrum.addColorStop(.75,"#ffedba");
        spectrum.addColorStop(1,"#97fff4");
        pen.fillStyle=spectrum;
        pen.globalAlpha=alpha*spread*lens.prism*.68;
        pen.fill(shapes[0]);
        pen.lineWidth=.085;
        pen.strokeStyle=spectrum;
        pen.stroke(shapes[0]);
      }
      if(fire>.05) {
        pen.setTransform(scale,0,0,scale,x*scale,y*scale);
        pen.rotate(.215);
        pen.globalAlpha=fire*alpha;
        pen.fillStyle="white";
        const length=fire*(24+r*3.1);
        pen.beginPath();
        for(let k=0;k<4;k++) {
          pen.lineTo(length,0);
          pen.quadraticCurveTo(1,1,0,length);
          pen.rotate(Math.PI/2);
        }
        pen.fill();
      }
    }
  };
}

function makePainter() {
  const gl = canvas.getContext("webgl2", { alpha:true, antialias:false, premultipliedAlpha:true });
  if (gl) {
    try {
      const draw = gpuPainter(gl);
      canvas.addEventListener("webglcontextlost", event => {
        event.preventDefault();
        useFallback();
        resize();
      }, {once:true});
      stage.dataset.renderer = "WebGL2";
      return draw;
    } catch (error) {
      console.warn(error);
      const replacement = document.createElement("canvas");
      canvas.replaceWith(replacement);
      canvas = replacement;
    }
  }
  stage.dataset.renderer = "Canvas2D";
  return canvasPainter();
}

function useFallback() {
  const replacement = document.createElement("canvas");
  canvas.replaceWith(replacement);
  canvas = replacement;
  stage.dataset.renderer = "Canvas2D";
  paint = canvasPainter();
}
let paint = makePainter();

const main = $("main");
const flakes = [];
for (let i=0;i<capacity;i++) {
  const kind = i%87===0 ? 1 : unit()<.27 ? 2 : 0;
  const radius = kind===1 ? random(7,13) : .69 + unit()**3*5.6;
  const dx = clamp(normal()*48,-125,125);
  const dy = clamp(normal()*17,-52,46);
  flakes.push({
    x:492+dx,y:911+dy+dx*.16,dx,dy,radius,kind,baseKind:kind,baseRadius:radius,
    seed:random(0,6.28), tilt:random(0,6.28), angle:random(-3,3),
    spin:random(-4,4), tumble:random(4,10)*(unit()<.5 ? -1:1),
    vx:0,vy:0,vz:0,z:0,age:0,depth:0,air:0,speed:0,
    state:"fixed", level:unit()**1.65, releaseTilt:0
  });
}

let clock=0, carry=0, quiet=0, lastFrame=0, frame=0;
let speed=1, wind=0, elapsed=0, pressing=false, automatic=0, minPress=0;

let gravity=0, keyTilt=0, gesture=null, pendingDrop=false;
let previousLayout=null, launched=0, launchIndex=0;

const launchSeed=sequence;
const density = new Float32Array(32);
const slope=()=>keyTilt || gravity;
const margin=()=> Math.min(12,width*.04,height*.04);
const withinX=x=>clamp(x,margin(),width-margin());
const withinY=y=>clamp(y,margin(),height-margin());
const cell=x=>clamp(Math.floor(x/width*density.length),0,density.length-1);

function ground(p) {
  const i=cell(p.x);
  // Distribute a crowded edge across neighbouring bins so a swipe forms a low mound.
  const local=(density[Math.max(0,i-2)]+2*density[Math.max(0,i-1)]+3*density[i]
    +2*density[Math.min(i+1,31)]+density[Math.min(i+2,31)])/9;
  const mound=5+112*(1-Math.exp(-local/240));
  return height-margin()-p.level*Math.min(height*.18,mound);
}

function place(p,x,y,state) {
  p.x=withinX(x);
  p.y=withinY(y);
  p.state=state;
  p.vx=p.vy=p.vz=p.z=p.age=p.depth=0;
  p.releaseTilt=slope();
}


function rememberLayout() {
  previousLayout=flakes.map(p=>[p.x,p.y,p.state==="fixed"]);
  sequence=launchSeed;
  clock=carry=launchIndex=0;
}
function restoreLayout() {
  if (!previousLayout) return;
  flakes.forEach((p,i)=>{
    const [x,y,fixed]=previousLayout[i];
    place(p,x,y,fixed ? "fixed" : "loose");
  });
  wind=quiet=launched=0;
}

function launch(p,force) {
  const jet=normal();
  const near=unit()>.956;
  const focused=p.state==="fixed";
  const weight=finishes[finish].weight*(.81+.14*p.level+.026*p.radius);
  const power=(.22+.91*force)/Math.sqrt(weight);
  const toCenter=(width*.5-p.x)/width;
  const axis=focused ? (p.x>width*.61 ? -1 : 1) : 0;
  const side=focused ? axis*510+p.dx*1.3 : width*toCenter*.58+100*Math.sin(clock*6);
  const lift=focused ? Math.min(690,210+height*.38) : Math.sqrt(height*1510);
  p.vx=side*power+jet*269*power+p.vx*.27;
  p.vy=-(lift+normal()*210+jet*68)*power;
  if (p.y<height*.25) p.vy*=.48;
  p.vz=near ? random(1.3,1.85) : random(-.12,.87);
  if (near) {
    p.vx*=.68;
    p.vy*=random(.31,.82);
  }
  p.air=random(.81,1.42)/weight;
  p.speed=weight*random(.86,1.18);
  p.depth=near ? 1 : 0;
  p.age=p.z=0;
  p.state="air";
  launched++;
}

// A glancing foil edge keeps more speed than a flat face hitting a layer of glitter.
function impact(p,floor) {
  if(p.state==="air" && p.vy>80) impacts++;
  const face=Math.abs(Math.cos(p.tilt+p.tumble*p.age));
  const incoming=Math.max(0,p.vy);
  const edge=1-face;
  const restitution=.13+.31*edge+.055*p.level;
  const rebound=restitution*incoming*(p.state==="air" ? 1.12 : .73);
  p.y=floor;
  p.z=p.vz=0;
  p.state="loose";
  p.depth=0;
  p.vy=rebound>54 ? -Math.min(rebound,320) : 0;
  p.vx=p.vx*(.38+.24*(1-face))+Math.sin(p.seed+p.age)*Math.min(85,incoming*.12);
}

function move(p,dt) {
  p.age+=dt;
  const t=p.age;
  const face=Math.abs(Math.cos(p.tilt+t*p.tumble));
  const drag=p.air*(.48+.95*face);
  // A second puff can lift foil already drifting through the lower half of the frame.
  const plume=clamp(1.35-Math.abs(p.x/width-.5)*2,0,1)*clamp(p.y/height,0,1);
  const draft=wind*(Math.exp(-t*4.2)+plume*clamp((t-.45)*3,0,1));
  const wake=Math.sin(clock*4.3+p.y*.008)*Math.cos(p.x*.006-clock*2);
  const flutter=Math.min(1,t*2.7);
  const drift=175*Math.sin(t*5*p.speed+p.seed)+wake*330;
  p.vx+=(drift*flutter+draft*160+slope()*880-drag*p.vx)*dt;
  const fallDrag=p.vy>0 ? drag*(1+.0026*p.vy) : drag;
  p.vy+=(865*p.speed-1120*draft+flutter*145*Math.cos(p.seed+7*t)-fallDrag*p.vy)*dt;
  // Depth rises then eases back to the image plane, without respawning at an edge.
  p.vz+=(-3.85*p.z-1.93*p.vz)*dt;
  p.z=clamp(p.z+p.vz*dt,-.15,.78);
  if (p.vy>0) p.z*=Math.exp(-3*dt);
  p.x+=p.vx*dt;
  p.y+=p.vy*dt;
  const inset=margin();
  if (p.x<inset || p.x>width-inset) {
    p.x=withinX(p.x);
    p.vx*=-.16-.25*face;
  }
  if (p.y<-height*.16) {
    p.y=-height*.16;
    p.vy=Math.abs(p.vy)*.08;
  }
  const floor=ground(p);
  if (p.vy>0 && p.y>=floor) impact(p,floor);
}

function settle(p,dt) {
  const tilt=slope();
  if (p.state!=="loose") return false;
  const floor=ground(p);
  const rolling=p.y>=floor-1.2 && p.vy>=0;
  if (rolling) {
    const i=cell(p.x);
    const diff=density[Math.max(0,i-1)]-density[Math.min(31,i+1)];
    const spread=Math.sign(diff)*Math.max(0,Math.abs(diff)-19)*2.9;
    // Static friction stops small density changes from starting an endless slide.
    const drive=tilt*2030+spread;
    p.vx=(p.vx+drive*dt)*Math.exp(-4.9*dt);
    p.vx=Math.sign(p.vx)*Math.max(0,Math.abs(p.vx)-65*dt);
    if (Math.abs(p.vx)<2 && Math.abs(drive)<95) p.vx=0;
    p.vy=0;
    p.y=Math.abs(p.y-floor)<.65 ? floor : p.y+(floor-p.y)*Math.min(1,dt*20);
  } else {
    p.vy+=(1010-1.1*p.vy)*dt;
    p.vx+=(tilt*950-p.vx*1.5+65*Math.sin(p.seed+p.age*7))*dt;
    p.y+=p.vy*dt;
    if (p.y>=floor && p.vy>0) impact(p,floor);
  }
  p.x+=p.vx*dt;
  if (p.x!==withinX(p.x)) {
    p.x=withinX(p.x);
    p.vx=-p.vx*(.12+.25*p.level);
  }
  const moving=Math.abs(p.vx)>1 || Math.abs(p.y-floor)>.5 || !rolling;
  if (moving) p.age+=dt;
  return moving;
}


function pack(p,resting,alpha,px=p.x,py=p.y,z=p.z,t=p.age) {
  const perspective=1/(1-z);
  const x=view.x+width*.5+(px-width*.5)*perspective;
  const y=view.y+height*.545+(py-height*.545)*perspective;
  if (x < -160 || x>view.w+160 || y< -160 || y>view.h+160) return;
  const angle=p.angle+p.spin*t;
  const tilt=p.tilt+p.tumble*t;
  const aspect=resting ? .22+.42*Math.abs(Math.sin(p.angle)) : .09+.91*Math.abs(Math.cos(tilt));
  const incidence=.5+.5*Math.cos(tilt*2+Math.sin(angle)*1.6);
  const shine=.025+.46*incidence+.68*incidence**5;
  const radius=p.radius*(1+Math.min(1.32,Math.max(0,perspective-1.09))*1.03);
  // Signed circle of confusion. Focus and aperture never change the photo itself.
  const error=perspective-lens.plane;
  const offset=Math.max(0,Math.abs(error)-.014);
  const coc=lens.aperture*offset*(.48+.6*Math.min(1,offset*2));
  const disk=coc*coc/(coc+1.65);
  // The background consists of hundreds of fine flakes in a narrow depth range.
  // Compress the far blur circle and distribute each reflection over its area.
  const behind=error<0;
  const blur=behind ? disk/(1+disk/33) : Math.min(64,disk);
  const spread=blur/(radius+.55);
  const energy=1/(1+spread*spread*.69);
  const glint=clamp((shine-.93)/.23,0,1);
  const flash=clamp((Math.sin(p.seed*21)-.24)*1.75,0,1);
  const fire=glint*glint*(resting ? 0 : 1)*clamp((p.radius-2.35)*.44,0,1)
    *clamp(1-blur*.32,0,1)*flash;
  const reflection=behind ? .32*glint*glint*flash : .085+.50*shine*shine;
  alpha*=energy+(1-energy)*reflection*clamp(radius*.22,.12,1);
  if(behind) alpha*=1/(1+.006*blur*blur);
  if(alpha<.007) return;
  const i=count++*stride;
  data[i]=x;
  data[i+1]=y;
  data[i+2]=radius;
  data[i+3]=blur;
  data[i+4]=angle;
  data[i+5]=aspect;
  data[i+6]=p.kind;
  data[i+7]=p.seed;
  data[i+8]=fire;
  data[i+9]=error;
  data[i+10]=shine;
  data[i+11]=alpha;
}

function render() {
  count=0;
  if(take) {
    const positions=take.frames[Math.min(take.index,take.frames.length-1)];
    for(let pass=0;pass<2;pass++) {
      for(let i=0;i<capacity;i++) {
        const j=i*5, flag=positions[j+4];
        if((flag===2)!==(pass===1)) continue;
        pack(flakes[i],flag===0,1,positions[j],positions[j+1],positions[j+2],positions[j+3]);
      }
    }
    paint();
    return;
  }
  for(const p of flakes) {
    if (p.state!=="air") pack(p,p.state!=="loose" || Math.abs(p.vy)<5,1);
    else if (!p.depth) pack(p,false,1);
  }
  for(const p of flakes) {
    if (p.state==="air" && p.depth) pack(p,false,clamp((.89-p.z)*10,0,1));
  }
  paint();
}

function resize() {
  const w=stage.clientWidth, h=stage.clientHeight;
  if (!w || !h) return;
  const top=$("header").getBoundingClientRect().bottom+4;
  const bottom=opening ? h-(h<511?54:82) : $("footer").getBoundingClientRect().top-6;
  const scale=Math.min(w/width,Math.max(60,bottom-top)/height);
  const left=(w-width*scale)/2;
  const y=top+(bottom-top-height*scale)/2;
  const bounds={left:left+"px",top:y+"px",width:width*scale+"px",height:height*scale+"px"};
  Object.assign(photo.style,bounds);
  Object.assign(canvas.style,bounds);
  view={x:0,y:0,w:width,h:height};
  const resolution=clamp(scale*devicePixelRatio,.85,1.7);
  canvas.width=Math.max(1,Math.round(width*resolution));
  canvas.height=Math.max(1,Math.round(height*resolution));
  render();
}

let mode="place";
const originals={place:photo.src, edge:"city.jpg", tilt:"cat.jpg"};
const descriptions={place:word("掌心直闪样片", "A flash photo with glitter in an open palm"),edge:word("圣诞夜景样片", "City lights at Christmas"),tilt:word("猫咪样片", "A cat")};
const proof=$("#proof");
let muteUntil=0, shotID=0, shotURL="", sampleRequest=0;
let captureOpen=false;
function idleMessage() {
  if (pendingMic) return word("请允许使用麦克风", "Allow microphone access to blow");
  if (mic?.calibration) return word("正在听环境音…", "Listening for background noise…");
  if (mic) return word("对着麦克风轻吹一口气", "Blow gently into your mic");
  if (mode==="place") return word("点按放闪粉，长按抓取，划动拨散", "Tap to place · Hold to move · Swipe to scatter");
  if (mode==="edge") return word("轻点照片，让闪粉从底边扬起", "Tap to lift glitter from the bottom");
  return listening ? word("左右倾斜，轻晃扬起闪粉", "Tilt to gather · Shake to scatter") : word("左右拖动倾斜，点按轻晃", "Drag to tilt · Tap to shake");
}

// All effects use an independent output bus. No microphone or recorder connection.
const soundButton=$("#sound");
const SoundEngine=window.AudioContext || window.webkitAudioContext;
let effectsOn=!!SoundEngine, audio=null, output=null;
let impacts=0, impactSum=0, nextTinkle=0;
soundButton.hidden=!effectsOn;
// Offline-render a small stereo sound palette. Keep this random stream separate from the particles.
const soundRate=32000;
function renderCue(name,variant=0) {
  const sr=soundRate, tau=Math.PI*2;
  const seconds={opening:2.35,puff:1.12,glints:1.34,drift:1.26,land:.35,return:1.44,accent:.84}[name];
  const n=Math.ceil(seconds*sr);
  const left=new Float32Array(n),right=new Float32Array(n);
  let seed=7253+variant*983+name.charCodeAt(0)*573;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function add(i,s,p) {
    left[i]+=s*(1-p*.55);
    right[i]+=s*(1+p*.55);
  }
  // A moving band of air with irregular pressure and a rounded attack.
  function air(at,len,attack,lo,hi,sweep,amp,pan=0) {
    const start=Math.floor(at*sr), size=Math.min(n-start,Math.floor(sr*len));
    let low=0,high=0,shape=0,pressure=0;
    for(let i=0;i<size;i++) {
      const u=i/size, k=(1+sweep*u)*tau/sr;
      const v=random()*2-1;
      low+=(v-low)*(1-Math.exp(-lo*k));
      high+=(v-high)*(1-Math.exp(-hi*k));
      pressure+=(v-pressure)*.002;
      shape+=((high-low)-shape)*(1-Math.exp(-hi*k*1.3));
      const env=u<attack ? Math.sin(u/attack*1.571)**2 : (1-(u-attack)/(1-attack))**2.45;
      add(start+i,shape*amp*env*(1+pressure*4),pan*(2*u-1));
    }
  }
  // Overlapping glass resonances, with a quiet, slightly detuned second mode.
  function glass(at,hz,amp,life,pan) {
    const start=Math.round(sr*at);
    const modes=[[1,1,1],[1.003,.30,.86],[2.013,.24,.53],[2.726,.155,.4],[4.16,.073,.23],[6.29,.042,.13]];
    for(const [multiple,gain,decay] of modes) {
      if(hz*multiple>12500) continue;
      const size=Math.min(n-start,Math.ceil(life*sr*decay));
      const rad=tau*hz*multiple/sr,fall=Math.exp(-6.3/(life*sr*decay));
      const up=1/(sr*(.004+.006/multiple));
      let level=amp*gain;
      for(let i=0;i<size;i++) {
        add(start+i,Math.sin(rad*i)*level*Math.min(1,i*up),pan);
        level*=fall;
      }
    }
    air(at,.035,.08,1000,5900,-.38,amp*.35,pan);
  }
  // Short crinkles and tiny metallic contacts scattered across the stereo field.
  function foil(at,len,count,amp) {
    for(let j=0;j<count;j++) {
      const u=random(), t=at+len*u, p=random()*1.8-.9;
      const strength=amp*(.2+.8*random()**2)*(.3+.7*Math.sin(Math.PI*u));
      const f=1500+random()*3900;
      air(t,.014+.046*random(),.045,f*.55,f*1.65,-.24,strength,p);
      if(j%3===0) glass(t,f*.72,strength*.16,.045+.09*random(),p);
    }
  }
  switch(name) {
    case "opening":
      air(.01,1.18,.21,330,2200,.86,.078,.4);
      glass(.026,293.66,.062,1.72,.04);
      glass(.018,587.33,.084,2.05,-.13);
      glass(.148,880,.059,1.81,.21);
      glass(.317,1318.51,.041,1.66,-.36);
      glass(.50,1479.98,.044,1.66,.41);
      glass(.825,2349.32,.015,1.18,-.22);
      foil(.13,.82,42,.039);
      break;
    case "puff":
      air(0,.71,.17,115,555,-.50,1.04,.07);
      air(.017,.64,.17,360,1460,-.41,.32,-.11);
      air(.032,.76,.18,1100,4800,-.33,.104,.38);
      air(.128,.60,.29,330,1050,.46,.17,.31);
      foil(.09,.70,64,.050);
    case "glints":
      glass(.002,1174.66,.043,1.21,-.34);
      glass(.091,1760,.023,1.04,.35);
      glass(.293,2637.02,.010,.84,.12);
      foil(.01,.48,25,.044);
      break;
    case "drift":
      glass(0,1479.98,.024,1.12,.4);
      glass(.185,2217.46,.009,.85,-.48);
      break;
    case "land":
      foil(0,.191,10,.057);
      air(.01,.247,.24,1800,6100,-.24,.019,.38);
      if(variant%3===0) glass(.032,variant===0?2349.32:1760,.011,.28,variant===0?-.6:.58);
      break;
    case "return":
      air(0,.53,.71,420,2380,-.62,.22,-.52);
      foil(.04,.36,37,.051);
      glass(.08,1760,.022,.44,.43);
      glass(.298,1174.66,.036,.60,-.27);
      glass(.438,587.33,.056,.98,0);
      glass(.451,880,.03,.86,.09);
      break;
    case "accent":
      glass(0,1174.66,.044,.74,0);
      glass(.083,1760,.02,.6,.19);
      break;
  }
  // Short cross-channel room reflections keep each transient distinct.
  const a=Math.round(sr*.041),b=Math.round(sr*.067),c=Math.round(sr*.109);
  for(let i=0;i<n;i++) {
    if(i>=a) {left[i]+=right[i-a]*.145;right[i]+=left[i-a]*.105;}
    if(i>=b) {left[i]+=right[i-b]*.089;right[i]+=left[i-b]*.14;}
    if(i>=c) {left[i]+=left[i-c]*.14;right[i]+=right[i-c]*.11;}
    const taper=Math.min(1,(n-i)/(sr*.02));
    left[i]*=taper;
    right[i]*=taper;
  }
  return [left,right];
}

const cues=new Map();
let soundEpoch=0, openingHeard=false, landingIndex=0, nextRustle=0;
function bufferFor(name,variant=0) {
  const key=name+variant;
  if(!cues.has(key)) {
    const channels=renderCue(name,variant);
    const buffer=audio.createBuffer(2,channels[0].length,soundRate);
    for(let i=0;i<2;i++) buffer.getChannelData(i).set(channels[i]);
    cues.set(key,buffer);
  }
  return cues.get(key);
}
function prepareSound(gesture=false) {
  if (!effectsOn || document.hidden) return;
  try {
    if (!audio) audio=new SoundEngine();
    if(gesture && audio.state!=="running") audio.resume().catch(()=>{});
  } catch {
    effectsOn=false;
    soundButton.hidden=true;
  }
}
function hush(fade=.012) {
  soundEpoch++;
  impactSum=impacts=nextRustle=nextTinkle=0;
  if(!output) return;
  const old=output;
  output=null;
  old.gain.setTargetAtTime(0,audio.currentTime,fade);
  setTimeout(()=>old.disconnect(),Math.ceil(8000*fade));
}
function audible() {
  return effectsOn && audio?.state==="running" && !document.hidden && !captureOpen;
}
function cue(name,level=1,variant=0,rate=1,delay=0) {
  if(!audible() || pendingMic || mic?.calibration) return;
  // During breath recognition, avoid feeding artificial air noise back into the input.
  if(mic && (name==="puff" || name==="land")) return;
  if(!output) {
    output=audio.createGain();
    output.gain.value=.78;
    output.connect(audio.destination);
  }
  const src=audio.createBufferSource(), gain=audio.createGain();
  src.buffer=bufferFor(name,variant);
  src.playbackRate.value=rate;
  gain.gain.value=level*(mic ? .4:1);
  src.connect(gain);
  gain.connect(output);
  src.onended=()=>{ src.disconnect();gain.disconnect(); };
  src.start(audio.currentTime+delay);
}
// Replay only the cues crossing the visible playhead. Precomputation and scrubbing are silent.
function flightSound(from,to,hits) {
  if(to<=from || !audible()) return;
  if(opening && !openingHeard && to<.4) {
    openingHeard=true;
    cue("opening");
    cue("puff",.82,0,1.05,.04);
  } else if(!opening) {
    if(from<.045 && to>=.045) cue("puff",.92);
    if(from<.32 && to>=.32) cue("glints");
  }
  if(from<.82 && to>=.82) cue("drift",opening ? .76 : .92);
  impactSum+=hits;
  const now=audio.currentTime;
  if(impactSum<3 || now<nextRustle) return;
  const weight=Math.min(1,Math.sqrt(impactSum/64));
  const tinkle=now>=nextTinkle && impactSum>20;
  const variant=tinkle ? (landingIndex%2 ? 3:0) : [1,4,2,5][landingIndex%4];
  cue("land",weight,variant,.91+Math.random()*.21);
  if(tinkle) nextTinkle=now+.62+Math.random()*.35;
  landingIndex++;
  nextRustle=now+.085+Math.random()*.096;
  impactSum=0;
}
function onGestureSound(play) {
  prepareSound(true);
  if(!audio || !effectsOn) return;
  const epoch=soundEpoch;
  if(audible()) play();
  else audio.resume().then(()=>{
    if(epoch===soundEpoch && audible()) play();
  }).catch(()=>{});
}
function gatherSound() {
  hush(.035);
  onGestureSound(()=>{
    if(!returnPose) return;
    // If autoplay was blocked, use the opening motif as the resolution of the first tap.
    if(!openingHeard) {
      cue("return",.68);
      cue("opening",.68,0,1.12,.39);
      openingHeard=true;
    } else cue("return");
  });
}
for(const event of ["pointerdown","keydown","touchend"]) {
  document.addEventListener(event,()=>prepareSound(true),{capture:true,passive:true});
}
soundButton.addEventListener("click",()=>{
  effectsOn=!effectsOn;
  soundButton.setAttribute("aria-pressed",String(effectsOn));
  soundButton.title=effectsOn?word("关闭音效", "Mute sounds"):word("开启音效", "Unmute sounds");
  soundButton.setAttribute("aria-label",soundButton.title);
  if(effectsOn) {
    onGestureSound(()=>cue("accent"));
  } else hush();
});

// Retain poses, not rendered images. Each frame can be relit with the current lens.
const timeline=$("#track"), seek=$("#seek"), transport=$("#transport");
const frameRate=30, lastIndex=frameRate*6;
let take=null;
function pose() {
  const points=new Float32Array(capacity*5);
  let j=0;
  for(const p of flakes) {
    points[j++]=p.x;
    points[j++]=p.y;
    points[j++]=p.z;
    points[j++]=p.age;
    points[j++]=p.state==="air" ? (p.depth ? 2:1) : p.state==="loose" && Math.abs(p.vy)>=5 ? 1:0;
  }
  return points;
}
function refreshTrack() {
  const t=take;
  timeline.hidden=!t;
  $(".help").hidden=!!t;
  if(!t) return;
  const playing=!t.review || t.playing;
  const label=playing ? word("暂停", "Pause") : word("播放", "Play");
  if(transport.getAttribute("aria-label")!==label) {
    transport.setAttribute("aria-label",label);
    $("#transportIcon").setAttribute("d",playing ? "M4 3h4v14H4zm8 0h4v14h-4z" : "M5 2l13 8-13 8z");
  }
  const index=t.index;
  seek.value=index;
  seek.style.setProperty("--pos",(100*index/lastIndex)+"%");
  const seconds=(index/frameRate).toFixed(2);
  $("#playhead").textContent=seconds+"s";
  seek.setAttribute("aria-valuetext",seconds+word(" 秒，共 6 秒", " seconds of 6"));
  $("#editFrame").textContent=mixer.hidden ? word("对焦", "Focus"):word("拍照", "Shoot");
  if(!recording) shutterHint.textContent=playing ? word("轻触暂停，或拖动时间轴选帧", "Tap to pause or scrub to a frame") : word("已暂停 · 拖动选帧，调好对焦再拍照", "Paused · Scrub, focus, then shoot");
}
function startTake() {
  if(take || recording || opening) return;
  rememberLayout();
  hush();
  take={frames:[pose()],hits:[0],index:0,review:false,playing:false,phase:0,rate:.65,wait:0};
  refreshTrack();
}
function dropTake(restore=false) {
  if(!take) return;
  hush();
  take=null;
  if(restore) restoreLayout();
  speed=1;
  wind=carry=elapsed=minPress=automatic=quiet=launched=launchIndex=0;
  pressing=pendingDrop=false;
  lastFrame=0;
  refreshTrack();
  shutterHint.textContent=shutterText;
}
function keepFrame() {
  take.frames.push(pose());
  take.hits.push(impacts);
  if(!take.review) {
    take.index=take.frames.length-1;
    refreshTrack();
  }
}
function freezeTake() {
  if(!take || recording) return;
  if(!take.review) {
    take.review=true;
    release();
    automatic=minPress=0;
    take.rate=speed<.5 ? .33:.65;
  }
  if(take.playing || take.phase!==0) hush(.055);
  take.playing=false;
  take.phase=0;
  lastFrame=0;
  refreshTrack();
  render();
  tick();
}
function advanceTake(target) {
  impacts=0;
  for(let i=0;i<3;i++) simulate(1/(3*frameRate),target);
  keepFrame();
}
function takeSounds(t,previous) {
  let hits=0;
  for(let i=previous+1;i<=t.index;i++) hits+=t.hits[i] || 0;
  flightSound(previous/frameRate,t.index/frameRate,hits);
}
function reviewTick(delta) {
  const t=take;
  // Integrate the unobserved tail in short batches; never move a paused playhead.
  const deadline=performance.now()+6;
  const start=t.frames.length;
  while(t.frames.length<=lastIndex && t.frames.length-start<12 && performance.now()<deadline) {
    advanceTake(0);
  }
  const previous=t.index;
  if(t.playing) {
    t.phase+=delta*t.rate*frameRate;
    const steps=Math.floor(t.phase);
    t.index=Math.min(lastIndex,t.index+steps);
    t.phase-=steps;
    takeSounds(t,previous);
    if(t.index===lastIndex) t.playing=false;
  }
  const filming=recording && !recording.finishing;
  if(t.index!==previous || (previous>=start && t.frames.length!==start) || filming) {
    refreshTrack();
    render();
    if(filming) recordFrame(performance.now());
  }
  if(t.playing || t.frames.length<=lastIndex || filming) tick();
  else lastFrame=0;
}
function playTake(rate,fromStart) {
  if(!take) return;
  if(!take.review) freezeTake();
  hush();
  if(fromStart || take.index===lastIndex) take.index=0;
  take.rate=rate;
  take.playing=true;
  take.phase=lastFrame=0;
  refreshTrack();
  render();
  tick();
}
transport.addEventListener("click",()=>{
  if(!take || recording) return;
  if(!take.review || take.playing) freezeTake();
  else playTake(take.rate,false);
});
seek.addEventListener("pointerdown",()=>{ if(take && !recording) freezeTake(); });
seek.addEventListener("input",()=>{
  if(!take || recording) return;
  const at=+seek.value;
  if(!take.review || take.playing) freezeTake();
  take.index=at;
  refreshTrack();
  render();
  tick();
});
$("#editFrame").addEventListener("click",()=>{
  if(!take || recording) return;
  freezeTake();
  if(mixer.hidden) {
    switchPanel(true);
    toggleMixer(true);
  } else shoot();
});
$("#retake").addEventListener("click",()=>{
  if(recording) return;
  toggleMixer(false);
  dropTake(true);
  resetBaseline();
  status.textContent=idleMessage();
  muteUntil=performance.now()+220;
  if(mic) mic.evidence=mic.voiceHold=0;
  render();
  tick();
});
// Vary elapsed simulation time, keeping flight, rotation and impacts in sync.
let opening=!reduced.matches, introTime=0, returning=0, returnPose=null;
function openingRate(time) {
  const ease=u=>u*u*(3-2*u);
  const slow=ease(clamp((time-.34)/.28,0,1));
  const recover=ease(clamp((time-1.53)/.22,0,1));
  return 1.22-.92*slow+.70*recover;
}
const welcome=$("#welcome");
function openingTick(dt) {
  if(!photo.naturalWidth) { lastFrame=0; return; }
  if(returnPose) {
    returning=Math.min(1,returning+dt/.50);
    for(let i=0;i<capacity;i++) {
      const p=flakes[i],j=5*i;
      const u=clamp((returning-.15*p.level)/.85,0,1);
      const k=1-u*u*(3-2*u);
      const x=492+p.dx, y=911+p.dy+p.dx*.16;
      p.x=x+(returnPose[j]-x)*k+Math.sin(Math.PI*u)*p.spin*12;
      p.y=y+(returnPose[j+1]-y)*k-72*Math.sin(Math.PI*u);
      p.z=returnPose[j+2]*k;
      p.age=returnPose[j+3]*k;
    }
    if(returning>=1) {
      const old=photo.getBoundingClientRect();
      opening=false;
      returnPose=null;
      welcome.hidden=true;
      main.classList.remove("opening");
      chromePanel.inert=false;
      resetScene(true);
      const dest=photo.getBoundingClientRect();
      const transform="translate("+(old.left-dest.left)+"px,"+(old.top-dest.top)+"px) scale("+(old.width/dest.width)+")";
      for(const el of [photo,canvas]) el.animate?.([{transformOrigin:"top left",transform},{transformOrigin:"top left",transform:"none"}],{duration:320,easing:"cubic-bezier(.22,.7,.3,1)"});
      $("footer").animate?.([{opacity:0},{opacity:1}],{duration:280});
      micGuide();
      return;
    }
  } else {
    const before=clock;
    impacts=0;
    const step=dt*openingRate(introTime+dt*.5);
    introTime+=dt;
    const n=Math.ceil(step*120);
    let moving=false;
    for(let i=0;i<n;i++) moving=simulate(step/n,clock<.64 ? .94 : 0);
    flightSound(before,clock,impacts);
    if(!moving && clock>.64 && !wind) {
      render();
      lastFrame=0;
      return;
    }
  }
  render();
  tick();
}
function dismissOpening() {
  if(!opening || returnPose) return;
  returnPose=pose();
  gatherSound();
  welcome.querySelector("span").style.opacity=0;
  tick();
}
welcome.addEventListener("click",dismissOpening);
function micGuide() {
  status.textContent=word("点左上角开启麦克风，轻吹一口气", "Tap Use mic, then blow gently");
  const text=status.textContent;
  setTimeout(()=>{ if(status.textContent===text) status.textContent=idleMessage(); },5200);
}
function resetScene(keepSound=false) {
  if(!keepSound) hush();
  dropTake();
  abortClip();
  toggleMixer(false);
  cancelDemo();
  clearTimeout(gesture?.timer);
  gesture=null;
  release();
  if (captureOpen) closeShot();
  if (mic) mic.evidence=mic.voiceHold=0;
  resetBaseline();
  speed=1;
  keyTilt=wind=carry=elapsed=minPress=clock=quiet=launched=launchIndex=0;
  sequence=launchSeed;
  lastFrame=0;
  muteUntil=performance.now()+400;
  previousLayout=null;
  density.fill(0);
  pendingDrop=false;
  notice.textContent="";
  if (mode==="place") {
    const x=custom ? width*.49 : 492;
    const y=custom ? height*.68 : 911;
    for(const p of flakes) place(p,x+p.dx*spreadScale(),y+(p.dy+p.dx*.16)*spreadScale(),"fixed");
  } else {
    for (const p of flakes) {
      const anchor=mode==="tilt" ? .28 : .5;
      const deviation=mode==="tilt" ? .12 : .22;
      place(p,width*(anchor+normal()*deviation),height,"loose");
      density[cell(p.x)]++;
    }
    for(const p of flakes) p.y=ground(p);
  }
  status.textContent=idleMessage();
  resize();
  tick();
}
function spreadScale() {
  return Math.min(1,width/520,height/320);
}
async function selectMode(next) {
  const request=++sampleRequest;
  if (press || recording || next===mode) return;
  cancelDemo();
  if (!custom) {
    const example=new Image();
    example.src=originals[next];
    try { await example.decode(); }
    catch { hint(word("样片读取失败，请重试", "Couldn’t load that sample. Try again.")); return; }
    if (request!==sampleRequest || custom || captureOpen) return;
    installPhoto(example,descriptions[next]);
  }
  stopGravity();
  mode=next;
  gravityButton.hidden=mode!=="tilt";
  for (const b of document.querySelectorAll("[data-mode]")) {
    b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
  }
  resetScene();
}
function installPhoto(next,alt) {
  next.id="photo";
  next.alt=alt;
  next.draggable=false;
  photo.replaceWith(next);
  photo=next;
  $("#thumb").src=$("#ambient").src=photo.src;
  const factor=1536/Math.max(photo.naturalWidth,photo.naturalHeight);
  width=photo.naturalWidth*factor;
  height=photo.naturalHeight*factor;
}
function resetNow() {
  ++sampleRequest;
  ++importing;
  resetScene();
  hint(word("已重置闪粉", "Glitter reset"),850);
}

function tick() {
  if (!frame && !document.hidden && !captureOpen) frame=requestAnimationFrame(animate);
}

function simulate(dt,target) {
  clock+=dt;
  if (target>.05 && quiet>.19) launched=0;
  if (!take && target>.05 && !launched && !wind && !flakes.some(p=>p.state==="air")) {
    if (mode==="place" && previousLayout && flakes.every(p=>p.state==="fixed" || (p.vy===0 && Math.abs(p.vx)<2))) restoreLayout();
    rememberLayout();
  }
  wind+=(target-wind)*(1-Math.exp(-dt*(target>wind ? 27 : 12)));
  if (wind<.01 && !target) wind=0;
  if (wind>.06 && !gesture && launched<capacity-45) {
    carry+=dt*(320+wind*4250);
    let checked=0;
    while (carry>=1 && launched<capacity-45 && checked++<capacity) {
      const p=flakes[launchIndex++%capacity];
      if (p.state==="air") continue;
      launch(p,wind);
      carry--;
    }
    carry=Math.min(carry,1);
  }
  quiet=target>.05 ? 0 : quiet+dt;
  density.fill(0);
  for(const p of flakes) {
    if (p.state==="loose" && p.y>height*.75) density[cell(p.x)]++;
  }
  let moving=false, airborne=false;
  for(const p of flakes) {
    if (p.state==="air") {
      move(p,dt);
      airborne=true;
    } else if (settle(p,dt)) moving=true;
  }
  if (!airborne && quiet>.19) {
    launched=0;
    speed=1;
  }
  return moving||airborne;
}
function animate(now) {
  frame=0;
  if(captureOpen || !exchange.hidden) return;
  const realDt=lastFrame ? clamp((now-lastFrame)*.001,.001,.055) : 1/60;
  lastFrame=now;
  if(opening) { openingTick(realDt); return; }
  if(take?.review) { reviewTick(realDt); return; }
  const dt=realDt*(recording ? speed : Math.min(speed,.65));
  let target=now<muteUntil ? 0 : readBreath(now,realDt);
  if (automatic>0) {
    target=Math.max(target,.73+.26*Math.sin(Math.PI*automatic/.68));
    automatic=Math.max(0,automatic-dt);
  } else if (pressing || minPress>0) {
    elapsed+=realDt;
    target=Math.max(target,Math.min(1,.45+elapsed*1.73));
    minPress=Math.max(0,minPress-dt);
  }
  if (gesture) target=0;
  if (target>.05 && !take && !recording) startTake();
  if(take) {
    const t=take;
    const rate=recording ? 1 : Math.min(speed,.65);
    t.phase+=realDt*rate*frameRate;
    const before=t.index;
    while(t.phase>=1 && t.index<lastIndex) {
      advanceTake(target);
      t.phase--;
    }
    takeSounds(t,before);
    t.wait=target>.05?0:t.wait+realDt;
    const filming=recording && !recording.finishing;
    if(t.index!==before || filming) render();
    if(filming) recordFrame(performance.now());
    if(!recording && (t.index===lastIndex || (t.index>=21 && t.wait>.17) || t.index>=42)) {
      freezeTake();
      return;
    }
    tick();
    return;
  }
  // Small integration steps prevent hard landings at lower display frame rates.
  const before=clock;
  impacts=0;
  const steps=Math.ceil(dt*90);
  let moving=false;
  for (let i=0;i<steps;i++) moving=simulate(dt/steps,target);
  if(recording) flightSound(before,clock,impacts);
  const filming=recording && !recording.finishing;
  if (moving || pendingDrop || gesture || filming) render();
  if (filming) recordFrame(performance.now());
  pendingDrop=moving;
  if (filming || moving || mic || pressing || automatic>0 || minPress>0 || wind || gesture) tick();
  else lastFrame=0;
}

// Breath recognition adapted from the existing No Scallions microphone interaction.
// A broad band of air pressure, its duration, and the absence of a periodic pitch
// distinguish a puff from most speech and brief background sounds.
let mic = null, pendingMic = null, permissionTimer = 0;

function classifyBreath(input) {
  const { bins, wave, rate, pitch, stride } = input;
  const hz = rate / wave.length;
  let total = 0, low = 0, bass = 0, mid = 0, peak = 0;
  for (let i = Math.max(1, Math.ceil(45 / hz)); i < Math.min(bins.length, Math.ceil(4300 / hz)); i++) {
    const power = 10 ** (bins[i] / 10);
    const frequency = i * hz;
    total += power;
    if (frequency <= 650) low += power;
    if (frequency <= 320) bass += power;
    if (frequency > 650 && frequency < 2700) mid += power;
    peak = Math.max(peak, power);
  }
  if (!total) return "other";
  if (peak / total > .46) return "voice";
  const lowPressure = low / total >= .21 && bass / total >= .065;
  const filteredAir = low / total >= .075 && mid / total >= .21 && peak / total <= .15;
  if (!lowPressure && !filteredAir) return "other";

  let previous = 0;
  for (let block = 0; block <= pitch.length; block++) {
    let sum = 0;
    for (let i = 0; i < stride; i++) sum += wave[block * stride + i];
    if (block) pitch[block - 1] = sum - previous;
    previous = sum;
  }
  for (let lag = Math.round(rate / stride / 420); lag <= Math.round(rate / stride / 75) && lag < pitch.length / 2; lag++) {
    let cross = 0, front = 0, back = 0;
    for (let i = lag; i < pitch.length; i += 2) {
      const a = pitch[i], b = pitch[i - lag];
      cross += a * b;
      front += a * a;
      back += b * b;
    }
    if (front * back > 1e-10 && cross > Math.sqrt(front * back) * .60) return "voice";
  }
  return "breath";
}

function readBreath(now, dt) {
  if (!mic || mic.context.state !== "running") return 0;
  const { analyser, wave, bytes, bins, calibration } = mic;
  if (bytes) {
    analyser.getByteTimeDomainData(bytes);
    for (let i = 0; i < wave.length; i++) wave[i] = (bytes[i] - 128) / 128;
  } else {
    analyser.getFloatTimeDomainData(wave);
  }
  let sum = 0, energy = 0;
  for (const sample of wave) {
    sum += sample;
    energy += sample * sample;
  }
  const rms = Math.sqrt(Math.max(0, energy / wave.length - (sum / wave.length) ** 2));
  if (calibration && now < mic.readyAt) {
    calibration.push(rms);
    return 0;
  }
  if (calibration) {
    calibration.sort((a, b) => a - b);
    if (calibration.length) mic.floor = clamp(calibration[Math.floor(calibration.length * .28)], .0011, .014);
    mic.calibration = null;
    status.textContent = idleMessage();
  }
  const threshold = .95 * Math.max(.0042, mic.floor * 1.84 + .0013);
  let signal = "other";
  if (rms > threshold) {
    analyser.getFloatFrequencyData(bins);
    signal = classifyBreath(mic);
  }
  if (signal === "voice") mic.voiceHold = .10;
  else mic.voiceHold = Math.max(0, mic.voiceHold - dt);
  if (signal !== "breath" || mic.voiceHold) {
    mic.evidence = 0;
    if (rms < threshold * 1.2) mic.floor += (rms - mic.floor) * dt * .7;
    return 0;
  }
  mic.evidence += dt;
  if (mic.evidence < .088) return 0;
  const strength = 1 - Math.exp(-(rms - threshold) / Math.max(.015, mic.floor * 2) * 1.45);
  return Math.min(1, .22 + .63 * strength + .22 * (1 - Math.exp(-mic.evidence * 1.68)));
}

function stopMic() {
  clearTimeout(permissionTimer);
  const active = mic || pendingMic;
  mic = pendingMic = null;
  if (active?.stream) for (const track of active.stream.getTracks()) track.stop();
  if (active && active.context.state !== "closed") active.context.close().catch(() => {});
  micButton.removeAttribute("aria-busy");
  micButton.setAttribute("aria-pressed", "false");
  micLabel.textContent = word("开麦吹气", "Use mic");
  micButton.title=word("开启麦克风，轻吹一口气", "Enable your mic and blow gently");
}

async function startMic() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !Audio) {
    status.textContent = word("此处无法开启麦克风，可以按住试吹", "Mic unavailable. Try Hold to blow.");
    return;
  }
  let input;
  try {
    input = { context: new Audio() };
    pendingMic = input;
    micButton.setAttribute("aria-busy", "true");
    micLabel.textContent = word("取消开启", "Cancel");
    status.textContent = word("请允许使用麦克风", "Allow microphone access to blow");
    const resumed = input.context.resume().catch(() => {});
    permissionTimer = setTimeout(() => {
      if (pendingMic !== input) return;
      stopMic();
      status.textContent = word("还在等麦克风授权，也可以按住试吹", "Waiting for permission. You can hold to blow.");
    }, 20000);
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, autoGainControl: false, noiseSuppression: false }
    });
    if (pendingMic !== input) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    input.stream = stream;
    await resumed;
    if (pendingMic !== input) return;
    if (input.context.state !== "running") await input.context.resume();
    if (pendingMic !== input) return;
    const analyser = input.context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = .12;
    input.context.createMediaStreamSource(stream).connect(analyser);
    const rate = input.context.sampleRate;
    const stride = Math.max(1, Math.round(rate / 8000));
    Object.assign(input, {
      analyser, rate, stride,
      wave: new Float32Array(analyser.fftSize),
      bytes: typeof analyser.getFloatTimeDomainData === "function" ? null : new Uint8Array(analyser.fftSize),
      bins: new Float32Array(analyser.frequencyBinCount),
      pitch: new Float32Array(Math.floor(analyser.fftSize / stride) - 1),
      floor: .0026, evidence: 0, voiceHold: 0, readyAt: performance.now() + 460, calibration: []
    });
    for (const track of stream.getAudioTracks()) track.addEventListener("ended", () => {
      if (mic !== input) return;
      stopMic();
      status.textContent = word("麦克风已断开，可以重新开启或按住试吹", "Mic disconnected. Reconnect or hold to blow.");
    });
    clearTimeout(permissionTimer);
    mic = input;
    pendingMic = null;
    micButton.removeAttribute("aria-busy");
    micButton.setAttribute("aria-pressed", "true");
    micLabel.textContent = word("关闭麦克风", "Mic off");
    micButton.title=word("关闭麦克风", "Mic off");
    status.textContent = idleMessage();
    tick();
  } catch (error) {
    if (input && pendingMic !== input) return;
    stopMic();
    status.textContent = error.name === "NotAllowedError" ? word("未获得麦克风权限，可以按住试吹", "No mic permission. Try Hold to blow.") : word("麦克风暂时连不上，可以按住试吹", "Mic unavailable. Try Hold to blow.");
  }
}

micButton.addEventListener("click", () => {
  cancelDemo();
  if (mic || pendingMic) {
    stopMic();
    status.textContent = idleMessage();
    return;
  }
  dropTake(true);
  render();
  speed=1;
  startMic();
});

const notice=$("#notice");
let noticeTimer=0;
function hint(text,duration=2300) {
  clearTimeout(noticeTimer);
  notice.textContent=text;
  noticeTimer=setTimeout(()=>{ notice.textContent=""; },duration);
}

function cancelDemo() { automatic=0; }

function play(rate) {
  if(take) {
    if(!recording) playTake(rate===1 ? .65 : rate,true);
    return;
  }
  cancelDemo();
  endGesture();
  restoreLayout();
  speed=rate;
  pressing=false;
  minPress=0;
  automatic=.68;
  if (!pendingMic) status.textContent=idleMessage();
  tick();
}

function begin() {
  if(take && recording) return;
  dropTake(true);
  cancelDemo();
  endGesture();
  speed=1;
  pressing=true;
  minPress=.23;
  elapsed=0;
  if (!pendingMic) status.textContent=idleMessage();
  tick();
}
function release() { pressing=false; }

hold.addEventListener("pointerdown",event=>{
  if (!event.isPrimary || event.button!==0) return;
  hold.setPointerCapture(event.pointerId);
  begin();
});
for(const name of ["pointerup","pointercancel","lostpointercapture"]) {
  hold.addEventListener(name,release);
}
hold.addEventListener("contextmenu",event=>event.preventDefault());
hold.addEventListener("click", event=>{
  if (event.detail===0) play(1);
});
$("#speed").addEventListener("click",()=>play(.33));
$("#replay").addEventListener("click",()=>play(1));

function point(event) {
  const rect=photo.getBoundingClientRect();
  return {x:(event.clientX-rect.left)*width/rect.width, y:(event.clientY-rect.top)*height/rect.height};
}
function placeHere(g) {
  previousLayout=null;
  for (const p of flakes) {
    place(p,g.x+p.dx*spreadScale(),g.y+(p.dy+.15*p.dx)*spreadScale(),"fixed");
  }
  pendingDrop=true;
  render();
}

function grab(g) {
  if (gesture!==g) return;
  const nearest=flakes.filter(p=>p.state!=="air")
    .sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y));
  if (!nearest.length) return;
  const range=Math.min(162,width*.22);
  g.grains=nearest.slice(0,650).filter((p,i)=>i<310 || Math.hypot(p.x-g.x,p.y-g.y)<range);
  previousLayout=null;

  dragTo(g);
  hint(word("拖到想放的位置，松手固定", "Drag, then release to place the glitter"),1300);
}
function dragTo(g) {
  for(const p of g.grains) place(p,g.x+p.dx*.74,g.y+p.dy*.85,"held");
  render();
}
function sweep(g,to) {
  const dx=to.x-g.x, dy=to.y-g.y;
  const length=Math.hypot(dx,dy);
  if (length<.1) return;
  const r=Math.min(122,width*.22);
  let pushed=false;
  for(const p of flakes) {
    if (p.state==="air") continue;
    const u=clamp(((p.x-g.x)*dx+(p.y-g.y)*dy)/(length*length),0,1);
    const ox=p.x-g.x-u*dx, oy=p.y-g.y-u*dy;
    const distance=Math.hypot(ox,oy);
    if (distance>=r) continue;
    const force=(1-distance/r)*Math.min(1,length/23);
    p.state="loose";
    p.vx=clamp(p.vx+(dx/length*600+ox/(distance+1)*680)*force,-850-320*p.level,850+320*p.level);
    p.vy=clamp(p.vy+(dy/length*670-320)*force,-650-300*p.level,400);
    p.y=withinY(p.y-10*force);
    pushed=true;
  }
  if (pushed) {

    previousLayout=null;
    pendingDrop=true;
    tick();
  }
}
function endGesture() {
  if (!gesture) return;
  clearTimeout(gesture.timer);
  for(const p of gesture.grains || []) {
    p.state="fixed";
    p.releaseTilt=slope();
  }
  if (gesture.grains) hint(word("已放好，吹一口气试试", "Ready. Give it a puff!"),1500);
  if (gesture.mode==="tilt") keyTilt=0;
  gesture=null;
  render();
  tick();
}

stage.addEventListener("contextmenu",event=>event.preventDefault());
stage.addEventListener("pointerdown",event=>{
  if (!event.isPrimary || event.button!==0 || gesture || captureOpen) return;
  const at=point(event);
  if (at.x<0 || at.y<0 || at.x>width || at.y>height || (recording && take)) return;
  dropTake(true);
  cancelDemo();
  speed=1;
  stage.setPointerCapture(event.pointerId);
  if (mode==="edge") { begin(); return; }
  gesture={...at,id:event.pointerId,mode,drag:false};
  if (mode==="place") {
    wind=carry=launched=0;
    const g=gesture;
    g.sweeping=flakes.some(p=>p.state!=="air" && Math.hypot(p.x-at.x,p.y-at.y)<Math.min(100,width*.17));
    g.timer=setTimeout(()=>grab(g),310);
  }
});
stage.addEventListener("pointermove",event=>{
  const g=gesture;
  if (!g || g.id!==event.pointerId) return;
  const at=point(event);
  const dx=at.x-g.x;
  if (!g.drag && Math.hypot(dx,at.y-g.y)<width/photo.getBoundingClientRect().width*5) return;
  g.drag=true;
  if (g.mode==="place") {
    clearTimeout(g.timer);
    if (g.sweeping && !g.grains) sweep(g,at);
    Object.assign(g,at);
    if (g.grains) dragTo(g);
    else if (!g.sweeping) placeHere(g);
  }
  else {
    previousLayout=null;
    keyTilt=clamp(dx/(width*.25),-1,1);
    tick();
  }
});
stage.addEventListener("pointerup",event=>{
  if (mode==="edge") { release(); return; }
  if (gesture?.id!==event.pointerId) return;
  if (gesture.mode==="place" && !gesture.drag && !gesture.grains) placeHere(gesture);
  const tap=gesture.mode==="tilt" && !gesture.drag;
  endGesture();
  if (tap) shake(1.15);
});
for(const name of ["lostpointercapture","pointercancel"]) {
  stage.addEventListener(name,()=>{ endGesture(); if(mode==="edge") release(); });
}

const gravityButton=$("#gravity");
let listening=false, motionRequest=0, sensorTimeout=0, gotSensor=false;
let baseline=null, lastAcceleration=null, lastShake=-Infinity;
function shake(intensity) {
  if (gesture || captureOpen || mode!=="tilt" || take?.review) return;
  cancelDemo();
  speed=1;
  previousLayout=null;
  startTake();
  for(const p of flakes) {
    if (p.state==="air") continue;
    launch(p,random(.28,.95)*intensity);
    p.vx+=normal()*180*intensity;
  }
  pendingDrop=true;
  tick();
}
function sensorReady() {
  if (gotSensor) return;
  clearTimeout(sensorTimeout);
  gotSensor=true;
  hint(word("左右倾斜聚拢闪粉，轻晃让它弹起", "Tilt to gather · Shake to scatter"));
}
function applyTilt(value) {
  if (captureOpen || take?.review || mode!=="tilt") return;
  if (!Number.isFinite(value)) return;
  sensorReady();
  if (baseline===null) baseline=value;
  const delta=clamp(value-baseline,-1,1);
  gravity=Math.abs(delta)<.075 ? 0 : delta;
  if (gravity) {

    cancelDemo();
    tick();
  }
}
function across(x,y) {
  const angle=(screen.orientation?.angle ?? window.orientation ?? 0)*Math.PI/180;
  return x*Math.cos(angle)+y*Math.sin(angle);
}
let usingAcceleration=false;
function orientationData(event) {
  if (usingAcceleration || !Number.isFinite(event.gamma) || !Number.isFinite(event.beta)) return;
  const roll=event.gamma*Math.PI/180, pitch=event.beta*Math.PI/180;
  applyTilt(across(Math.sin(roll)*Math.cos(pitch),Math.sin(pitch))/.65);
}
function motionData(event) {
  if (captureOpen || take?.review || mode!=="tilt") return;
  const a=event.accelerationIncludingGravity;
  if (!a || ![a.x,a.y,a.z].every(Number.isFinite)) return;
  sensorReady();
  if (!usingAcceleration) {
    baseline=null;
    usingAcceleration=true;
  }
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
  applyTilt((apple ? 1 : -1)*across(a.x,-a.y)/7);
  if (lastAcceleration) {
    const jump=Math.hypot(a.x-lastAcceleration.x,a.y-lastAcceleration.y,a.z-lastAcceleration.z);
    const now=performance.now();
    if (jump>5 && now-lastShake>430) {
      shake(clamp(jump/9,.7,1.45));
      lastShake=now;
    }
  }
  lastAcceleration={x:a.x,y:a.y,z:a.z};
}
function stopGravity() {
  motionRequest++;
  clearTimeout(sensorTimeout);
  window.removeEventListener("deviceorientation",orientationData);
  window.removeEventListener("devicemotion",motionData);
  listening=gotSensor=usingAcceleration=false;
  gravity=0;
  baseline=lastAcceleration=null;
  gravityButton.setAttribute("aria-pressed","false");
  gravityButton.querySelector("span").textContent=word("开启感应", "Enable tilt");
  status.textContent=idleMessage();
  gravityButton.disabled=false;
}
gravityButton.addEventListener("click",async()=>{
  if (listening) { stopGravity(); return; }
  const request=++motionRequest;
  gravityButton.disabled=true;
  const types=[window.DeviceMotionEvent,window.DeviceOrientationEvent];
  const grants=await Promise.allSettled(types.map(async type=>{
    if (!type) return false;
    return !type.requestPermission || (await type.requestPermission())==="granted";
  }));
  if (request!==motionRequest) return;
  gravityButton.disabled=false;
  const allowed=grants.map(result=>result.status==="fulfilled" && result.value);
  const fallback=matchMedia("(pointer:fine)").matches ? word("可用左右方向键倾斜，按 ↑ 轻晃", "Use ← → to tilt and ↑ to shake.") : word("仍可左右拖动、点按轻晃", "Drag to tilt or tap to shake.");
  if (!allowed.some(Boolean)) {
    hint(word("未开启设备感应，", "Tilt is off. ")+fallback,3500);
    return;
  }
  listening=true;
  gravityButton.setAttribute("aria-pressed","true");
  gravityButton.querySelector("span").textContent=word("关闭感应", "Tilt off");
  status.textContent=idleMessage();
  if (allowed[0]) window.addEventListener("devicemotion",motionData);
  if (allowed[1]) window.addEventListener("deviceorientation",orientationData);
  sensorTimeout=setTimeout(()=>{
    stopGravity();
    hint(word("没有收到传感器数据，", "No motion detected. ")+fallback,3800);
  },2200);
});
function resetBaseline() { baseline=null; gravity=0; lastAcceleration=null; }
window.addEventListener("orientationchange",resetBaseline);
screen.orientation?.addEventListener?.("change",resetBaseline);

window.addEventListener("keydown",event=>{
  if(!exchange.hidden) {
    if(event.code==="Escape") closeSheet();
    return;
  }
  if(!studio.hidden) {
    if(event.code==="Escape") closeFoil();
    return;
  }
  if (event.metaKey || event.altKey || event.ctrlKey) return;
  if(opening) {
    if(["Enter","Space","Escape"].includes(event.code)) { event.preventDefault();dismissOpening(); }
    return;
  }
  if (!mixer.hidden && event.code==="Escape") {
    toggleMixer(false);
    tune.focus({preventScroll:true});
    return;
  }
  if (event.target.matches("input[type=range]") && event.code!=="KeyC") return;
  if (event.code==="Escape" && (recording || press)) { abortClip(word("已取消录像", "Recording cancelled")); return; }
  if (captureOpen) {
    if (event.code==="Escape") closeShot();
    return;
  }
  if (event.code==="KeyC" || (event.code==="Enter" && event.target.tagName!=="BUTTON")) {
    if (!event.repeat) shoot();
    return;
  }
  if (mode!=="tilt" && event.code.startsWith("Arrow")) return;
  if (event.code==="ArrowLeft" || event.code==="ArrowRight") {
    event.preventDefault();
    cancelDemo();

    previousLayout=null;
    keyTilt=event.code==="ArrowLeft" ? -.83 : .83;
    tick();
  } else if (event.code==="ArrowUp") {
    event.preventDefault();
    if (!event.repeat) shake(1);
  } else if (event.code==="Space" && (event.target.tagName!=="BUTTON" || event.target===hold)) {
    event.preventDefault();
    if (!event.repeat) begin();
  }
});
window.addEventListener("keyup",event=>{
  if(event.code==="Space") release();
  if(event.code==="ArrowLeft" || event.code==="ArrowRight") keyTilt=0;
});
window.addEventListener("blur",()=>{release();endGesture();keyTilt=0;});
const input=$("#file");
let importing=0, imageURL="";
async function choosePhoto(file) {
  if (!file || recording || press || captureOpen || opening || !exchange.hidden) return;
  if(file.type.startsWith("video/") || /\.(mp4|m4v|mov|webm)$/i.test(file.name)){
    mountMovie(file,file.name.match(/\.(mp4|mov|webm|m4v)$/i)?.[1].toLowerCase()||"mp4");
    return;
  }
  const request=++importing;
  const url=URL.createObjectURL(file);
  let installed=false;
  try {
    const next=new Image();
    next.src=url;
    await next.decode();
    if (request!==importing || !next.naturalHeight || !next.naturalWidth) return;
    ++sampleRequest;
    const oldURL=imageURL;
    installPhoto(next,word("本机选取的照片", "Your photo"));
    imageURL=url;
    installed=true;
    if (oldURL) URL.revokeObjectURL(oldURL);
    custom=true;
    resetScene();
  } catch {
    if (request===importing) hint(word("照片打不开，请试试 JPG 或 PNG", "Couldn’t open that photo. Try JPG or PNG."));
  } finally {
    if (!installed) URL.revokeObjectURL(url);
  }
}
$("#pick").addEventListener("click",()=>{cancelDemo();input.click();});
input.addEventListener("change",()=>{
  const file=input.files[0];
  input.value="";
  choosePhoto(file);
});
main.addEventListener("dragover",event=>{
  event.preventDefault();
  $("#drop").hidden=false;
});
main.addEventListener("dragleave",event=>{
  if (!main.contains(event.relatedTarget)) $("#drop").hidden=true;
});
main.addEventListener("drop",event=>{
  event.preventDefault();
  $("#drop").hidden=true;
  choosePhoto(event.dataTransfer.files[0]);
});

function snapshot() {
  const out=document.createElement("canvas");
  const scale=Math.min(1,4096/Math.max(photo.naturalWidth,photo.naturalHeight));
  out.width=Math.max(1,Math.round(photo.naturalWidth*scale));
  out.height=Math.max(1,Math.round(photo.naturalHeight*scale));
  const pen=out.getContext("2d");
  pen.drawImage(photo,0,0,out.width,out.height);
  // Redraw in the same task so the WebGL buffer is available to drawImage.
  render();
  pen.drawImage(canvas,0,0,out.width,out.height);
  out.frozen={points:data.slice(0,count*stride),plane:lens.plane};
  return out;
}
const shutter=$("#shutter"), still=$("#still"), save=$("#save"), movie=$("#movie");
const shutterHint=$("#shutterHint"), ring=$("#progress"), chromePanel=$("#chrome");
const canRecord=!!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
// Allow two frame intervals for encoder finalisation before the 5 s limit.
const clipLimit=4930;
const shutterText=canRecord ? word("轻触拍照 · 长按录像，最长 5 秒", "Tap for photo · Hold up to 5s") : word("轻触拍照 · 此浏览器不支持录像", "Tap for photo · Video unavailable");
shutterHint.textContent=shutterText;
let press=null, recording=null;
function setBusy(value) {
  chromePanel.toggleAttribute("data-busy",value);
  for(const node of document.querySelectorAll("#pick,#getStyle,[data-mode]")) node.disabled=value;
}

// Each angle selects a real decoded frame. Keep a bounded set of local canvases for scrubbing.
let lenses=[],lengthHint=0,decoding=false,abortLens=null,resumeProof=false;
function clearLenses(){
  abortLens?.();abortLens=null;
  for(const f of lenses)f.width=f.height=1;
  lenses=[];lengthHint=0;decoding=resumeProof=false;
}
function mountMovie(blob,ext,seconds=0) {
  const id=openProof(true);
  lengthHint=seconds;
  setDownload(blob,ext);
  movie.onerror=()=>{
    if(captureOpen && shotID===id && movie.hasAttribute("src")) {
      $("#makeFoil small").textContent=word("无法解码，请换 MP4", "Try an MP4 instead");
      $("#makeFoil").disabled=true;
    }
  };
  movie.onloadeddata=()=>{if(id===shotID)$("#makeFoil").disabled=false};
  movie.src=shotURL;movie.play().catch(()=>{});
}
function lensIndex(angle){
  return Math.round(clamp(.5+.59*angle,0,1)*Math.max(0,lenses.length-1));
}
function frameText(){
  return lenses.length>1?word("左右转动切换画面  ·  ", "Tilt to change frames  ·  ")+(lensIndex(axisX)+1)+" / "+lenses.length+word(" 帧", " frames"):"";
}
async function sampleMovie(){
  if(lenses.length || movie.hidden)return;
  const id=shotID,frames=[];
  const reader=document.createElement("video");
  reader.muted=true;reader.playsInline=true;reader.preload="auto";
  const label=$("#makeFoil small");
  const valid=()=>id===shotID && captureOpen;
  decoding=true;
  $("#makeFoil").disabled=$("#send").disabled=true;
  label.textContent=word("正在读取视频…", "Reading video…");
  function waitFor(name,run){
    return new Promise((resolve,reject)=>{
      const done=ok=>{
        clearTimeout(timer);reader.removeEventListener(name,loaded);reader.removeEventListener("error",cancel);
        if(abortLens===cancel)abortLens=null;
        if(ok && valid())resolve();else reject(Error("decode"));
      };
      const loaded=()=>done(true),cancel=()=>done(false);
      const timer=setTimeout(cancel,4200);
      abortLens=cancel;reader.addEventListener(name,loaded);reader.addEventListener("error",cancel);
      try{run()}catch{cancel()}
    });
  }
  try{
    await waitFor("loadeddata",()=>{reader.src=shotURL;reader.load()});
    const duration=Number.isFinite(reader.duration) && reader.duration>0?reader.duration:lengthHint;
    if(!duration || !reader.videoWidth)throw Error("duration");
    const w=reader.videoWidth,h=reader.videoHeight;
    const scale=Math.min(1,1024/Math.max(w,h),Math.sqrt(490000/(w*h)));
    const count=clamp(Math.round(duration*14),6,25);
    for(let i=0;i<count;i++) {
      const t=Math.max(0,duration-Math.min(duration*.08,.065))*i/(count-1);
      if(i)await waitFor("seeked",()=>{reader.currentTime=t});
      if(!valid())throw Error("cancel");
      const g=foilSurface(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
      g.drawImage(reader,0,0,g.canvas.width,g.canvas.height);frames.push(g.canvas);
      label.textContent=word("提取画面 ", "Extracting frame ")+(i+1)+" / "+count;
    }
    lenses=frames;
  }finally{
    reader.removeAttribute("src");reader.load();
    if(valid()){
      $("#makeFoil").disabled=$("#send").disabled=false;decoding=false;
      label.textContent=lenses.length?word("左右倾斜 · 逐帧看", "Tilt to scrub frames"):word("读取失败 · 点击重试", "Tap to retry");
    }
  }
}

function closeShot() {
  closeSheet();
  closeFoil();clearLenses();
  movie.onloadeddata=movie.onerror=null;
  $("#foilSample").style.removeProperty("--sample");
  foilPrint=null;frozenShot=null;axisX=axisY=0;
  sharedBlob=null;
  shareBusy=false;
  $("#send").disabled=true;
  ++shotID;
  captureOpen=false;
  proof.hidden=true;
  proof.querySelector("canvas")?.replaceWith(still);
  chromePanel.inert=false;
  if(movie.hasAttribute("src")) {
    movie.pause();
    movie.removeAttribute("src");
    movie.load();
  }
  movie.hidden=true;
  still.hidden=false;
  still.removeAttribute("src");
  save.removeAttribute("href");
  if (shotURL) URL.revokeObjectURL(shotURL);
  shotURL="";
  lastFrame=0;
  muteUntil=performance.now()+240;
  shutter.focus({preventScroll:true});
  tick();
}
function openProof(video) {
  hush();
  if(take && !recording) freezeTake();
  captureOpen=true;
  cancelAnimationFrame(frame);
  frame=lastFrame=0;
  ++sampleRequest;
  ++importing;


  release();
  endGesture();
  keyTilt=0;
  notice.textContent="";
  toggleMixer(false);
  chromePanel.inert=true;
  proof.setAttribute("aria-label",video?word("视频预览", "Video preview"):word("照片预览", "Photo preview"));
  $("#makeFoil").hidden=false;
  $("#makeFoil b").textContent=video?word("制作光栅卡", "Make a lenticular card"):word("制作 3D 闪卡", "Make a 3D card");
  $("#makeFoil").setAttribute("aria-label",$("#makeFoil b").textContent);
  $("#makeFoil small").textContent=video?word("左右倾斜 · 逐帧看", "Tilt to scrub frames"):word("5 款卡面 · 5 款闪膜", "5 frames · 5 foils");
  $("#foilSample").classList.toggle("clip",video);
  $("#makeFoil").disabled=true;
  still.hidden=video;
  movie.hidden=!video;
  save.setAttribute("aria-disabled","true");
  save.textContent=word("生成中…", "Preparing…");
  proof.hidden=false;
  $("#back").focus({preventScroll:true});
  return ++shotID;
}
function setDownload(blob,ext) {
  sharedBlob=blob;
  $("#send").disabled=false;
  shotURL=URL.createObjectURL(blob);
  save.href=shotURL;
  save.download="Glint-"+Date.now()+"."+ext;
  save.removeAttribute("aria-disabled");
  save.textContent=ext==="png"?word("保存照片", "Save photo"):word("保存视频", "Save video");
}
async function shoot(picture) {
  if (captureOpen || recording || press || !photo.naturalWidth) return;
  const id=openProof(false);
  try {
    picture=picture || snapshot();
    still.replaceWith(picture);
    const png=await new Promise(resolve=>picture.toBlob(resolve,"image/png"));
    if (id!==shotID) return;
    picture.replaceWith(still);
    if (!png) throw Error("PNG export failed");
    setDownload(png,"png");
    still.src=shotURL;
    frozenShot=picture.frozen;
    $("#foilSample").style.setProperty("--sample",'url("'+shotURL+'")');
    $("#makeFoil").disabled=false;
  } catch {
    if (id!==shotID) return;
    closeShot();
    hint(word("抓拍失败，请重试", "Couldn’t capture that. Try again."));
  }
}
function recordFrame(now) {
  const r=recording;
  if (!r || r.finishing) return;
  const age=now-r.start;
  if (age>=clipLimit) { finishClip(); return; }
  if (now-r.last<30) return;
  r.last=now;
  r.pen.drawImage(r.base,0,0);
  r.pen.drawImage(canvas,0,0,r.base.width,r.base.height);
  ring.setAttribute("stroke-dashoffset",String(100-100*age/clipLimit));
  const remaining=Math.ceil((clipLimit-age)/100);
  if (remaining!==r.remaining) {
    r.remaining=remaining;
    shutterHint.textContent=word("松开结束 · 剩余 ", "Release to stop · ")+(remaining/10).toFixed(1)+word(" 秒", "s left");
  }
}
function recordingUI(on) {
  setBusy(on);
  for(const el of [transport,seek,$("#editFrame"),$("#retake")]) el.disabled=on;
  shutter.classList.toggle("recording",on);
  ring.setAttribute("stroke-dashoffset","100");
  shutterHint.textContent=on?word("松开结束 · 剩余 5.0 秒", "Release to stop · 5.0s left"):shutterText;
  shutter.setAttribute("aria-label",on?word("结束录像", "Stop recording"):word("拍下这一刻", "Capture this frame"));
}
function clearPress() {
  clearTimeout(press?.timer);
  press=null;
}
function abortClip(message) {
  clearPress();
  const r=recording;
  if (r) {
    recording=null;
    clearTimeout(r.limit);
    clearTimeout(r.timeout);
    if (r.recorder.state!=="inactive") {
      try { r.recorder.stop(); } catch {}
    }
    r.stream.getTracks().forEach(track=>track.stop());
    recordingUI(false);
    shutter.disabled=false;
  }
  if (message) hint(message,3200);
}
function finishClip() {
  const r=recording;
  if(!r || r.finishing) return;
  r.finishing=true;
  clearTimeout(r.limit);
  clearPress();
  shutter.disabled=true;
  shutterHint.textContent=word("正在生成视频…", "Preparing video…");
  r.timeout=setTimeout(()=>{
    if(recording===r) abortClip(word("视频生成超时，请重试", "Export timed out. Try again."));
  },6000);
  try { r.recorder.stop(); }
  catch { abortClip(word("录像失败，请重试", "Recording failed. Try again.")); }
}
function startClip(p) {
  if(press!==p || captureOpen || recording) return;
  p.picture=null;
  let stream;
  try {
    const base=document.createElement("canvas");
    const scale=Math.min(1,1440/Math.max(photo.naturalWidth,photo.naturalHeight));
    base.width=Math.max(2,Math.round(photo.naturalWidth*scale/2)*2);
    base.height=Math.max(2,Math.round(photo.naturalHeight*scale/2)*2);
    base.getContext("2d").drawImage(photo,0,0,base.width,base.height);
    const surface=document.createElement("canvas");
    surface.width=base.width;
    surface.height=base.height;
    const pen=surface.getContext("2d",{alpha:false});
    stream=surface.captureStream(30);
    const choices=["video/mp4;codecs=avc1.42002a","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm",""];
    let recorder;
    for(const mimeType of choices) {
      if(mimeType && !MediaRecorder.isTypeSupported(mimeType)) continue;
      try {
        recorder=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:8000000});
        recorder.start();
        break;
      } catch { recorder=null; }
    }
    if(!recorder) throw Error("No available encoder");
    const chunks=[];
    const r=recording={recorder,stream,base,pen,start:performance.now(),last:-Infinity,finishing:false};
    recorder.ondataavailable=event=>{ if(recording===r && event.data.size) chunks.push(event.data); };
    recorder.onerror=()=>{ if(recording===r) abortClip(word("当前浏览器无法录制，请换浏览器重试", "Try recording in another browser.")); };
    recorder.onstop=()=>{
      if(recording!==r) return;
      abortClip();
      if(!chunks.length) { hint(word("没有录到画面，请多按一会儿", "Hold a little longer to record.")); return; }
      const type=chunks[0].type || recorder.mimeType;
      const video=new Blob(chunks,{type});
      mountMovie(video,type.includes("mp4")?"mp4":"webm",Math.min(clipLimit,performance.now()-r.start)/1000);
    };
    r.limit=setTimeout(finishClip,clipLimit);
    recordingUI(true);
    toggleMixer(false);
    ++sampleRequest;
    ++importing;


    render();
    recordFrame(r.start);
    // A long press in review records the same trajectory from the selected frame.
    if(take?.review) playTake(1,false);
    else if (!take && !mic && !pendingMic && !gesture && !pressing && !automatic && !wind &&
        !flakes.some(p=>p.state==="air" || Math.abs(p.vy)>5 || Math.abs(p.vx)>10)) {
      if(mode==="tilt") shake(1.15);
      else play(1);
    }
    tick();
  } catch {
    stream?.getTracks().forEach(track=>track.stop());
    abortClip(word("当前浏览器无法录像，仍可点按拍照", "Recording unavailable. Tap for a photo."));
  }
}
shutter.addEventListener("contextmenu",event=>event.preventDefault());
shutter.addEventListener("pointerdown",event=>{
  if (event.button!==0 || press || captureOpen || recording || !photo.naturalWidth) return;
  shutter.setPointerCapture(event.pointerId);
  // Freeze the exact frame under the finger, before waiting to distinguish tap and hold.
  try {
    ++sampleRequest;
    ++importing;
    const p=press={pointer:event.pointerId,picture:snapshot()};
    if(canRecord) p.timer=setTimeout(()=>startClip(p),320);
  } catch { abortClip(word("抓拍失败，请重试", "Couldn’t capture that. Try again.")); }
});
shutter.addEventListener("pointerup",event=>{
  if (event.pointerId!==press?.pointer) return;
  const picture=press.picture;
  clearPress();
  if (recording) finishClip();
  else if (picture) shoot(picture);
});
for(const name of ["lostpointercapture","pointercancel"]) {
  shutter.addEventListener(name,event=>{
    if(event.pointerId!==press?.pointer) return;
    clearPress();
    if(recording) finishClip();
  });
}
shutter.addEventListener("click",event=>{ if(!event.detail) shoot(); });
$("#back").addEventListener("click",closeShot);
$("#reset").addEventListener("click",resetNow);
$("#clearShot").addEventListener("click",resetNow);
for(const button of document.querySelectorAll("[data-mode]")) {
  button.addEventListener("click",()=>selectMode(button.dataset.mode));
}

// G1 packs one finish, two grain controls and three lens controls in seven base32 digits.
const letters="0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const bases=[7,101,31,101,101,101];
function checkDigit(body,coat=0) {
  let sum=17+coat;
  for(const c of body) sum=(sum*11+letters.indexOf(c))%32;
  return letters[sum];
}
function encodeStyle(values) {
  const coat=(values[6]??0)+5*(values[7]??0);
  let n=values.slice(0,6).reduce((v,x,i)=>v*bases[i]+x,0);
  let body="";
  for(let i=0;i<7;i++) {
    body=letters[n%32]+body;
    n=Math.floor(n/32);
  }
  return "G"+letters[1+coat]+"-"+body.slice(0,4)+"-"+body.slice(4)+checkDigit(body,coat);
}
function readStyle(raw) {
  const match=raw.normalize("NFKC").toUpperCase().match(/(?:^|[^A-Z0-9])G([1-9A-HJKMNP-SIL])[\s-]*([A-Z0-9]{4})[\s-]*([A-Z0-9]{4})(?![A-Z0-9])/);
  if(!match) return null;
  const coat=letters.indexOf(match[1].replace(/[IL]/g,"1"))-1;
  if(coat<0 || coat>=25)return null;
  const s=(match[2]+match[3]).replace(/O/g,"0").replace(/[IL]/g,"1");
  const body=s.slice(0,7);
  if([...s].some(c=>!letters.includes(c)) || checkDigit(body,coat)!==s[7]) return null;
  let n=[...body].reduce((v,c)=>32*v+letters.indexOf(c),0);
  const values=[];
  for(let i=bases.length-1;i>=0;i--) {
    values[i]=n%bases[i];
    n=Math.floor(n/bases[i]);
  }
  return n===0 ? [...values,coat%5,Math.floor(coat/5)] : null;
}
function currentStyle() {
  const mix=mixtures[finish];
  return encodeStyle([finish,mix.coarse,(mix.scale-50)/5,+distanceInput.value,+fieldInput.value,+prismInput.value,film,paper]);
}
function styleDetails([id,coarse,size,distance,field,prism,coat,mount]) {
  return paperNames[mount]+word("卡 · ", " frame · ")+filmNames[coat]+word("闪膜 · ", " foil · ")+finishes[id].name+word(" · 粗闪 ", " · Chunky ")+coarse+"% · "+((50+size*5)/100).toFixed(2)+word("×\n对焦 ", "×\nFocus ")+distance+word(" · 景深 ", " · Depth ")+field+word(" · 虹彩 ", " · Iridescence ")+prism+"%";
}
function applyStyle(values) {
  film=values[6]??0;
  selectPaper(values[7]??0);
  const [id,coarse,size,distance,field,prism]=values;
  mixtures[id]={coarse,scale:50+5*size};
  distanceInput.value=distance;
  fieldInput.value=field;
  prismInput.value=prism;
  updateLens();
  setFinish(id);
}
// A card is a separate image. The QR payload never contains a photo, a user ID or a link.


const filmNames=[word("镭射", "Holo"),word("碎钻", "Diamond"),word("星砂", "Stardust"),word("五角星", "Stars"),word("极光", "Aurora")];
let film=0;
const toolTitle=word("Glint 闪粉相机", "Glint Glitter Camera");
function shareWords(code) {
  const url = new URL(location.href);
  url.search = ""; url.hash = "";
  const link = /^https?:$/.test(url.protocol) ? " "+url.href : "";
  return (isEn ? "Try my " + paperNames[paper] + " frame and " + filmNames[film] + " foil in Glint. Enter " + code + " under Style code." : "打开 Glint，点「同款码」输入 " + code + "，试试我的" + paperNames[paper] + word("卡面、", " frame, ") + filmNames[film] + word("闪膜和闪粉配方。", " foil and glitter mix.")) + link;
}
// The print stays registered to the card as reflected light changes with the viewing angle.
// An embossed diffraction layer. Cache the photograph's local contrast and
// the grooves of the film; only the angle of the light changes each frame.
function buildPrism(source){
  const w=234,h=312,n=w*h,ctx=foilSurface(w,h);
  if(source)ctx.drawImage(source,0,0,w,h);
  const img=ctx.getImageData(0,0,w,h),pixels=img.data;
  const luma=new Float32Array(n),power=new Float32Array(n),groove=new Float32Array(n);
  for(let i=0;i<n;i++)luma[i]=(pixels[4*i]*.24+pixels[4*i+1]*.62+pixels[4*i+2]*.14)/255;
  for(let i=0;i<n;i++){
    const col=i%w,row=i/w|0,x=col/w-.5,y=row/h-.5;
    const contrast=col && row?Math.abs(luma[i]-luma[i-1])+Math.abs(luma[i]-luma[i-w]):0;
    const rim=clamp(2.25*Math.hypot(x,y)-.27,0,1);
    power[i]=source?(.25+.62*rim+.23*luma[i]+Math.min(.86,contrast*2.5))*(.87+.13*Math.sin(i*277.13)):1.55;
    groove[i]=.86*x-.56*y+.53*x*x+.23*x*y-.28*y*y+.046*Math.sin(x*7+y*3);
    pixels[4*i+3]=255;
  }
  // Narrow pearl core with cool and warm first-order reflections.
  const spectrum=new Uint8ClampedArray(1024*3);
  for(let i=0;i<1024;i++){
    const p=i/1024-.5,peak=(d,width)=>Math.exp(-(((p-d)/width)**2));
    const white=peak(0,.032)*62+peak(.008,.142)*22+peak(-.19,.006)*12;
    spectrum[i*3]=white+peak(.082,.062)*56+peak(-.14,.06)*28;
    spectrum[i*3+1]=white+peak(-.062,.049)*58+peak(.14,.08)*24;
    spectrum[i*3+2]=white+peak(-.096,.096)*80+peak(.053,.038)*27;
  }
  return (g,u,v)=>{
    const travel=.28+.41*u+.29*v;
    for(let row=0,i=0;row<h;row++){
      const offset=travel+(row/h-.5)*(.31*v-.18*u);
      for(let col=0;col<w;col++,i++){
        const a=groove[i]+offset+col*(.24*u+.12*v)/w;
        const k=(a*1024&1023)*3,m=power[i],j=i*4;
        pixels[j]=m*spectrum[k];pixels[j+1]=m*spectrum[k+1];pixels[j+2]=m*spectrum[k+2];
      }
    }
    ctx.putImageData(img,0,0);
    g.drawImage(ctx.canvas,0,0,1080,1440);
  };
}
function laminate(g,id,u,v,sample=false,prism=null,exporting=false) {
  g.save();g.globalCompositeOperation="screen";
  let seed=8417;
  const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const shift=u*615+v*357;
  const edge=(x,y)=>sample?1:clamp((Math.hypot((x-540)/495,(y-610)/645)-.32)*1.55,.07,1);
  if(id===0) {
    (prism||buildPrism(null))(g,u,v);
    const sx=540+435*Math.cos(2.31+1.92*u+1.32*v),sy=670+555*Math.sin(2.31+1.92*u+1.32*v);
    g.translate(sx,sy);g.rotate(-.66+.3*v);g.scale(1,.46);
    g.fillStyle=foilRamp(g.createRadialGradient(0,0,0,0,0,382),["#fffefa83","#f6faff39","#d1b5ff11","#fff0"]);
    g.fillRect(-382,-382,764,764);
  }else if(id===1){
    // A continuous sheet of broken glass. Each shared edge separates two planes.
    const step=sample?253:176;
    const row=j=>Array.from({length:9},(_,i)=>[(i-1+roll()*.73)*step,(j+roll()*.8)*step]);
    let prev=row(-1);
    for(let j=0;j<=Math.ceil(1440/step);j++){
      const next=row(j);
      for(let i=1;i<next.length;i++) {
        const a=prev[i-1],b=prev[i],c=next[i-1],d=next[i];
        const tris=roll()<.52?[[a,b,c],[c,b,d]]:[[a,b,d],[a,d,c]];
        for(const [p,q,r] of tris) {
          const cx=(p[0]+q[0]+r[0])/3,cy=(p[1]+q[1]+r[1])/3;
          const nx=roll()*2-1,ny=roll()*2-1;
          const z=(u*.96-nx)**2+(v*.88-ny)**2;
          const spec=Math.exp(-z*4.1),stray=.5+.5*Math.sin(nx*5+ny*4+u*4+v*2.6);
          const strength=(.033+stray**4*.10+.58*spec)*edge(cx,cy);
          const tone=["#d5f3ff","#fff4fe","#e3e0ff","#fffdf3","#e2fcfa"][Math.floor(roll()*5)];
          g.globalAlpha=Math.min(.85,strength*(sample?2.2:1));
          g.fillStyle=foilRamp(g.createLinearGradient(...p,...r),[tone,"#edf7ff83","#c2d1f812"]);
          g.beginPath();g.moveTo(...p);g.lineTo(...q);g.lineTo(...r);g.closePath();g.fill();
          if(spec>.18){
            g.globalAlpha=strength*.7;g.lineWidth=1.6;g.strokeStyle="#fcffff";
            g.beginPath();g.moveTo(...p);g.lineTo(...q);g.stroke();
            if(spec>.5)flare(g,...p,36+spec*35,Math.min(.95,strength*1.8)*(exporting?clamp((spec-.5)*3,0,1):1),.09);
          }
        }
      }
      prev=next;
    }
  } else if(id===2) {
    // A plume of pinprick starlight, broken into two curved tidal bands.
    const phase=u*3.6+v*2.2;
    for(let i=0;i<1250;i++){
      const t=roll(),q=(roll()+roll()+roll()-1.5);
      const x=t*1180-48,y=(i%4?1128:325)+Math.sin(t*4.6+1.3)*217+q*(i%7?156:550);
      const e=edge(x,y),light=.5+.5*Math.cos(t*15+phase+i*.87);
      const r=(sample?2.6:1)*(.6+roll()**4*3.4);
      g.globalAlpha=e*(.21+.76*light**2);
      g.fillStyle=i%3?"#fff1ce":"#d5eaff";
      g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
      if(i%16===0 && light>.23)flare(g,x,y,r*10+14,e*light,.08);
    }
    for(const [x,y,r] of [[163,782,52],[891,276,86],[308,1146,62],[792,1003,47],[709,178,42]]){
      flare(g,x,y,r*(sample?2:1),.66+.32*Math.cos(phase+x),.09);
    }
  } else if(id===3) {
    const pitch=sample?302:169;
    for(let j=0;j*pitch<1500;j++)for(let i=0;i*pitch<1180;i++) {
      const x=(i+(j%2)*.5+.22+roll()*.12)*pitch;
      const y=(j+.18+roll()*.13)*pitch,r=pitch*(.19+roll()*.145);
      const p=(x*.78+y*.45-shift)*.009+roll();
      const light=(.5+.5*Math.cos(p))**2;
      const bright=Math.min(1,(sample?1.65:1)*edge(x,y)*(.19+.78*light));
      g.save();g.translate(x,y);g.rotate(-1.54+roll()*.7);
      g.globalAlpha=bright;
      const grad=foilRamp(g.createLinearGradient(-r,-r,r,r),["#ffaee2","#ffffc1","#afffff","#fff","#b596ff","#ffbeef"]);
      g.fillStyle=grad;g.strokeStyle=grad;g.lineWidth=Math.max(2,.085*r);g.lineJoin="round";g.beginPath();
      for(let k=0;k<10;k++){const a=Math.PI*k/5,m=k%2?r*.47:r;g.lineTo(Math.cos(a)*m,Math.sin(a)*m)}
      g.closePath();if((i+j)%3)g.fill();else g.stroke();
      g.restore();
      if(bright>.58)flare(g,x+.5*r,y-.44*r,r*.9,bright,.14);
    }
  }else{
    // Continuous curved pearlescent interference bands.
    g.translate(540,720);g.rotate(-.46+u*.19);
    for(let j=-1;j<=1;j++) {
      const y=j*860+shift*.66;
      for(let i=0;i<42;i++){
        const k=i/41;
        g.globalAlpha=(sample? .085:.037)*Math.sin(Math.PI*k);
        g.lineWidth=88;
        g.strokeStyle="hsl("+(166+157*k+u*50+j*24)+",100%,72%)";
        g.beginPath();g.moveTo(-1300,y-680+k*640);
        g.bezierCurveTo(-280,y+760+k*478+260*v,170,y-987+k*825,1300,y+224+k*600);g.stroke();
      }
    }
  }
  g.restore();
}
const paperNames=[word("冰透", "Ice"),word("银胶片", "Silver"),word("拍立得", "Instant"),word("绒金", "Gilt"),"Y2K"];
let paper=0;
const cardSans='"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
function cardLine(g,text,x,y,size,space,family=cardSans,weight="500"){
  g.save();
  g.font=weight+" "+size+"px "+family;
  const width=g.measureText(text).width;
  if(width>space)g.font=weight+" "+Math.floor(size*space/width)+"px "+family;
  g.fillText(text,x,y);g.restore();
}
function cardInscription(g,code,y,ink,max=938) {
  g.save();
  g.fillStyle=ink;g.textAlign="left";g.textBaseline="middle";
  const runs=[[word("小红书小工具 · ", "Xiaohongshu · ")+toolTitle,31,"500",cardSans],["✧",35,"400","Georgia,serif"],
    [word("同款码", "Style code"),31,"500",cardSans],[code,34,"bold","Menlo,Consolas,monospace"]];
  const font=(r,s)=>r[2]+" "+(r[1]*s).toFixed(2)+"px "+r[3];
  const gap=[18,18,13,0];
  const width=s=>runs.reduce((sum,r,i)=>{
    g.font=font(r,s);r[4]=g.measureText(r[0]).width+gap[i]*s;return sum+r[4];
  },0);
  let scale=1,total=width(scale);
  while(total>max && scale>.5){scale*=.99*max/total;total=width(scale)}
  let x=(1080-total)/2;
  for(const r of runs){g.font=font(r,scale);g.fillText(r[0],x,y);x+=r[4]}
  g.restore();
}
const windowsForPrint=[[984,1260,680],[904,1210,698],[838,1078,642],[944,1110,710],[910,1110,685]];
function ruled(g,x,y,w,h,c,n=2){g.strokeStyle=c;g.lineWidth=n;g.strokeRect(x,y,w,h)}
function textureCard(g,style){
  const palettes=[null,["#101113","#303033","#141418","#29292c"],["#484048","#696066","#343139","#201f24"],["#380717","#79182c","#550b1c","#290511"],["#9f8deb","#f1e4ff","#bca7f9","#bde3ff","#dfceff","#a083e2"]];
  g.fillStyle=foilRamp(g.createLinearGradient(0,0,880,1510),palettes[style]);g.fillRect(0,0,1080,1440);
  let s=854;
  const roll=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<12000;i++){
    g.fillStyle=i%2?"#12051123":"#fff8d91a";g.fillRect(roll()*1080,roll()*1440,1+roll()*2,style===3?6:2);
  }
}
function instantTape(g) {
  g.save();g.translate(545,76);g.rotate(-.093);
  g.fillStyle=foilRamp(g.createLinearGradient(0,-37,0,37),["#e8d8b7c4","#fff0ce8c","#ebd9b5a8"]);
  g.beginPath();g.moveTo(-152,-40);g.lineTo(152,-40);
  for(let i=0;i<=18;i++)g.lineTo(152-i%2*7,-40+i*4.5);
  for(let i=18;i>=0;i--)g.lineTo(-152+i%2*7,-40+i*4.5);
  g.fill();g.fillStyle="#fff2";for(let i=-36;i<38;i+=5)g.fillRect(-147,i,296,1);g.restore();
}
function velvetEdge(g,light=0) {
  const gold=foilRamp(g.createLinearGradient(-220+light,0,1030+light,1190),["#c19955","#ffedb6","#c79953","#fff5cc","#bb8751","#ffdda5","#c38b43"]);
  ruled(g,26,26,1028,1388,gold,3);ruled(g,37,37,1006,1366,gold,1.2);
  g.fillStyle=gold;g.strokeStyle=gold;
  for(const [x,y,dx,dy] of [[53,53,1,1],[1027,53,-1,1],[53,1387,1,-1],[1027,1387,-1,-1]]){
    g.save();g.translate(x,y);g.scale(dx,dy);
    g.lineWidth=2.5;
    for(let axis=0;axis<2;axis++){
      g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(25,37,116,15);g.stroke();
      for(let k=0;k<5;k++){
        g.beginPath();g.ellipse(22+17*k,14+Math.sin(k*.8)*7+(-1)**k*8,12,3.6,k%2?-.66:.42,0,Math.PI*2);g.fill()
      }
      g.transform(0,1,1,0,0,0);
    }
    g.beginPath();g.moveTo(40,15);g.quadraticCurveTo(42,39,64,40);g.quadraticCurveTo(41,42,40,65);
    g.quadraticCurveTo(39,42,16,40);g.quadraticCurveTo(39,39,40,15);g.fill();
    g.restore();
  }
  return gold;
}
// Cold chrome with a dark horizon reflected in the lower half.
function mercury(g,top,bottom){
  const a=g.createLinearGradient(0,top,0,bottom);
  for(const [p,color] of [[0,"#42316f"],[.11,"#dad9ff"],[.28,"#fff"],[.44,"#9bbdf7"],[.485,"#635497"],[.51,"#160d37"],[.62,"#443273"],[.82,"#b998ed"],[.94,"#fffaff"],[1,"#615796"]])a.addColorStop(p,color);
  return a;
}
function orbitalHeart(g,x,y,s,tilt){
  g.save();g.translate(x,y);g.rotate(tilt);g.scale(s,s);
  g.lineJoin="round";g.lineCap="round";
  function orbit(a,b){
    g.beginPath();g.ellipse(0,4,151,37,-.31,a,b);
    for(const [w,color] of [[13,"#351e54"],[10,mercury(g,-54,59)],[3,"#fff"]]){
      g.lineWidth=w;g.strokeStyle=color;g.stroke();
    }
  }
  orbit(Math.PI,2*Math.PI);
  const heart=new Path2D("M0 -45 C-45 -115 -126 -61 -78 4 C-53 38 -22 49 0 83 C23 48 57 36 79 4 C126 -61 44 -115 0 -45Z");
  g.save();g.shadowColor="#21033bad";g.shadowOffsetY=9*s;g.shadowBlur=12*s;
  g.strokeStyle="#473266";g.lineWidth=10;g.stroke(heart);g.restore();
  g.lineWidth=7;g.strokeStyle="#faf5ff";g.stroke(heart);g.clip(heart);
  g.fillStyle=mercury(g,-80,85);g.fillRect(-105,-85,210,180);
  for(const dx of [-44,44]){
    const a=g.createRadialGradient(dx,-47,4,dx,-27,58);
    a.addColorStop(0,"#fff");a.addColorStop(.34,"#ffe7ffec");a.addColorStop(.73,"#ab6fff44");a.addColorStop(1,"#6a28ad00");
    g.fillStyle=a;g.fillRect(-100,-80,200,170);
  }
  g.fillStyle="#fffc";g.fill(new Path2D("M-78 -35 Q-61 -81 -18 -50 Q-54 -59 -78 -19Z M12 -43 Q55 -86 79 -30 Q46 -56 12 -43Z"));
  g.lineWidth=9;g.strokeStyle="#dac2ff9e";g.stroke(heart);
  g.restore();
  g.save();g.translate(x,y);g.rotate(tilt);g.scale(s,s);
  orbit(0,Math.PI);flare(g,-113,60,37,1,.2);flare(g,60,-54,46,1,-.08);g.restore();
}
function cyberFrame(g,back){
  g.save();
  const metal=foilRamp(g.createLinearGradient(0,0,1110,1450),silver.concat(silver));
  for(const [inset,line,c] of [[11,20,metal],[24,4,"#fff"],[33,3,"#54477e"]]){
    foilRect(g,inset,inset,1080-2*inset,1440-2*inset,32-inset*.45);g.strokeStyle=c;g.lineWidth=line;g.stroke();
  }
  for(const right of [false,true]){
    g.save();if(right){g.translate(1080,0);g.scale(-1,1)}
    for(let i=0;i<15;i++){
      g.fillStyle=i%4===1?"#fff":"#46366b";g.beginPath();
      const x=65+i*13;g.moveTo(x,103);g.lineTo(x+18,66);g.lineTo(x+24,66);g.lineTo(x+6,103);g.fill();
    }
    for(let i=0;i<3;i++)bead(g,59,653+i*50,12);
    g.restore();
  }
  if(back)orbitalHeart(g,540,193,1.30,-.11);
  else {
    const label="Glint";
    g.textAlign="center";g.font='italic 900 90px "Arial Black","Helvetica Neue",sans-serif';
    g.lineJoin="round";g.strokeStyle="#372254";g.lineWidth=11;g.strokeText(label,540,109);
    g.lineWidth=5;g.strokeStyle="#fff";g.strokeText(label,540,109);
    g.fillStyle=mercury(g,43,112);g.fillText(label,540,109);
    for(const [x,y] of [[353,79],[727,79]]) {
      g.save();g.translate(x,y);g.fillStyle=mercury(g,-37,37);g.strokeStyle="#4b376a";g.lineWidth=3;
      const star=new Path2D("M0 -37 Q3 -5 42 0 Q4 4 0 37 Q-5 4 -42 0 Q-4 -5 0 -37Z");g.stroke(star);g.fill(star);g.restore();
    }
  }
  g.restore();
}
function mountArt(g,style,code,stamp,low,x,y,w,h,back=false) {
  g.save();
  if(style===0){
    g.fillStyle=foilRamp(g.createLinearGradient(0,1321,0,1440),["#282239aa","#161326e6","#625881a8"]);
    g.fillRect(36,1321,1008,85);cardInscription(g,code,1364,"#f1f4ff");g.restore();return;
  }
  const [mw,mh,cy]=windowsForPrint[style],mx=(1080-mw)/2,my=cy-mh/2;
  textureCard(g,style);
  if(style===2){
    g.save();g.fillStyle=foilRamp(g.createLinearGradient(76,48,960,1280),["#fffdf7","#efede3","#fcf9f0","#ddd9d2"]);
    g.shadowColor="#080411aa";g.shadowOffsetY=20;g.shadowBlur=31;g.fillRect(79,64,922,1310);g.restore();
    ruled(g,83,68,914,1302,"#fff9",2);
  }
  if(style===4)cyberFrame(g,back);
  if(!back){
    g.save();g.beginPath();g.rect(mx,my,mw,mh);g.clip();
    g.drawImage(low.canvas,mx-85,my-88,mw+170,mh+176);
    g.fillStyle=["","#08070f8f","#211d2a86","#39041286","#24104a90"][style];g.fillRect(mx,my,mw,mh);g.restore();
  }
  if(style===1){
    for(let j=0;j<20;j++)for(const left of [21,1015]){
      const top=95+j*62;
      g.fillStyle=foilRamp(g.createLinearGradient(left,top,left+41,top+26),["#89878e","#f3f3f4","#bcc1ca"]);
      foilRect(g,left,top,42,30,5);g.fill();
    }
    g.fillStyle="#f2eee6";g.font="bold 30px Menlo,monospace";g.fillText("▸  35 mm",91,62);
    g.textAlign="center";g.font='italic 58px "Snell Roundhand",Georgia,serif';g.fillText("Glint",539,65);
    g.textAlign="right";g.font="25px Menlo,monospace";g.fillText(stamp,986,60);
    ruled(g,mx-2,my-2,mw+4,mh+4,"#c9bdd088");
    if(!back)cardInscription(g,code,1371,"#e5e3e3");
  }else if(style===2){
    ruled(g,mx-1,my-1,mw+2,mh+2,"#3931316e",3);
    if(!back){
      g.save();g.translate(297,1261);g.rotate(-.09);
      g.fillStyle="#262438";g.font='italic 102px "Snell Roundhand",Georgia,serif';g.textAlign="center";g.fillText("Glint",0,19);
      g.translate(25,0);g.strokeStyle="#923424";g.lineWidth=4;g.beginPath();g.moveTo(153,35);
      g.bezierCurveTo(63,-18,131,-49,146,-6);g.bezierCurveTo(179,-62,201,-19,153,35);g.stroke();g.restore();
      g.fillStyle="#625753";g.textAlign="right";g.font="italic 37px Georgia,serif";g.fillText(stamp,932,1260);
      cardInscription(g,code,1320,"#49444a",816);
    }
  }else if(style===3){
    const gold=velvetEdge(g);g.fillStyle=gold;g.textAlign="center";
    if(!back){
      g.font='italic 94px "Snell Roundhand",Georgia,serif';g.fillText("Glint",540,125);
      g.font="36px Georgia,serif";g.fillText("✧",394,105);g.fillText("✧",686,105);
      ruled(g,mx-6,my-6,mw+12,mh+12,gold,3);
      cardInscription(g,code,1331,"#ffe7ae",790);
    }
  }else if(style===4&&!back){
    ruled(g,mx-7,my-7,mw+14,mh+14,"#362351",6);
    ruled(g,mx-3,my-3,mw+6,mh+6,"#fff",5);
    foilRect(g,65,1295,950,92,46);g.fillStyle="#241837";g.fill();g.strokeStyle="#fff";g.lineWidth=4;g.stroke();
    cardInscription(g,code,1341,"#faf2ff",896);
  }
  g.restore();
}
function selectPaper(n){
  paper=n;studio.dataset.paper=String(n);
  Array.from($("#faces").children).forEach((b,i)=>b.setAttribute("aria-pressed",String(i===paper)));
}
function cardTitle(){
  $("#foilTitle").textContent=lenses.length>1?word("光栅闪卡", "Lenticular card"):paperNames[paper]+word("闪卡", " card");
}
function freshPrint(){
  const source=lenses.length?lenses[Math.floor(lenses.length/2)]:movie.hidden?still:movie;
  return makePrint(source,currentStyle(),frozenShot);
}
function prepareChoice(){
  if(cardBusy || !foilPrint)return false;
  if(turn!==turnTo) {
    turn=turnTo;
    reverseSide=turn===1;
    foilLabel();foilControls();
  }
  return true;
}
function buildPapers(){
  paperNames.forEach((name,i)=>{
    const btn=document.createElement("button");btn.append(document.createElement("i"),name);
    btn.onclick=()=>{
      if(!prepareChoice())return;
      if(i!==paper){selectPaper(i);foilPrint=freshPrint();cardTitle()}
      if(reverseSide)flipFoil();else queueCard();
    };
    $("#faces").appendChild(btn);
  });
}

function setupFilms(){
  filmNames.forEach((name,id)=>{
    const b=document.createElement("button"),g=foilSurface(158,120);
    g.fillStyle=foilRamp(g.createLinearGradient(0,0,158,120),["#665976","#151831","#4a425d"]);g.fillRect(0,0,158,120);
    g.scale(158/1080,158/1080);g.translate(0,-310);
    laminate(g,id,.16,-.22,true);flare(g,260,550,110,.82,.1);
    b.append(g.canvas,name);b.setAttribute("aria-pressed",String(id===film));
    b.onclick=()=>{
      if(!prepareChoice())return;
      film=id;
      for(const tab of $("#coats").children)tab.setAttribute("aria-pressed",String(tab===b));
      foilPrint.updateCode(currentStyle());
      cardTitle();
      if(reverseSide)flipFoil();
      else if(!angleHeld && !gyroActive)entrance=performance.now();
      queueCard();
    };
    $("#coats").appendChild(b);
  });
}

// A single 3:4 print master is used for preview, export and sharing.
const printW=1080,printH=1440;
function foilSurface(w=printW,h=printH) {
  const s=document.createElement("canvas");
  s.width=w;s.height=h;
  return s.getContext("2d");
}
function foilRect(g,x,y,w,h,r) {
  g.beginPath();
  r=Math.min(r,w/2,h/2);
  g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();
}
function foilRamp(ramp,colors) {
  colors.forEach((color,i)=>ramp.addColorStop(i/(colors.length-1),color));
  return ramp;
}
const silver=["#faf9ff","#78748a","#e9faff","#fff","#a7aace","#48445a","#eeeaff","#fff","#8d849f"];
const nacre=["#c2faff","#fff","#a2b5ec","#ffd0f5","#ffedc1","#b3fff4","#a69beb","#f6e0ff","#fff"];
function flare(g,x,y,size,light=1,rot=0) {
  g.save();g.translate(x,y);g.rotate(rot);g.scale(size,size);g.globalAlpha=light;
  g.fillStyle=foilRamp(g.createRadialGradient(0,0,0,0,0,1),["#fffcfff5","#e9cfff42","#a4d9ff0c","#bcc3ff00"]);
  g.fillRect(-1,-1,2,2);
  for(let i=0;i<2;i++) {
    g.rotate(Math.PI*.5);
    g.fillStyle=foilRamp(g.createLinearGradient(-1,0,1,0),["#fff0","#fff9","#fff","#fff9","#fff0"]);
    g.beginPath();g.moveTo(-1,0);g.quadraticCurveTo(-.06,.018,0,.11);
    g.quadraticCurveTo(.06,.018,1,0);g.quadraticCurveTo(.06,-.018,0,-.11);
    g.quadraticCurveTo(-.06,-.018,-1,0);g.fill();
  }
  g.restore();
}
// Shade a domed, five-lobed pendant. A reflected studio light moves over its normals.
function charmMesh() {
  const n=206,pen=foilSurface(n,n),image=pen.createImageData(n,n),mesh=[];
  function field(x,y) {
    const r=Math.hypot(x,y),a=5*Math.atan2(x,-y);
    return .62-r+.20*Math.sin(1.44*r)**2*Math.cos(a)+.047*Math.cos(2*a)*r*r;
  }
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const x=(i-n*.5)/100,y=(j-n*.5)/100,d=field(x,y);
    if(d<0) continue;
    const dx=(d-field(x+.004,y))/.004,dy=(d-field(x,y+.004))/.004;
    const edge=.065/Math.sqrt(d+.003)+.035/(d+.027);
    const nx=x*.86+edge*dx,ny=y*.86+edge*dy,h=2/(1+nx*nx+ny*ny);
    mesh.push((j*n+i)*4,h*nx,h*ny,Math.min(1,d*160));
  }
  return (u,v)=>{
    const p=image.data;
    for(let j=0;j<mesh.length;j+=4) {
      const i=mesh[j],x=mesh[j+1]-u*.22,y=mesh[j+2]-v*.22;
      const a=y-.32*x+.22*Math.sin(x*3),b=x+.6*y;
      const band=(a+.09)*21;
      const value=136-94*Math.tanh(band)+58*Math.sin(a*8+.4)
        +182/(1+band*band)+220/(1+((b-.74)*15)**2)+130/(1+((b+.87)*18)**2);
      p[i]=value+23+24*Math.sin(4*x+2*y);
      p[i+1]=value+29+18*Math.sin(6*y);
      p[i+2]=value+49;
      p[i+3]=mesh[j+3]*255;
    }
    pen.putImageData(image,0,0);
    return pen.canvas;
  };
}
function bead(g,x,y,r) {
  g.fillStyle=foilRamp(g.createRadialGradient(x-r*.32,y-r*.43,0,x,y,r),["#fff","#f6fbff","#aaa5bf","#444054","#dbdeed"]);
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
}
function orbitLogo(g,x,y,scale) {
  g.save();g.translate(x,y);g.rotate(-.14);g.scale(scale,scale);
  g.shadowColor="#0e0926b3";g.shadowBlur=11;g.shadowOffsetY=4;
  g.font='italic 141px "Snell Roundhand","Apple Chancery","URW Chancery L",Georgia,serif';
  g.textAlign="center";g.fillStyle=foilRamp(g.createLinearGradient(-128,-70,130,30),["#ffe7f5","#fff","#c0f5ff","#fff","#f5dbff"]);
  g.fillText("Glint",0,31);
  g.shadowBlur=0;g.shadowOffsetY=0;g.strokeStyle="#fffb";g.lineWidth=2.7;
  g.beginPath();g.ellipse(0,6,182,42,-.12,-.32,3.89);g.stroke();
  flare(g,134,-54,55,1,.15);flare(g,-159,42,29,.98,.2);
  g.restore();
}
function drawBack(g,code,stamp,low) {
  const values=readStyle(code),[id,coarse,grain,focus,field,prism,coat,style]=values;
  const light=style===2 || style===4;
  const ink=["#fff8f6","#eeeeee","#332e36","#ffe3a2","#28193f"][style];
  const soft=["#d8d2e8","#c0b8ac","#63585a","#eac089","#503b73"][style];
  g.save();
  if(!style){
    g.fillStyle="#130e21d1";g.fillRect(0,0,1080,1440);orbitLogo(g,532,223,1.34);
    flare(g,190,230,58,.83);flare(g,866,152,34,.82);
  }else{
    mountArt(g,style,code,stamp,low,0,0,0,0,true);
    g.textAlign="center";g.fillStyle=ink;
    if(style===1){
      g.fillStyle="#101013";g.fillRect(92,98,896,1201);
      g.fillStyle="#ffb26c";g.font="38px Menlo,monospace";g.fillText("◀  35 mm    /    "+code.slice(0,2)+"    /    36 EXP",540,228);
      g.fillStyle=ink;g.font="italic 59px Georgia,serif";g.fillText("Film notes",540,334);
    }else if(style===2){
      instantTape(g);g.save();g.translate(540,250);g.rotate(-.055);
      g.font='italic 138px "Snell Roundhand",Georgia,serif';g.fillText("Glint",0,15);
      g.strokeStyle=ink;g.lineWidth=3;g.beginPath();g.moveTo(-148,56);g.quadraticCurveTo(0,19,165,39);g.stroke();g.restore();
      g.fillStyle="#564c4977";g.fillRect(158,1215,764,1.6);
    }else if(style===3){
      g.font='italic 150px "Snell Roundhand",Georgia,serif';g.fillText("Glint",540,294);
      g.font='42px Georgia';g.fillText("✧     ✦     ✧",540,161);
    }else{
      g.fillStyle=ink;g.font='italic 900 57px "Arial Black",sans-serif';g.fillText("Glint",540,366);
    }
  }
  g.textAlign="center";g.fillStyle=ink;g.font='500 48px "PingFang SC",system-ui';
  cardLine(g,paperNames[style]+" · "+finishes[id].name+" · "+filmNames[coat]+word("闪膜", " foil"),540,432,48,772);
  finishes[id].colors.forEach((col,i,arr)=>{
    const x=540+(i-(arr.length-1)/2)*47;
    g.save();g.translate(x,505);g.rotate(.72+i*.45);
    g.fillStyle=foilRamp(g.createLinearGradient(-13,-13,12,12),["#fff",col,col,light?"#bbb":"#fff"]);
    g.fillRect(-12,-12,24,24);g.restore();
  });
  g.strokeStyle=soft+"80";g.lineWidth=2;
  for(const y of [565,804]){g.beginPath();g.moveTo(158,y);g.lineTo(922,y);g.stroke()}
  const row = isEn ? ["Chunky", "Size", "Focus", "Depth", "Prism"] : ["粗闪", "大小", "对焦", "景深", "虹彩"];
  const nums=[coarse+"%",((50+grain*5)/100).toFixed(2)+"×",focus,field,prism+"%"];
  row.forEach((label,i)=>{
    const x=540+(i-2)*153;
    g.fillStyle=soft;g.font=isEn?'500 29px system-ui':'34px "PingFang SC",system-ui';
    g.fillText(label,x,652);
    g.fillStyle=ink;g.font='500 46px Georgia,serif';g.fillText(nums[i],x,733);
  });
  g.textAlign="left";g.fillStyle=soft;g.font='34px "PingFang SC",system-ui';g.fillText(word("闪粉同款码", "Style code"),162,928);
  g.fillStyle=ink;cardLine(g,code,158,1018,57,444,"Menlo,monospace","bold");
  g.font='30px "PingFang SC",system-ui';g.fillStyle=soft;cardLine(g,word("小红书小工具 · ", "Xiaohongshu · ")+toolTitle,163,1107,30,449);
  const qr=window.qrcode(0,"Q");qr.addData(code,"Alphanumeric");qr.make();
  const n=qr.getModuleCount(),s=10,w=(n+8)*s,x=637,y=866;
  g.fillStyle="#fff";foilRect(g,x,y,w,w,style===0?18:3);g.fill();g.fillStyle="#12101b";
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(qr.isDark(j,i))g.fillRect(x+(i+4)*s,y+(j+4)*s,s,s);
  const creditY=style===1?1252:1300;
  g.fillStyle=ink;g.font='32px "PingFang SC",system-ui';g.fillText("@辛苦了P图大师",161,creditY);
  g.textAlign="right";g.font="italic 36px Georgia,serif";g.fillText(stamp,919,creditY);
  g.restore();
}

// Reuse the shutter's frozen instance buffer, never the later state at finger-up.
function splitPrint(shot,w,h) {
  if(!shot || !shot.points.length) return [];
  const saved=data.slice(0,count*stride),oldCount=count;
  const layers=[],points=shot.points;
  const glints=[[],[],[]];
  for(let i=0;i<points.length;i+=stride) {
    const d=points[i+9]+shot.plane,k=d<1.04?0:d<1.22?1:2;
    if(points[i+3]>4 || points[i+11]<.3 || points[i+2]<2.55 || glints[k].length>=22)continue;
    glints[k].push([points[i]*w/view.w,points[i+1]*h/view.h,
      points[i+7]*71,Math.min(39,points[i+2]*4),points[i+4]]);
  }
  try {
    for(let k=0;k<3;k++) {
      count=0;
      for(let i=0;i<points.length;i+=stride) {
        const distance=points[i+9]+shot.plane;
        if((distance<1.04?0:distance<1.22?1:2)!==k) continue;
        data.set(points.subarray(i,i+stride),count++*stride);
      }
      if(!count)continue;
      const layer=foilSurface(w,h);
      paint();layer.drawImage(canvas,0,0,w,h);
      layers.push({img:layer.canvas,offset:[0,15,38][k],glints:glints[k]});
    }
  } finally {
    count=oldCount;data.set(saved);paint();
  }
  return layers;
}
function makePrint(source,code,shot) {
  const sw=source.videoWidth||source.naturalWidth||source.width;
  const sh=source.videoHeight||source.naturalHeight||source.height;
  if(!sw || !sh)throw Error(word("画面还没准备好", "Frame not ready"));
  const date=new Date(),stamp=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join(" . ");
  const [pw,ph,cy]=windowsForPrint[paper];
  const ratio=Math.min(pw/sw,ph/sh),w=Math.max(1,Math.round(sw*ratio)),h=Math.max(1,Math.round(sh*ratio));
  const x=Math.floor((1080-w)/2),y=Math.floor(cy-h/2);
  const low=foilSurface(22,30),bleed=Math.max(22/sw,30/sh);
  low.drawImage(source,(22-sw*bleed)/2,(30-sh*bleed)/2,sw*bleed,sh*bleed);
  const base=foilSurface(),reverse=foilSurface();
  base.drawImage(low.canvas,-80,-90,1240,1620);
  base.fillStyle=foilRamp(base.createLinearGradient(0,0,1080,1440),["#6252778a","#24243894","#5a4f737d","#100f2280"]);
  base.fillRect(0,0,1080,1440);reverse.drawImage(base.canvas,0,0);drawBack(reverse,code,stamp,low);
  let layers=[];
  try {layers=splitPrint(shot,w,h)} catch {layers=[]}
  const edgeRadius=paper?2:32;
  if(paper)mountArt(base,paper,code,stamp,low,x,y,w,h);
  base.save();foilRect(base,x,y,w,h,edgeRadius);base.fillStyle="#211e2c";base.shadowColor="#05020d88";base.shadowBlur=23;base.fill();
  base.shadowBlur=0;base.clip();base.drawImage(layers.length?photo:source,x,y,w,h);
  base.restore();base.strokeStyle="#fff7";base.lineWidth=2;base.stroke();
  // Fine foil inclusions are fixed to the laminate and reveal light at different angles.
  let seed=9283;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const motes=Array.from({length:520},()=>[rand()*1080,rand()*1440,rand(),rand(),rand()]);
  const star=charmMesh();
  const details=foilSurface();
  details.shadowColor="#06041fcc";details.shadowBlur=12;details.shadowOffsetY=6;
  for(let i=0;i<=16;i++) {
    const t=i/16;
    bead(details,27+126*t,33+152*t+29*Math.sin(t*Math.PI),9);
  }
  for(let i=0;i<=15;i++) {
    const t=i/15;bead(details,154+115*t,185-162*t+38*Math.sin(t*Math.PI),7);
  }
  for(const [cx,cy]of [[27,33],[269,23],[154,185]]) {
    details.strokeStyle=foilRamp(details.createLinearGradient(cx-12,cy-12,cx+12,cy+12),silver);
    details.lineWidth=9;details.beginPath();details.arc(cx,cy,14,0,Math.PI*2);details.stroke();
  }
  details.shadowBlur=0;details.shadowOffsetY=0;
  orbitLogo(details,847,1212,.9);
  let prism;
  function compose(g,back,u,v,exporting=false) {
    g.save();g.setTransform(g.canvas.width/1080,0,0,g.canvas.height/1440,0,0);
    g.fillStyle="#191723";g.fillRect(0,0,1080,1440);
    foilRect(g,0,0,1080,1440,paper?17:72);g.clip();
    g.drawImage(back?reverse.canvas:base.canvas,0,0);
    if(!back) {
      g.save();foilRect(g,x,y,w,h,edgeRadius);g.clip();
      if(lenses.length){
        if(!exporting)g.drawImage(lenses[lensIndex(u)],x,y,w,h);
        else{
          const f=clamp(.5+u*.68,0,1)*(lenses.length-1);
          const i=Math.floor(f);
          g.drawImage(lenses[i],x,y,w,h);
          if(f>i){g.globalAlpha=f-i;g.drawImage(lenses[i+1],x,y,w,h);g.globalAlpha=1}
        }
      }
      for(const layer of layers) {
        const left=x+layer.offset*u,top=y+layer.offset*v;
        g.drawImage(layer.img,left,top);
        for(const [px,py,phase,radius,angle] of layer.glints) {
          const light=Math.max(0,Math.cos(phase+u*5+v*3))**28;
          if(light>.12)flare(g,left+px,top+py,radius,light,angle);
        }
      }
      g.restore();
      if(!paper)g.fillStyle=foilRamp(g.createLinearGradient(0,1120,0,1440),["#0e071700","#0b041951"]);
      if(!paper)g.fillRect(0,1120,1080,320);
    }
    // Diffraction travels obliquely across the emulsion as the viewing vector changes.
    const shift=u*620+v*370;
    g.save();g.globalCompositeOperation="screen";
    if(back){g.beginPath();g.rect(0,0,1080,1440);g.rect(615,835,350,356);g.clip("evenodd")}
    if(!back && paper){foilRect(g,(1080-pw)/2,cy-ph/2,pw,ph,edgeRadius);g.clip()}
    if(!back){
      if(film===0 && !prism)prism=buildPrism(base.canvas);
      laminate(g,film,u,v,false,prism,exporting);
    }
    if(!back || !paper)for(const [a,b,c,d,f] of motes) {
      const shadow=Math.min(a,1080-a,b,1440-b);
      if(shadow>(back?83:163) && (back || c<.86))continue;
      const light=Math.max(0,Math.cos(c*19+u*6+v*5+f*3))**6;
      const size=1+d*d*(shadow<95?9:4);
      g.globalAlpha=.14+.86*light;g.fillStyle=nacre[Math.floor(f*nacre.length)];
      const px=a+u*22*f,py=b+v*22*f;
      g.beginPath();g.moveTo(px-size,py);g.lineTo(px+size*f,py-size);g.lineTo(px+size,py+size*.6);g.lineTo(px-size*f,py+size);g.fill();
      if(light>.45 && d>.7 && shadow<169)flare(g,px,py,size*4,light*.88*(exporting?clamp((light-.45)*3.5,0,1):1),.19);
    }
    g.restore();
    if(paper){
      if(paper===1){
        g.globalAlpha=.74;g.lineWidth=6;g.strokeStyle=foilRamp(g.createLinearGradient(shift,0,shift+1000,1440),silver);
        foilRect(g,4,4,1072,1432,14);g.stroke();
      }
      if(paper===2 && !back)instantTape(g);
      if(paper===3){
        velvetEdge(g,shift*.44);flare(g,92,92,48,.48+.26*u);flare(g,989,1348,51,.45-.28*u);
      }
      if(paper===4){
        if(!back)orbitalHeart(g,885,1194,1.02,-.12+u*.08);
        flare(g,78,133+v*17,72,.72+.21*u,.13);
        flare(g,993,602-shift*.53,64,.82,-.04);
        if(!back)flare(g,927+u*34,1126+v*24,81,.75+.22*v,.12);
      }
      g.restore();return;
    }
    // Multiple opposing bevels approximate a polished transparent cut edge.
    for(const [pad,line,a,rev] of [[10,20,.86,0],[10,11,.68,1],[20,3,.96,0],[33,2,.78,1]]) {
      const l=shift*.45;
      g.globalAlpha=a;g.lineWidth=line;
      g.strokeStyle=foilRamp(g.createLinearGradient(-240+l,rev?1320:60,1320+l,rev?100:1380),rev?silver.concat(silver):nacre.concat(nacre));
      foilRect(g,pad,pad,1080-pad*2,1440-pad*2,72-pad);g.stroke();
    }
    g.globalAlpha=1;
    if(!back) {
      g.drawImage(details.canvas,0,0);
      mountArt(g,0,code,stamp,low,x,y,w,h);
      g.save();g.translate(133+u*13,268+v*5);g.rotate(-.24+u*.14);
      g.shadowColor="#10072099";g.shadowBlur=15;g.shadowOffsetY=13;
      g.drawImage(star(u,v),-113,-113,226,226);g.restore();
      flare(g,111+u*21,222+v*8,46,.95,.16);
      flare(g,949+u*15,181+v*16,67+25*u,.95,.14);
      flare(g,899+u*8,228+v*7,22,.9,.17);
      flare(g,85+u*12,1136+v*18,49,.84,-.03);
    }else {
      flare(g,143,177,51+20*u,.9,.1);flare(g,906,284,35,.8,-.08);
    }
    flare(g,exporting?540+shift*.48:108+((shift*.48+868)%864+864)%864,16,64,.86,0);
    flare(g,1064,565-shift*.55,77,.92,0);
    g.restore();
  }
  compose.updateCode=next=>{
    code=next;
    if(paper){
      const below=[0,1308,1185,1271,1255][paper];
      base.save();base.beginPath();base.rect(0,below,1080,1440-below);base.clip();
      mountArt(base,paper,code,stamp,low,x,y,w,h);base.restore();
    }
    reverse.drawImage(low.canvas,-80,-90,1240,1620);reverse.fillStyle=base.fillStyle;reverse.fillRect(0,0,1080,1440);drawBack(reverse,code,stamp,low);
  };
  return compose;
}

const studio=$("#foilStudio"),face=$("#foilFace"),desk=$("#foilDesk"),sensor=$("#foilSensor");
const foilHint=$("#foilHint"),flat=face.querySelector("canvas").getContext("2d");
let frozenShot=null,foilPrint=null,cardFrame=0,cardMove=null,cardBusy=false;
const stillMotion=matchMedia("(prefers-reduced-motion: reduce)");
let axisX=0,axisY=0,aimX=0,aimY=0,turn=0,turnTo=0,reverseSide=false,entrance=0;
let gyroActive=false,neutral=null,lastGyro=0,sensorToken=0,noTilt=0;
const miniTool=window.xhs?.miniTool;
const nativeGyro=miniTool && ["startGyroscope","stopGyroscope","onGyroscopeChange","offGyroscopeChange"].every(k=>typeof miniTool[k]==="function");
sensor.hidden=true;
function foilCaption() {
  foilHint.textContent=reverseSide?word("轻点返回正面 · 可识别二维码套用同款", "Tap for front · Scan this QR in Glint"):frameText() || (gyroActive?word("轻轻转动手机", "Tilt your phone"):matchMedia("(pointer: fine)").matches?word("移动鼠标看流光", "Move your pointer"):word("拖动卡片看流光", "Drag to catch the light"))+word("  ·  轻点翻面", "  ·  Tap to flip");
}
function foilLabel() {
  if(reverseSide)foilHint.textContent=word("轻点返回正面 · 可识别二维码套用同款", "Tap for front · Scan this QR in Glint");else foilCaption();
  const other=reverseSide?word("正面", "front"):word("背面", "back"),side=reverseSide?word("背面", "back"):word("正面", "front");
  face.setAttribute("aria-label",isEn ? "Card "+side+". Tap for "+other : word("闪卡", " card")+side+word("，点击翻到", ". Tap for ")+other);
  $("#foilFlip span").textContent=word("看", "View ")+other;
  $("#foilSave").textContent=word("保存", "Save ")+side;
}
function foilControls() {
  for(const el of [$("#foilSave"),$("#foilSend")])el.disabled=cardBusy || turn!==turnTo;
}
function queueCard() {
  if(!studio.hidden && exchange.hidden && foilPrint && !cardFrame)cardFrame=requestAnimationFrame(moveCard);
}
function moveCard(now) {
  cardFrame=0;
  if(studio.hidden || !exchange.hidden || !foilPrint)return;
  const reduced=stillMotion.matches;
  let intro=entrance && !reduced?clamp((now-entrance)/1150,0,1):1;
  if(intro===1)entrance=0;
  const follow=(a,b)=>Math.abs(b-a)<.002 || reduced?b:a+(b-a)*.17;
  axisX=follow(axisX,aimX);axisY=follow(axisY,aimY);
  const u=axisX+Math.sin(intro*5.6-1.25)*(1-intro)*1.15,v=axisY-(1-intro)*.47;
  if(turn!==turnTo) {
    const t=clamp((now-flipTime)/570,0,1);
    turn=reduced?turnTo:turnTo+(turnFrom-turnTo)*(.5+.5*Math.cos(Math.PI*t));
    if(t===1)turn=turnTo;
    foilControls();
  }
  if(reverseSide!==(turn>=.5)) {reverseSide=turn>=.5;foilLabel()}
  const yaw=(turn-(reverseSide?1:0))*180+u*(reduced?0:13)*Math.abs(Math.cos(turn*Math.PI));
  face.style.transform="rotateX("+(-v*(reduced?0:10))+"deg) rotateY("+yaw+"deg) scale("+(1-.08*Math.sin(turn*Math.PI)-.07*(1-intro))+")";
  foilPrint(flat,reverseSide,u+.53*Math.sin(turn*2*Math.PI),v);
  if(lenses.length>1 && !cardBusy && !reverseSide)foilHint.textContent=frameText();
  if(turn!==turnTo || entrance || axisX!==aimX || axisY!==aimY)queueCard();
}
let turnFrom=0,flipTime=0,angleHeld=false;
function flipFoil() {
  if(cardBusy || turn!==turnTo || !foilPrint)return;
  entrance=0;turnFrom=turn;turnTo=1-turn;flipTime=performance.now();
  if(effectsOn && audio?.state==="running") {
    try {
      const s=audio.createBufferSource(),gain=audio.createGain();
      s.buffer=bufferFor("accent");s.playbackRate.value=turnTo?1.21:1.08;
      gain.gain.value=.26;s.connect(gain);gain.connect(audio.destination);
      s.onended=()=>{s.disconnect();gain.disconnect()};s.start();
    }catch{}
  }
  foilControls();queueCard();
}
function aimPrint(x,y) {
  entrance=0;aimX=clamp(x,-1,1);aimY=clamp(y,-1,1);queueCard();
}
desk.addEventListener("pointerdown",e=>{
  if(!e.isPrimary || e.button!==0 || cardBusy)return;
  cardMove={id:e.pointerId,x:e.clientX,y:e.clientY,u:axisX,v:axisY,drag:false,hit:face.contains(e.target)};
  desk.setPointerCapture(e.pointerId);
});
desk.addEventListener("pointermove",e=>{
  if(!e.isPrimary || cardBusy || !exchange.hidden)return;
  if(cardMove && cardMove.id===e.pointerId) {
    const dx=e.clientX-cardMove.x,dy=e.clientY-cardMove.y;
    if(!cardMove.drag && Math.hypot(dx,dy)<5)return;
    cardMove.drag=true;
    aimPrint(cardMove.u+dx/115,cardMove.v+dy/146);
  }else if(e.pointerType==="mouse" && !gyroActive && !angleHeld){
    const b=desk.getBoundingClientRect();
    aimPrint((e.clientX-b.left-b.width/2)/(face.offsetWidth*.62),(e.clientY-b.top-b.height/2)/(face.offsetHeight*.58));
  }
});
desk.addEventListener("pointerup",e=>{
  if(cardMove?.id!==e.pointerId)return;
  if(!cardMove.drag && cardMove.hit) flipFoil();
  if(cardMove.drag && e.pointerType==="mouse" && !gyroActive) {
    angleHeld=true;
    foilHint.textContent=word("角度已锁定 · 再拖动可调整 · 轻点翻面", "Drag to adjust · Tap to flip");
  }
  cardMove=null;
});
desk.addEventListener("lostpointercapture",()=>{cardMove=null});
face.onclick=e=>{if(!e.detail)flipFoil()};
face.onkeydown=e=>{
  if(e.key.startsWith("Arrow")) {
    e.preventDefault();aimPrint(aimX+({ArrowRight:.2,ArrowLeft:-.2}[e.key]||0),aimY+({ArrowDown:.2,ArrowUp:-.2}[e.key]||0));
  }
};
$("#foilFlip").onclick=flipFoil;
function tiltPrint(x,y,rate=false) {
  clearTimeout(noTilt);
  if(!gyroActive || cardMove || cardBusy || !exchange.hidden)return;
  const a=(screen.orientation?.angle||window.orientation||0)*Math.PI/180;
  const dx=x*Math.cos(a)+y*Math.sin(a),dy=y*Math.cos(a)-x*Math.sin(a);
  aimPrint(dx+(rate?aimX*rate:0),dy+(rate?aimY*rate:0));
}
function phoneTilt(e) {
  if(e.gamma==null || e.beta==null)return;
  neutral??={x:e.gamma,y:e.beta};
  const delta=(n,c)=>((n-c+540)%360-180)/18;
  tiltPrint(delta(e.gamma,neutral.x),delta(e.beta,neutral.y));
}
function appTilt(e) {
  const now=performance.now(),dt=lastGyro?Math.min(.06,(now-lastGyro)/1000):0;
  lastGyro=now;
  if(!Number.isFinite(e.x+e.y))return;
  tiltPrint(e.y*dt*3,e.x*dt*3,Math.exp(-dt*.56));
}
function stopFoilSensor() {
  ++sensorToken;clearTimeout(noTilt);neutral=null;lastGyro=0;
  if(nativeGyro && gyroActive) {
    try{miniTool.offGyroscopeChange(appTilt);Promise.resolve(miniTool.stopGyroscope()).catch(()=>{})}catch{}
  }
  window.removeEventListener("deviceorientation",phoneTilt);
  gyroActive=false;sensor.setAttribute("aria-pressed","false");sensor.disabled=false;
}
async function startCardTilt(){
  if(gyroActive || !navigator.maxTouchPoints || !window.DeviceOrientationEvent) return;
  const token=++sensorToken;
  sensor.disabled=true;
  const fail=()=>{
    if(token!==sensorToken)return;
    stopFoilSensor(); if(!studio.hidden)foilCaption();
  };
  try {
    if(nativeGyro) {
      if(await miniVersion()<9500)throw Error();
      if(token!==sensorToken)return;
      gyroActive=true;miniTool.onGyroscopeChange(appTilt);
      await miniTool.startGyroscope({interval:"ui"});
      if(token!==sensorToken){if(!gyroActive)await miniTool.stopGyroscope();return}
    } else {
      const type=window.DeviceOrientationEvent;
      if(!type || (type.requestPermission && await type.requestPermission()!=="granted"))throw Error();
      if(token!==sensorToken)return;
      gyroActive=true;window.addEventListener("deviceorientation",phoneTilt);
      noTilt=setTimeout(fail,3200);
    }
    sensor.disabled=false;sensor.setAttribute("aria-pressed","true");foilCaption();
  }catch{fail()}
};
function closeFoil() {
  if(studio.hidden)return;
  stopFoilSensor();cancelAnimationFrame(cardFrame);cardFrame=0;cardMove=null;
  if(resumeProof && captureOpen && !movie.hidden)movie.play().catch(()=>{});
  resumeProof=false;
  studio.hidden=true;proof.inert=false;$("#makeFoil").focus({preventScroll:true});
  flat.clearRect(0,0,1080,1440);
}
$("#foilClose").onclick=closeFoil;
$("#makeFoil").onclick=async()=>{
  const token=shotID;
  if(decoding)return;
  startCardTilt();
  try {
    if(movie.hidden)await still.decode();
    else {
      resumeProof=!movie.paused;
      movie.pause();
      await sampleMovie();
    }
    if(token!==shotID || !exchange.hidden)return;
    if(!movie.hidden || !foilPrint)foilPrint=freshPrint();
    aimX=axisX=aimY=axisY=turn=turnTo=0;
    selectPaper(paper);cardTitle();
    for(const [i,b] of Array.from($("#coats").children).entries())b.setAttribute("aria-pressed",String(i===film));
    angleHeld=cardBusy=reverseSide=false;studio.hidden=false;proof.inert=true;
    foilCaption();foilControls();foilLabel();entrance=performance.now();
    queueCard();$("#foilClose").focus({preventScroll:true});
  }catch{if(token===shotID){stopFoilSensor();if(resumeProof)movie.play().catch(()=>{});hint(word("暂时无法制卡，请换一段能播放的视频或重拍", "Try a different video or capture a new frame."))}}
};
function printBlob(side) {
  const g=foilSurface();
  foilPrint(g,side,axisX,axisY);
  return new Promise((resolve,reject)=>g.canvas.toBlob(b=>b?resolve(b):reject(Error()),"image/png"));
}
function foilName(code,side) {return "Glint-"+code+(side?"-back":"-front")+".png"}
$("#foilSave").onclick=async()=>{
  if(cardBusy || !foilPrint)return;
  const id=shotID,code=currentStyle(),side=reverseSide;
  cardBusy=true;foilControls();
  try {
    const blob=await printBlob(side);
    if(id!==shotID || studio.hidden)return;
    if(miniTool) foilHint.textContent=await miniAction("save",blob,code,()=>id===shotID && !studio.hidden);
    else {
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=foilName(code,side);document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      foilHint.textContent=word("已请求下载", "Downloading ")+(side?word("背面", "back"):word("正面", "front"))+" · 1080 × 1440";
    }
  }catch{foilHint.textContent=word("保存失败，请检查相册或下载权限", "Check your download permissions.")}
  finally{cardBusy=false;foilControls()}
};

function scanStyleImage(image) {
  const w=image.naturalWidth,h=image.naturalHeight;
  const probe=document.createElement("canvas"),ctx=probe.getContext("2d",{willReadFrequently:true});
  // Include the QR with quiet zone on both the 3:4 back and older footer cards.
  for(const [x,y,sw,sh,limit] of [[.57*w,Math.max(0,h-.58*w),.43*w,Math.min(h,.58*w),680],[0,0,w,h,1420]]) {
    const scale=Math.min(1,limit/Math.max(sw,sh));
    probe.width=Math.max(1,Math.round(sw*scale));
    probe.height=Math.max(1,Math.round(sh*scale));
    ctx.drawImage(image,x,y,sw,sh,0,0,probe.width,probe.height);
    const pixels=ctx.getImageData(0,0,probe.width,probe.height);
    const found=window.jsQR(pixels.data,probe.width,probe.height,{inversionAttempts:"dontInvert"});
    const values=found && readStyle(found.data);
    if(values) return values;
  }
  return null;
}

const exchange=$("#exchange"),shareMessage=$("#shareMessage"),styleEntry=$("#styleEntry");
let sharedBlob=null,cardBlob=null,cardURL="",selectedCard=true,scanEpoch=0,sheetEpoch=0;
let resumeMovie=false,shareBusy=false;
const nickname=$("#followNote span");
if(miniTool) {
  $("#followNote").textContent=word("喜欢这台小相机？点右上角「···」关注作者", "Follow the creator via the menu above");
  $("#shareFriend").textContent=word("分享给朋友", "Share");
  $("#copyStyle").hidden=true;
} else {
  const profile=document.createElement("a");
  profile.href="https://xhslink.com/o/AXMr7Hx8laC";
  profile.target="_blank";
  profile.rel="noopener noreferrer";
  profile.textContent=nickname.textContent+" ↗";
  profile.setAttribute("aria-label",word("打开辛苦了P图大师的小红书主页", "View the creator on Xiaohongshu"));
  nickname.replaceChildren(profile);
}
function openSheet(send) {
  if(!exchange.hidden || recording || press || opening) return false;
  if(send && (!captureOpen || !sharedBlob)) return false;
  if(!send && take) freezeTake();
  ++sheetEpoch;
  ++importing;
  ++sampleRequest;
  shareMessage.textContent="";
  notice.textContent="";
  resumeMovie=send && !movie.paused;
  if (resumeMovie) movie.pause();
  $("#shareTitle").textContent=send?word("分享这一刻", "Share this moment"):word("使用同款码", "Use a style code");
  $("#sendPane").hidden=!send;
  $("#getPane").hidden=send;
  chromePanel.inert=true;
  proof.inert=true;
  studio.inert=true;
  exchange.hidden=false;
  $("#exitSheet").focus({preventScroll:true});
  return true;
}
function closeSheet() {
  if(exchange.hidden) return;
  ++sheetEpoch;
  if(decoding)abortLens?.();
  ++scanEpoch;
  exchange.hidden=true;
  discardMotion();
  studio.inert=false;
  proof.inert=!studio.hidden;
  chromePanel.inert=captureOpen;
  queueCard();
  $("#cardView").removeAttribute("src");
  for(const side of cardSides.splice(0))URL.revokeObjectURL(side.url);
  cardURL="";
  cardBlob=null;
  setSharing(false);
  if(resumeMovie && captureOpen) movie.play().catch(()=>{});
  (!studio.hidden?$("#foilSend"):captureOpen?$("#send"):$("#getStyle")).focus({preventScroll:true});
  lastFrame=0;
  muteUntil=performance.now()+300;
  tick();
}
$("#exitSheet").onclick=closeSheet;
exchange.addEventListener("click",e=>{if(e.target===exchange) closeSheet();});
$("#getStyle").onclick=()=>{
  if(!openSheet(false)) return;
  styleEntry.value="";
  $("#styleInfo").textContent="";
};
function refreshEntry() {
  const values=readStyle(styleEntry.value);
  $("#styleInfo").textContent=values?styleDetails(values):"";
  shareMessage.textContent="";
  return values;
}
styleEntry.oninput=()=>{++scanEpoch;refreshEntry();};
styleEntry.onkeydown=e=>{if(e.key==="Enter") $("#applyStyle").click();};
$("#applyStyle").onclick=()=>{
  const values=refreshEntry();
  if(!values) {shareMessage.textContent=word("请核对同款码，或从相册选有二维码的闪卡背面。", "Check the code or choose a photo of the card back.");return;}
  applyStyle(values);
  closeSheet();
  hint(word("已套用", "Applied ")+finishes[values[0]].name+word("，可以换照片再拍", ". Try it on your photo."),2300);
};
async function readCardFile(event) {
  const file=event.target.files[0];
  event.target.value="";
  if(!file) return;
  const id=++scanEpoch;
  const url=URL.createObjectURL(file);
  styleEntry.value="";
  refreshEntry();
  shareMessage.textContent=word("正在识别同款码…", "Reading style code…");
  try {
    const img=new Image();
    img.src=url;
    await img.decode();
    if(id!==scanEpoch) return;
    const values=scanStyleImage(img);
    if(!values) throw Error("No Glint code");
    styleEntry.value=encodeStyle(values);
    refreshEntry();
  } catch {
    if(id===scanEpoch) shareMessage.textContent=word("没识别到同款码，请选有完整二维码的图片，或手动输入。", "Keep the whole QR in view or enter the code manually.");
  } finally { URL.revokeObjectURL(url); }
}
$("#readCard").onclick=()=>$("#styleImage").click();
$("#scanCard").onclick=()=>$("#styleCamera").click();
$("#styleImage").onchange=$("#styleCamera").onchange=readCardFile;
$("#styleCode").onclick = () => { $("#styleCode").select(); $("#copyStyle").click(); };
$("#copyStyle").onclick=async()=>{
  const input=$("#styleCode");
  if(miniTool) return;
  try {
    await navigator.clipboard.writeText(input.value);
    shareMessage.textContent=word("已复制同款码，发给朋友就能套用。", "Style code copied. Share it with a friend!");
  } catch {
    input.focus();input.select();
    shareMessage.textContent=word("同款码已选中，请长按或按 ⌘/Ctrl + C 复制。", "Code selected. Long-press or press ⌘/Ctrl + C to copy.");
  }
};

const foilVideo=$("#foilClip");
let foilClipEpoch=0;
foilVideo.onclick=()=>foilVideo.paused?foilVideo.play().catch(()=>{}):foilVideo.pause();
foilVideo.onkeydown=e=>{
  if(e.key==="Enter" || e.key===" "){e.preventDefault();foilVideo.click()}
};
foilVideo.onplay=()=>foilVideo.title=word("点按暂停", "Tap to pause");
foilVideo.onpause=()=>foilVideo.title=word("点按播放", "Tap to play");
let moving=null,clipPending=null,clipLive=false,saveLive=false,postLive=false;
function discardMotion() {
  clipPending?.stop();
  foilVideo.pause();foilVideo.removeAttribute("src");foilVideo.load();
  if(moving)URL.revokeObjectURL(moving.url);
  moving=null;clipLive=false;saveLive=postLive=false;
}
// Rotate the surface normal around the camera, leaving the printed image upright.
// Normalized pointer positions from the reference's first and third passes, each lasting 1.5 s.
// The capture follows the same 0.17 easing as the desk, sampled at 60 Hz.
// Warm up one full cycle to avoid a jump at the first frame.
function studioPath(){
  const path=[
    [-.25,.37],[-.39,.10],[-.34,-.14],[-.07,-.36],[.30,-.34],
    [.59,-.08],[.61,.10],[.48,.27],[.22,.36],[-.06,.37],
    [-.43,.33],[-.47,.04],[-.24,-.21],[.08,-.33],[.43,-.23],
    [.59,-.02],[.52,.16],[.32,.29],[.10,.37],[-.11,.40]
  ];
  const track=[],n=path.length,steps=n*6;
  let u=0,v=0;
  for(let j=-steps;j<steps;j++){
    const f=(j+steps)%steps/6,i=Math.floor(f),k=f-i;
    const goal=axis=>{
      const a=path[(i+n-1)%n][axis],b=path[i][axis],c=path[(i+1)%n][axis],d=path[(i+2)%n][axis];
      return b+.5*k*((c-a)+k*((2*a-5*b+4*c-d)+k*(3*(b-c)+d-a)));
    };
    u+=(goal(0)-u)*.17;v+=(goal(1)-v)*.17;
    if(j>=0)track.push([u,v]);
  }
  return t=>{
    const step=(t%1)*steps,i=Math.floor(step),f=step-i;
    const [x,y]=track[i],[nx,ny]=track[(i+1)%steps];
    return [x+(nx-x)*f,y+(ny-y)*f];
  };
}
// The preview uses rotateX(-v*10deg) rotateY(u*13deg) with a centered origin.
function studioPose(u,v){
  const a=u*13*Math.PI/180,b=-v*10*Math.PI/180;
  const sa=Math.sin(a),sb=Math.sin(b),ca=Math.cos(a),cb=Math.cos(b);
  return {X:[ca,sb*sa,-cb*sa],Y:[0,cb,sb],scale:.916};
}
function orbitProject(w,h){
  const screen=document.createElement("canvas");screen.width=w;screen.height=h;
  const gl=screen.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:true});
  if(!gl)return null;
  const program=gl.createProgram();
  function attach(type,source){
    const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);gl.deleteShader(s);
  }
  attach(gl.VERTEX_SHADER,`
    attribute vec2 corner;
    varying vec2 uv;
    uniform vec3 axisX,axisY;
    void main(){
      uv=.5+.5*corner;
      vec3 p=.75*corner.x*axisX+corner.y*axisY;
      gl_Position=vec4(p.x/.75,-p.y,0.,1.-p.z/4.05);
    }`);
  attach(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform sampler2D photo;
    varying vec2 uv;
    void main(){gl_FragColor=texture2D(photo,uv);}
  `);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("projector");
  gl.useProgram(program);
  const loc=gl.getAttribLocation(program,"corner");
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,1,-1,-1,1,1,1,-1]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  const ax=gl.getUniformLocation(program,"axisX"),ay=gl.getUniformLocation(program,"axisY");
  return (view,src,{X,Y,scale})=>{
    if(gl.isContextLost())return false;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3fv(ax,X.map(x=>x*scale));gl.uniform3fv(ay,Y.map(y=>y*scale));
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    view.drawImage(screen,0,0);return true;
  };
}
let orbitalProjection;
// Single silent AVC track. An explicit sample clock keeps all 90 poses,
// even when drawing a complex foil takes longer than a display refresh.
function studioMovie(samples,config,w,h,fps){
  const bytes=(...v)=>new Uint8Array(v);
  const word=n=>bytes(n>>>8,n),uint=n=>bytes(n>>>24,n>>>16,n>>>8,n);
  const str=s=>new TextEncoder().encode(s),zero=n=>new Uint8Array(n);
  function box(name,...parts){
    const size=8+parts.reduce((s,p)=>s+p.byteLength,0);
    const out=zero(size);out.set(uint(size));out.set(str(name),4);
    let cursor=8;
    for(const data of parts){out.set(data,cursor);cursor+=data.byteLength}
    return out;
  }
  const full=(type,...parts)=>box(type,uint(0),...parts);
  const head=box("ftyp",str("isom"),uint(512),str("isomiso2avc1mp41"));
  const unity=uint(65536),matrix=[unity,zero(12),unity,zero(12),uint(0x40000000)];
  const clock=[uint(fps*1000),uint(samples.length*1000)];
  const mvhd=full("mvhd",zero(8),...clock,unity,word(256),zero(10),...matrix,zero(24),uint(2));
  const tkhd=box("tkhd",uint(7),zero(8),uint(1),uint(0),clock[1],zero(16),...matrix,uint(w*65536),uint(h*65536));
  const mdhd=full("mdhd",zero(8),...clock,word(0x55c4),word(0));
  const hdlr=full("hdlr",uint(0),str("vide"),zero(12),str("Glint"),bytes(0));
  const vmhd=box("vmhd",uint(1),zero(8));
  const dinf=box("dinf",full("dref",uint(1),box("url ",uint(1))));
  const avc=box("avc1",zero(6),word(1),zero(16),word(w),word(h),uint(72<<16),uint(72<<16),
    uint(0),word(1),zero(32),word(24),word(65535),box("avcC",config));
  const keys=samples.flatMap((s,i)=>s.key?[uint(i+1)]:[]);
  const sizes=samples.map(s=>uint(s.bytes.length));
  const table=box("stbl",full("stsd",uint(1),avc),full("stts",uint(1),uint(samples.length),uint(1000)),
    full("stss",uint(keys.length),...keys),full("stsc",uint(1),uint(1),uint(samples.length),uint(1)),
    full("stsz",uint(0),uint(samples.length),...sizes),full("stco",uint(1),uint(head.length+8)));
  const media=box("mdia",mdhd,hdlr,box("minf",vmhd,dinf,table));
  const index=box("moov",mvhd,box("trak",tkhd,media));
  const payload=samples.map(s=>s.bytes);
  return new Blob([head,uint(8+payload.reduce((n,p)=>n+p.length,0)),str("mdat"),...payload,index],{type:"video/mp4"});
}
async function renderStudioClip(surface,draw,valid){
  const {width,height}=surface,fps=30,total=fps*3;
  const options={codec:"avc1.42001f",width,height,framerate:fps,bitrate:7800000,
    avc:{format:"avc"},latencyMode:"realtime"};
  if(!(await VideoEncoder.isConfigSupported(options)).supported)return null;
  let description,problem,stopped=false,guard;
  const samples=[];
  const encoder=new VideoEncoder({
    output(chunk,meta){
      if(meta?.decoderConfig?.description)description=new Uint8Array(meta.decoderConfig.description);
      const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);
      samples.push({bytes,key:chunk.type==="key",time:chunk.timestamp});
    },
    error(error){problem=error}
  });
  const job=clipPending={stop(){
    stopped=true;
    if(encoder.state!=="closed")encoder.close();
  }};
  const status=$("#cleanNote");
  try{
    guard=setTimeout(()=>job.stop(),30000);
    encoder.configure(options);
    let last=performance.now();
    for(let i=0;i<total;i++){
      if(!valid() || document.hidden || stopped || problem)throw Error("record");
      if(i)draw(i/total);
      const timestamp=Math.round(i*1e6/fps);
      const frame=new VideoFrame(surface,{timestamp,duration:Math.round((i+1)*1e6/fps)-timestamp});
      try{encoder.encode(frame,{keyFrame:i===0})}finally{frame.close()}
      if(encoder.encodeQueueSize>5)await encoder.flush();
      if(performance.now()-last>=32 || i%6===5){
        status.textContent=word("正在制作动态闪卡  ", "Rendering motion  ")+Math.min(99,Math.round((i+1)*100/total))+"%";
        await new Promise(resolve=>setTimeout(resolve,0));last=performance.now();
      }
    }
    await encoder.flush();
    if(!description || samples.length!==total || !samples[0].key ||
       samples.some((s,i)=>s.time!==Math.round(i*1e6/fps)))throw Error("frames");
    return studioMovie(samples,description,width,height,fps);
  }finally{
    clearTimeout(guard);
    if(clipPending===job)clipPending=null;
    job.stop();
  }
}
async function filmLoop(paint,valid) {
  const w=768,h=1024,view=foilSurface(w,h),layer=foilSurface(w,h);
  if(orbitalProjection===undefined){
    try{orbitalProjection=orbitProject(w,h)}catch{orbitalProjection=null}
  }
  // Match the still desk behind the interactive card.
  const room=foilSurface(w,h),path=studioPath();
  room.fillStyle=foilRamp(room.createLinearGradient(.23*w,0,.77*w,h),["#1e1a26","#0e0c13"]);
  room.fillRect(0,0,w,h);
  for(const [x,y,r,color] of [[.83,.52,.73,"#293d5270"],[.28,.3,.62,"#57496160"]]){
    const wash=room.createRadialGradient(x*w,y*h,0,x*w,y*h,r*h);
    wash.addColorStop(0,color);wash.addColorStop(1,color.slice(0,7)+"00");
    room.fillStyle=wash;room.fillRect(0,0,w,h);
  }
  function draw(t){
    const [u,v]=path(t),pose=studioPose(u,v);
    paint(layer,false,u,v,true);
    layer.save();layer.globalCompositeOperation="destination-in";layer.fillStyle="#fff";
    foilRect(layer,0,0,w,h,paper?12:51);layer.fill();layer.restore();
    view.drawImage(room.canvas,0,0);
    view.save();
    view.shadowOffsetY=18;view.shadowBlur=29;view.shadowColor="#03010980";
    if(!orbitalProjection?.(view,layer.canvas,pose)){
      const {X,Y,scale:s}=pose;
      view.transform(X[0]*s,X[1]*s,Y[0]*s,Y[1]*s,w/2,h/2);
      view.drawImage(layer.canvas,-w/2,-h/2);
    }
    view.restore();
  }
  draw(0);
  const cover=new Promise(resolve=>view.canvas.toBlob(resolve,"image/jpeg",.95));
  if(window.VideoEncoder && window.VideoFrame){
    let blob;
    try{blob=await renderStudioClip(view.canvas,draw,valid)}catch{}
    if(!valid() || document.hidden)throw Error("cancelled");
    if(blob){
      const img=await cover;
      if(!img)throw Error("cover");
      return {blob,cover:img};
    }
    draw(0);
  }
  const stream=view.canvas.captureStream(30);
  let rec;
  for(const type of ["video/mp4;codecs=avc1.42002a","video/mp4","video/webm;codecs=vp9","video/webm",""]){
    try{
      if(type && !MediaRecorder.isTypeSupported(type))continue;
      rec=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),videoBitsPerSecond:6200000});break;
    }catch{}
  }
  const release=()=>stream.getTracks().forEach(track=>track.stop());
  if(!rec){release();throw Error("record")}
  return new Promise((resolve,reject)=>{
    let raf=0,deadline=0,done=false,ended=false;
    const pieces=[];
    const job=clipPending={stop:()=>finish(false)};
    function finish(ok){
      if(done)return;
      done=true;cancelAnimationFrame(raf);clearTimeout(deadline);
      if(job===clipPending)clipPending=null;
      if(rec.state!=="inactive")try{rec.stop()}catch{}
      release();
      if(!ok || !pieces.length){reject(Error("record"));return}
      const type=(pieces[0].type||rec.mimeType).split(";")[0];
      const blob=new Blob(pieces,{type});
      cover.then(img=>img?resolve({blob,cover:img}):reject(Error("cover")));
    }
    rec.onerror=()=>finish(false);
    rec.ondataavailable=e=>{if(e.data.size)pieces.push(e.data)};
    rec.onstop=()=>finish(ended);
    let start=performance.now(),last=0;
    function next(now) {
      if(done)return;
      if(!valid() || document.hidden){finish(false);return}
      const age=now-start;
      try{
        if(age>=3000){ended=true;rec.stop();return}
        const frame=Math.floor(age*30/1000);
        if(frame>last){
          draw(age/3000);last=frame;
          $("#cleanNote").textContent=word("正在制作动态闪卡  ", "Rendering motion  ")+Math.min(99,Math.round(age/30))+"%";
        }
        raf=requestAnimationFrame(next);
      }catch{finish(false)}
    }
    try{
      rec.start();start=performance.now();draw(0);raf=requestAnimationFrame(next);
      deadline=setTimeout(()=>finish(false),7000);
    }catch{finish(false)}
  });
}
async function startMotionShare() {
  if(!canRecord || !cardSides.length || clipLive)return;
  const id=sheetEpoch;
  clipLive=true;selectedCard=true;selectedBack=false;
  const motionId=++foilClipEpoch;
  const valid=()=>id===sheetEpoch && motionId===foilClipEpoch && clipLive && !exchange.hidden;
  shareMessage.textContent="";
  for(const el of document.querySelectorAll(".shareTabs button"))el.setAttribute("aria-pressed",String(el.id==="shareMotion"));
  $("#cardView").hidden=true;$("#cleanNote").hidden=!!moving;foilVideo.hidden=!moving;
  $("#cleanNote").textContent=word("正在制作动态闪卡…", "Rendering motion…");
  $("#cardInfo").textContent=word("约 3 秒 · 轻转卡面看流光。", "3 seconds · Watch the light shift.");
  setSharing(false);
  try {
    if(!moving) {
      const [loop,version]=await Promise.all([filmLoop(foilPrint,valid),miniTool?miniVersion():0]);
      if(!valid())return;
      moving={...loop,url:URL.createObjectURL(loop.blob)};
      foilVideo.src=moving.url;
      postLive=loop.blob.type==="video/mp4" && version>=9430 && !!miniTool?.postNote;
      saveLive=loop.blob.type==="video/mp4" && version>=9560 && !!miniTool?.saveMediaToPhotosAlbum;
    }
    $("#cleanNote").hidden=true;foilVideo.hidden=false;
    if(!stillMotion.matches)foilVideo.play().catch(()=>{});
    $("#postRed").textContent=postLive?word("发实况笔记", "Post Live Photo"):word("发小红书", "Xiaohongshu");
    $("#saveShared").textContent=saveLive?word("保存 Live", "Save Live"):word("保存视频", "Save video");
    $("#shareFriend").textContent=miniTool?word("存视频发微信", "WeChat video"):word("微信 / 分享", "Share");
    $("#cardInfo").textContent=word("点画面暂停或播放。", "Tap to pause or play. ")+(postLive?word("小红书实况笔记 · ", "Xiaohongshu Live Photo · "):"")+(saveLive?word("可存为 Live 图。", "Save as a Live Photo. "):word("可保存 3 秒", "Save a 3-second")+(moving.blob.type==="video/mp4"?" MP4":" WebM")+word(" 视频。", " video. "))+(miniTool?word("发微信时请从相册选视频。", "Choose the video from Photos in WeChat."):word("系统分享不支持时，请保存后再发送。", "If sharing is unavailable, save first."));
    setSharing(false);
  } catch {
    if(valid()) {
      selectShareType(true);
      shareMessage.textContent=word("动态生成中断，请保持页面可见再试，也可以保存静态闪卡。", "Keep this page visible and try again, or save a still card.");
    }
  }
}
async function nativeMotion(action,code,valid) {
  if(!moving || !valid())return "";
  if((action==="post" && postLive) || (action==="save" && saveLive)) {
    const [url,video_url]=await Promise.all([mediaPath(moving.cover),mediaPath(moving.blob)]);
    if(!valid())return "";
    if(action==="post"){
      await miniTool.postNote({pageType:"slides_edit",content:shareWords(code),mediaInfo:{live_photo_resources:[{url,video_url}]}});
      return "";
    }
    const saved=await miniTool.saveMediaToPhotosAlbum({items:[{type:"livePhoto",coverFilePath:url,videoFilePath:video_url}]}).catch(()=>({}));
    if(!valid())return "";
    if(saved.results?.[0]?.errCode===0)return word("Live 图已保存到相册。", "Live Photo saved.");
    saveLive=false;$("#saveShared").textContent=word("保存视频", "Save video");
    $("#cardInfo").textContent=word("未能保存 Live 图，可改存动态视频。", "Couldn’t save Live Photo. Save the video instead.");
    return word("请检查相册权限或点「保存视频」。", "Check Photos access or tap Save video.");
  }
  const result=await miniAction(action==="friend"?"save":action,moving.blob,code,valid);
  return action==="friend" && result===word("已保存到相册", "Saved to Photos")?word("视频已存好，到微信从相册选择视频即可。", "Saved. Choose the video from Photos in WeChat."):result;
}

function setSharing(value) {
  shareBusy=value;
  for(const b of document.querySelectorAll("#sendPane button")) b.disabled=value;
  if(!value) {
    $("#shareMotion").disabled=$("#shareReverse").disabled=$("#shareStyled").disabled=!cardBlob;
    for(const b of document.querySelectorAll(".sendActions button")) b.disabled=clipLive?!moving:selectedCard && !cardBlob;
  }
}
const cardSides=[];
let selectedBack=false;
function selectShareType(card,back=false) {
  clipLive=false;clipPending?.stop();foilVideo.pause();foilVideo.hidden=true;
  $("#shareMotion").setAttribute("aria-pressed","false");
  $("#postRed").textContent=word("发小红书", "Xiaohongshu");
  $("#shareFriend").textContent=miniTool?word("分享给朋友", "Share"):word("微信 / 分享", "Share");
  selectedCard=card;
  selectedBack=back;
  cardBlob=cardSides[+back]?.blob || null;
  cardURL=cardSides[+back]?.url || "";
  if(cardURL)$("#cardView").src=cardURL;
  shareMessage.textContent="";
  $("#shareStyled").setAttribute("aria-pressed",String(card && !back));
  $("#shareReverse").setAttribute("aria-pressed",String(card && back));
  $("#shareClean").setAttribute("aria-pressed",String(!card));
  $("#cardView").hidden=!card || !cardBlob;
  $("#cleanNote").hidden=card && !!cardBlob;
  $("#cleanNote").textContent=card?word("正在生成闪卡…", "Making your card…"):word("分享刚刚拍下的", "Share your ")+(movie.hidden?word("照片", "photo"):word("视频", "video"))+word("，画面里没有二维码或署名。", " without a QR or credit.");
  $("#saveShared").textContent=card?back?word("保存背面", "Save back"):word("保存正面", "Save front"):movie.hidden?word("保存照片", "Save photo"):word("保存视频", "Save video");
  $("#cardInfo").textContent=!card?shareWords(currentStyle()):back?word("朋友打开 Glint，点「同款码」识别背面或输入短码。", "In Glint, open Style code to scan this QR or enter the code."):word("正面已印小工具名和同款码，分享这一张就够了。", "The front includes Glint and the style code. You can share it on its own.");
  setSharing(false);
}
$("#shareStyled").onclick=()=>selectShareType(true);
$("#shareReverse").onclick=()=>selectShareType(true,true);
$("#shareClean").onclick=()=>selectShareType(false);
setupFilms();buildPapers();
if(!canRecord){
  $("#makeFoil small").textContent=word("5 款闪膜 · 轻点翻面", "5 foils · Tap to flip");
  $("#foilSend").lastChild.textContent=word("分享", "Share");
}
$("#shareMotion").hidden=!canRecord;
$("#shareMotion").onclick=startMotionShare;
$("#foilSend").onclick=$("#send").onclick=async event=>{
  const wantMotion=event.currentTarget===$("#foilSend") && canRecord;
  if(!openSheet(true)) return;
  const id=sheetEpoch;
  const code=currentStyle();
  $("#styleCode").value=code;
  selectShareType(true,!wantMotion && !studio.hidden && reverseSide);
  if(wantMotion)$("#cleanNote").textContent=word("正在准备动态闪卡…", "Preparing motion…");
  try {
    if(movie.hidden) await still.decode();
    if(id!==sheetEpoch) return;
    if(!movie.hidden && !lenses.length)await sampleMovie();
    if(id!==sheetEpoch)return;
    if(!foilPrint || (!movie.hidden && studio.hidden))foilPrint=freshPrint();
    const faces=await Promise.all([printBlob(false),printBlob(true)]);
    if(id!==sheetEpoch) return;
    for(const blob of faces)cardSides.push({blob,url:URL.createObjectURL(blob)});
    if(!shareBusy || !selectedCard) {
      const busy=shareBusy;
      selectShareType(selectedCard,selectedBack);
      if(busy)setSharing(true);
      else if(wantMotion && selectedCard && !selectedBack)startMotionShare();
    }
  } catch {
    if(id===sheetEpoch) {
      selectShareType(false);
      shareMessage.textContent=word("暂时无法制卡，可分享原片和同款码。", "Share the original and style code instead.");
    }
  }
};
async function miniVersion() {
  function version(options) {
    const n=Number(options?.miniToolEnv?.buildVersion);
    return Number.isSafeInteger(n) && n>=1000000 ? Math.floor(n/1000):0;
  }
  const v=version(window.xhs?.launchOptions);
  if(v) return v;
  try {return version(await miniTool.getLaunchOptions());} catch {return 0;}
}
async function mediaPath(blob) {
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
  if(blob.size>600000 && typeof miniTool.writeTempFile==="function" && !blob.type.includes("webm")) {
    return (await miniTool.writeTempFile({data})).filePath;
  }
  return data;
}
async function miniAction(action,blob,code,valid) {
  const version=await miniVersion();
  const video=blob.type.startsWith("video/");
  if(!valid()) return;
  if(action==="friend" && video) return word("请先保存视频，再到微信选择视频发送。", "Save the video first, then share it from WeChat.");
  if(action==="friend" && (version<9530 || typeof miniTool.share!=="function"))
    return word("当前客户端无法分享，先保存到相册再发给朋友。", "Save to Photos before sharing.");
  if(action==="post" && (!version || typeof miniTool.postNote!=="function"))
    return word("当前客户端无法打开笔记编辑器，请保存后到小红书发布。", "Save first, then post via Xiaohongshu.");
  const path=await mediaPath(blob);
  if(!valid()) return;
  if(action==="post") {
    await miniTool.postNote({pageType:video?"video_publish":"photo_publish",
      content:shareWords(code),
      mediaInfo:video?{video_resources:[{video_url:path}]}:{image_resources:[{url:path}]}});
    return "";
  }
  if(action==="friend") {
    await miniTool.share({type:"image",image_resource:path});
    return word("站外分享可能使用页面截图。发原图到微信，请先保存到相册。", "WeChat may show a screenshot. Save the original to Photos first.");
  }
  if(version>=9560 && typeof miniTool.saveMediaToPhotosAlbum==="function") {
    const result=await miniTool.saveMediaToPhotosAlbum({items:[{type:video?"video":"image",filePath:path}]});
    if(result.results?.[0]?.errCode!==0) throw Error(word("保存失败", "Save failed"));
  } else if(!video && version>=9420 && typeof miniTool.saveImageToPhotosAlbum==="function")
    await miniTool.saveImageToPhotosAlbum({filePath:path});
  else return word("当前客户端不支持保存这类文件，请更新小红书。", "Update Xiaohongshu to save this file.");
  return word("已保存到相册", "Saved to Photos");
}
async function sendAction(action,original=false) {
  if(shareBusy) return;
  const card=!original && selectedCard;
  const motion=card && clipLive;
  const blob=motion?moving?.blob:card?cardBlob:sharedBlob;
  if(!blob) return;
  const code=currentStyle();
  const filename=motion?"Glint-"+code+(blob.type==="video/mp4"?".mp4":".webm"):card?foilName(code,selectedBack):save.download;
  const token=sheetEpoch, proofId=shotID;
  const valid=()=>token===sheetEpoch && proofId===shotID && captureOpen;
  let message="";
  setSharing(true);
  if(!original) shareMessage.textContent="";
  try {
    if(miniTool) {
      message=motion?await nativeMotion(action,code,valid):await miniAction(action,blob,code,valid);
    } else if(action==="save") {
      const anchor=document.createElement("a");
      anchor.href=motion?moving.url:card?cardURL:shotURL;
      anchor.download=filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
    } else {
      const target=action==="post"?word("小红书", "Xiaohongshu"):word("微信", "WeChat");
      const file=new File([blob],filename,{type:blob.type.split(";")[0]});
      let payload={files:[file],title:toolTitle,text:shareWords(code)};
      if(navigator.canShare && !navigator.canShare(payload))payload={files:[file]};
      if(navigator.share && (!navigator.canShare || navigator.canShare(payload))) {
        await navigator.share(payload);
      } else message=word("这里不能直接发到", "Can’t share directly to ")+target+word("。点「", ". Tap “")+$("#saveShared").textContent+word("」，再到", "” and select the file in ")+target+word("选择保存的文件。", ".");
    }
  } catch(error) {
    if(error.name!=="AbortError") message=action==="save"?word("保存失败，请检查相册权限或换个浏览器。", "Check download permissions or try another browser."):word("无法唤起分享，请先保存再发送。", "Sharing unavailable. Save first, then send.");
  } finally {
    if(valid()) {
      setSharing(false);
      if(original) { if(message) hint(message); }
      else shareMessage.textContent=message;
    }
  }
}
$("#postRed").onclick=()=>sendAction("post");
$("#shareFriend").onclick=()=>sendAction("friend");
$("#saveShared").onclick=()=>sendAction("save");
save.addEventListener("click",event=>{
  if(miniTool) {event.preventDefault();sendAction("save",true);}
});

function pause() {
  if(!studio.hidden) {stopFoilSensor();foilCaption()}
  hush();
  if (recording) finishClip();
  clearPress();
  release();
  endGesture();
  if (listening || gravityButton.disabled) stopGravity();
  if (mic || pendingMic) {
    stopMic();
    status.textContent=idleMessage();
  }
  cancelAnimationFrame(frame);
  lastFrame=frame=0;
}
function show() {
  if(opening) prepareSound();
  resize();
  tick();
}
window.addEventListener("pagehide",pause);
window.addEventListener("pageshow",show);
document.addEventListener("visibilitychange",()=>document.hidden ? pause() : show());
window.addEventListener("resize",resize);
updateLens();
makeStrip();
$("#thumb").src=photo.src;
main.classList.toggle("opening",opening);
welcome.hidden=!opening;
chromePanel.inert=opening;
resetScene();
if (!opening) micGuide();
if (photo.complete) show();
else photo.addEventListener("load",show,{once:true});
