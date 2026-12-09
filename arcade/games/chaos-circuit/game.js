import * as pc from './vendor/playcanvas.mjs';
// CHAOS CIRCUIT REDLINE / isolated V2: original Blender GLB cars and buildings.
// Uses PlayCanvas 2.23.3 recovered from the verified ShanX Streets pipeline.
const $ = id=>document.getElementById(id),clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),lerp=(a,b,t)=>a+(b-a)*clamp(t,0,1);
const canvas=$('game');
const app=new pc.Application(canvas,{graphicsDeviceOptions:{alpha:false,antialias:true,preserveDrawingBuffer:false}});
app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
app.setCanvasResolution(pc.RESOLUTION_AUTO);
app.graphicsDevice.maxPixelRatio=Math.min(window.devicePixelRatio||1,1.5);
app.scene.ambientLight=new pc.Color(.61,.67,.77);
app.start();
const white=new pc.Color(1,1,1);
function rgb(hex){return new pc.Color(((hex>>16)&255)/255,((hex>>8)&255)/255,(hex&255)/255);}
function material(hex,gloss=.4,metal=.1,emissive=0){
 const m=new pc.StandardMaterial();m.diffuse=rgb(hex);m.metalness=metal;m.gloss=gloss;
 if(emissive){m.emissive=rgb(hex);m.emissiveIntensity=emissive;}m.update();return m;
}
const asphalt=material(0x1b242f,.15),shoulder=material(0x273845,.28),lane=material(0xcddfe5,.46),accent=material(0xf8c057,.45),steel=material(0x536c79,.55,.68),pylon=material(0xff8b2d,.2),neonA=material(0x27edff,.65,.12,1.5),neonB=material(0xf43cfc,.65,.14,1.6),ground=material(0x2d4351,.1);
const camera=new pc.Entity('Low chase camera');camera.addComponent('camera',{clearColor:rgb(0x7facc1),fov:74,nearClip:.12,farClip:460});
app.root.addChild(camera);camera.setPosition(0,3.25,10.2);camera.lookAt(0,1,-18);
const sunlight=new pc.Entity('Golden hour key');sunlight.addComponent('light',{type:'directional',color:new pc.Color(1,.91,.77),intensity:2.5,castShadows:false});sunlight.setEulerAngles(38,24,0);app.root.addChild(sunlight);
const fill=new pc.Entity('Cool fill');fill.addComponent('light',{type:'directional',color:new pc.Color(.45,.81,1),intensity:.65,castShadows:false});fill.setEulerAngles(18,-120,0);app.root.addChild(fill);
function primitive(name,type,parent,xyz,scale,mat,angle){
 const e=new pc.Entity(name);e.addComponent('render',{type,material:mat});e.setLocalPosition(...xyz);e.setLocalScale(...scale);
 if(angle)e.setLocalEulerAngles(...angle);parent.addChild(e);return e;
}
const root=new pc.Entity('REDLINE RACETRACK');app.root.addChild(root);
const road=[],streaks=[],towers=[],city=[],traffic=[],sparks=[];
const RLEN=64,RCNT=7;
// Detailed asphalt, reflective paint and road grain are ONE tiled material,
// not hundreds of boxy lane-marker meshes. Built locally and self-contained.
const roadTexCanvas=document.createElement('canvas');roadTexCanvas.width=512;roadTexCanvas.height=1024;
const ctx=roadTexCanvas.getContext('2d');
ctx.fillStyle='#26303b';ctx.fillRect(0,0,512,1024);
for(let j=0;j<6000;j++){let xx=(j*2531+137)%512, yy=(j*4421+83)%1024;ctx.fillStyle=j%4?'#313943':'#202831';ctx.fillRect(xx,yy,1+(j%4),1+(j%5))}
ctx.fillStyle='#f0ce75';ctx.fillRect(35,0,7,1024);ctx.fillRect(469,0,7,1024);
ctx.fillStyle='#e5ebed';for(let yy=8;yy<1024;yy+=138){ctx.fillRect(176,yy,5,73);ctx.fillRect(336,yy,5,73)}
for(let yy=0;yy<1024;yy+=87){ctx.fillStyle='#76818b';ctx.fillRect(48,yy,8,36);ctx.fillRect(460,yy,8,36)}
const tex=new pc.Texture(app.graphicsDevice,{width:512,height:1024,format:pc.PIXELFORMAT_R8_G8_B8_A8,mipmaps:true,addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT});
tex.setSource(roadTexCanvas);asphalt.diffuse=rgb(0xffffff);asphalt.diffuseMap=tex;asphalt.update();
for(let k=0;k<RCNT;k++){
 const seg=new pc.Entity('textured rapid road tile '+k);root.addChild(seg);seg.setLocalPosition(0,0,34-RLEN*k);
 primitive('PBR textured tarmac','box',seg,[0,-.16,0],[13.7,.24,RLEN+.5],asphalt);
 for(const s of [-1,1]){
  primitive('highway curved guardrail','box',seg,[s*7.0,.29,0],[.25,.58,RLEN],steel);
  primitive('side landscape','box',seg,[s*13,-.49,0],[10,.30,RLEN],ground);
 }
 road.push(seg);
}
for(let k=0;k<36;k++){
 let e=primitive('speed optical streak','box',root,[k%2?5.8:-5.8,.025,-310+(k*10)],[.06,.013,3],k%2===0?neonA:accent);
 e.enabled=false;streaks.push(e);
}
for(let k=0;k<9;k++){
 let g=new pc.Entity('overhead redline arch '+k);root.addChild(g);g.setLocalPosition(0,0,-320+90*k);
 for(const s of [-1,1]){
  primitive('lit arch pillar','box',g,[s*7.4,3.25,0],[.14,6.5,.15],s>0?neonA:neonB);
  primitive('cross lit track fence','box',g,[s*7.65,.7,0],[.22,1.0,.35],steel);
 }
 primitive('lit overhead arch','box',g,[0,6.55,0],[15,.16,.17],neonB);
 primitive('top gantry facing','box',g,[0,6.18,0],[3.2,.67,.2],steel);
 g.enabled=false;towers.push(g);
}
// Real HUD MPH values; conversion to meters-per-second occurs in tick().
const styleLevels=[
 {name:'CITY SPRINT',distance:2200,target:152,boost:224,sky:0x84b3cc,ground:0x37535b,spawn:65},
 {name:'HIGHWAY HAVOC',distance:2650,target:174,boost:248,sky:0x90a5b1,ground:0x3a4648,spawn:57},
 {name:'NEON VELOCITY',distance:3100,target:190,boost:268,sky:0x0f1329,ground:0x151a30,spawn:52}
];
let seed=113;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
let level=0,unlocked=clamp(Number(localStorage.getItem('x13-chaos-redline-unlocked')||0),0,2);
const bests=[0,1,2].map(i=>Number(localStorage.getItem('x13-chaos-redline-best-'+i)||0));
let state='loading',countdown=0,time=0,progress=0,speed=0,nitro=85,health=100,score=0,
 near=0,passes=0,spawnAt=145,flash=0,callout=0,wiggle=0;
let x=0,lateral=0,car=null,cityModel=null,vehicleAsset=null,trafficAsset=null;
const btns={left:false,right:false,brake:false,nitro:false};
let highFps=0,fpsC=0,fpsT=0;
const telemetry={ready:false,frameRate:0,visual:'Blender GLB, PlayCanvas',version:'redline-v2',errors:[]};
window.__CHAOS_REDLINE_QA__=telemetry;
function showError(s){telemetry.errors.push(s);$('loading').textContent='3D LOAD FAILED: '+s;console.error(s);}
function placeCity(){
 if(!cityModel)return;
 for(let i=0;i<city.length;i++){
  const a=city[i],s=i%2===0?1:-1,k=Math.floor(i/2);
  a.setLocalPosition(s*27,0,-275+k*94);
  a.setLocalEulerAngles(0,s===1?0:180,0);
 }
}
function createCarMesh(asset){return asset.resource.instantiateRenderEntity({castShadows:false});}
function tryReady(){
 if(!car||!cityModel||!trafficAsset)return;
 $('loading').style.display='none';
 state='menu';telemetry.ready=true;
 updatePreview();placeCity();applyLevel();
}
app.assets.loadFromUrl('./assets/viper_gt_v3.glb','container',(err,asset)=>{
 if(err){showError('Viper GT model: '+err);return}
 vehicleAsset=asset;car=createCarMesh(asset);car.name='VIPER GT V3 SHARP-BODY SPORT COUPE';app.root.addChild(car);
 car.setLocalScale(1.02,1.02,1.02);car.setLocalPosition(0,.08,3);
 tryReady();
});
app.assets.loadFromUrl('./assets/traffic_sedan_v3.glb','container',(err,asset)=>{
 if(err){showError('Real 3D traffic sedan: '+err);return}
 trafficAsset=asset;
 const colors=[0xeccc40,0x5e7cd9,0xbdbdc1,0x3ecfa8,0xdd6c3e,0x9f72dd,0xb2b7c5,0xee6f91,0x479edb,0xabbf41];
 for(let i=0;i<10;i++){
  const clone=createCarMesh(asset);clone.name='MODELED TRAFFIC SEDAN '+i;app.root.addChild(clone);clone.enabled=false;clone.setLocalScale(1,1,1);
  for(const component of clone.findComponents('render')){
   for(const mi of component.meshInstances||[]){
    if(mi.material?.name?.includes('SEDAN NAVY')){
     const m=mi.material.clone();m.diffuse=rgb(colors[i]);m.update();mi.material=m;
    }
   }
  }
  traffic.push({obj:clone,z:-200,x:0,baseX:0,active:false,cone:false,near:false,
   driverId:i,phase:i*.67,speedMph:0,cruiseMph:0,accelerationMph:13+i*1.8,
   targetLane:0,laneCooldown:3+i*.4,passed:false});
 }
 tryReady();
});
app.assets.loadFromUrl('./assets/city_strip_opt.glb','container',(err,asset)=>{
 if(err){showError('Architectural environment: '+err);return}
 cityModel=asset;
 for(let i=0;i<8;i++){
  const e=asset.resource.instantiateRenderEntity({castShadows:false});e.name='Blender textured building strip '+i;app.root.addChild(e);e.setLocalScale(.9,.9,.9);city.push(e);
 }
 tryReady();
});
const cones=[];
for(let i=0;i<6;i++){
 const g=new pc.Entity('Dynamic construction hazard '+i);app.root.addChild(g);
 primitive('orange traffic cone body','cone',g,[0,.6,0],[.7,1.25,.7],pylon);
 primitive('impact base','cylinder',g,[0,.12,0],[1.2,.2,1.2],steel);
 g.enabled=false;cones.push({obj:g,z:-200,x:0,active:false,cone:true,near:false,baseX:0});
}
const hazards=[...traffic,...cones];
for(let i=0;i<26;i++){
 let e=primitive('gold sparks','sphere',app.root,[0,-20,0],[.09,.09,.09],i%3===0?neonA:accent);
 e.enabled=false;sparks.push({obj:e,t:0,vx:0,vy:0,vz:0});
}
function labelToast(s){$('callout').textContent=s;callout=1.2;}
function applyLevel(){
 const a=styleLevels[level];
 $('levelName').textContent=a.name;
 camera.camera.clearColor=rgb(a.sky);
 ground.diffuse=rgb(a.ground);ground.update();
 app.scene.ambientLight=level===2?new pc.Color(.27,.35,.62):new pc.Color(.61,.67,.77);
 sunlight.light.intensity=level===2?.62:level===1?1.75:2.5;
 for(let e of towers)e.enabled=level===2;
 for(let e of streaks)e.enabled=level===2;
 for(let e of city)e.enabled=level!==1;
 $('start').textContent='IGNITE '+a.name+' ▶';
 document.querySelectorAll('.track').forEach(b=>{const i=Number(b.dataset.track);b.disabled=i>unlocked;b.classList.toggle('selected',i===level);b.innerHTML=String(i+1).padStart(2,'0')+'<br>'+styleLevels[i].name+(i>unlocked?' 🔒':'')});
}
function updatePreview(){if(car)car.setLocalPosition(0,.15,3)}
const MILES_PER_HOUR_TO_SCENE_MPS=.44704*1.27;
const TRAFFIC_LANES=[-4.35,-1.48,1.48,4.35];
const TRAFFIC_CRUISE_MPH=[43,56,72,87,103,116,135,153,175,198];
function configureDriver(t,cruise,lane,depth){
 // Independent traffic vehicle: acceleration, momentum, target speed and lane.
 t.cruiseMph=cruise;
 t.speedMph=Math.max(22,cruise-(8+t.driverId%4*3));
 t.accelerationMph=8+t.driverId*2.9;
 t.x=TRAFFIC_LANES[lane];t.baseX=t.x;
 t.targetLane=lane;t.z=depth;t.phase=t.driverId*.73;t.near=false;t.passed=false;
 t.laneCooldown=3.3+t.driverId*.51;
 t.active=true;t.obj.enabled=true;
 t.obj.setLocalPosition(t.x,0,t.z);t.obj.setLocalEulerAngles(0,180,0);
}
function setupRace(){
 if(!telemetry.ready)return;
 applyLevel();seed=2266+1000*level;countdown=1.8;state='countdown';time=0;progress=0;speed=0;nitro=95;health=100;score=0;near=0;passes=0;spawnAt=85;flash=0;wiggle=0;x=0;lateral=0;clearButtons();
 road.forEach((e,i)=>e.setLocalPosition(0,0,34-RLEN*i));
 for(let i=0;i<city.length;i++){const s=i%2===0?1:-1,k=Math.floor(i/2);city[i].setLocalPosition(s*27,0,-275+k*94)}
 towers.forEach((e,i)=>e.setLocalPosition(0,0,-320+90*i));
 streaks.forEach((e,i)=>e.setLocalPosition(i%2?5.8:-5.8,.025,-310+(i*10)));
 hazards.forEach(t=>{t.active=false;t.obj.enabled=false;t.near=false});
 // Traffic is visible from the opening seconds, not a cone-only course.
 for(let i=0;i<5;i++){
   // Starts include slow commuter cars, normal traffic AND faster drivers.
   const cruise=[42,68,91,128,184][i]+level*4;
   configureDriver(traffic[i],cruise,(i+1)%4,-38-i*32);
 }

 $('menu').classList.add('hidden');$('paused').classList.add('hidden');$('results').classList.add('hidden');$('hud').classList.add('show');$('count').classList.add('show');$('flash').style.opacity=0;
}
function clearButtons(){for(let k in btns){btns[k]=false;$(k).classList.remove('active')}}
function menu(){state='menu';clearButtons();$('hud').classList.remove('show');$('paused').classList.add('hidden');$('results').classList.add('hidden');$('count').classList.remove('show');$('menu').classList.remove('hidden');applyLevel()}
function pause(){if(state==='race'){state='pause';clearButtons();$('paused').classList.remove('hidden')}else if(state==='pause'){state='race';$('paused').classList.add('hidden')}}
function fmt(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0')+'.'+Math.floor((s%1)*10)}
function end(won){
 state='result';clearButtons();$('hud').classList.remove('show');$('results').classList.remove('hidden');
 $('resultTag').textContent=won?'FINISH LINE BROKEN':'CAR TOTALED';
 $('resultTitle').textContent=won?(level===2?'SPEED CHAMPION!':styleLevels[level].name+' CLEARED!'):'REDLINE FAILED!';
 $('resultInfo').textContent=won?'The faster you drive, the better you score. A new circuit opens with every win.':'Stay ahead of the hazards. Steer early and use BRAKE when necessary.';
 if(won){if(!bests[level]||time<bests[level]){bests[level]=time;try{localStorage.setItem('x13-chaos-redline-best-'+level,String(time))}catch{}}if(level<2){unlocked=Math.max(unlocked,level+1);try{localStorage.setItem('x13-chaos-redline-unlocked',String(unlocked))}catch{}}}
 $('resultTime').textContent=fmt(time);$('resultScore').textContent=String(Math.floor(score));$('resultBest').textContent=bests[level]?fmt(bests[level]):'--';$('next').style.display=won&&level<2?'block':'none';
}
function spawn(){
 const cone=random()<(level===0?.12:level===1?.09:.06),pool=cone?cones:traffic;
 const o=pool.find(t=>!t.active);if(!o)return;
 const lane=Math.floor(random()*TRAFFIC_LANES.length);
 if(cone){
   o.x=TRAFFIC_LANES[lane];o.baseX=o.x;o.z=-155-random()*52;
   o.active=true;o.near=false;o.obj.enabled=true;o.obj.setLocalPosition(o.x,0,o.z);
 }else{
   // Traffic speeds are assigned independently of the player's driving speed.
   const cruise=TRAFFIC_CRUISE_MPH[Math.floor(random()*TRAFFIC_CRUISE_MPH.length)]+level*5;
   configureDriver(o,cruise,lane,-135-random()*55);
 }
}
function sparkBurst(){let count=0;for(let s of sparks){if(count++>=18)break;s.obj.enabled=true;s.t=.4+random()*.45;s.vx=(random()-.5)*13;s.vy=3+random()*9;s.vz=(random()-.5)*13;s.obj.setPosition(x,.5,3)}}
function collision(t){t.active=false;t.obj.enabled=false;health=clamp(health-(t.cone?18:30),0,100);speed*=.44;wiggle=.55;flash=.85;sparkBurst();labelToast('IMPACT -'+(t.cone?18:30)+' HP');if(health<=0)end(false)}
let uiclock=0;
app.on('update',(rawDt)=>{
 const dt=clamp(rawDt||.016,.006,.12);
 telemetry.frames=(telemetry.frames||0)+1;telemetry.state=state;telemetry.currentSpeed=Math.round(speed);telemetry.activeLevel=level;telemetry.activeTraffic=traffic.filter(t=>t.active).length;
 telemetry.activeCones=cones.filter(t=>t.active).length;
 telemetry.passes=passes;
 telemetry.progress=Math.round(progress);
 telemetry.vehicleVelocities=traffic.filter(t=>t.active).map(t=>Math.round(t.speedMph));
 telemetry.vehicleRelativePositions=traffic.filter(t=>t.active).map(t=>Math.round(t.z));
 fpsT+=dt;fpsC++;if(fpsT>=1.8){telemetry.frameRate=Math.round(fpsC/fpsT);fpsT=0;fpsC=0}
 if(state==='countdown'){countdown-=dt;$('count').textContent=countdown>0?Math.ceil(countdown):'GO!';if(countdown<-.22){$('count').classList.remove('show');state='race'} }
 if(state!=='race'){
  if(car&&state==='menu'){car.setLocalEulerAngles(0,Math.sin(performance.now()*.0003)*4,0);camera.setPosition(0,3.4,11);camera.lookAt(0,1.05,-17);}
  return;
 }
 const a=styleLevels[level];time+=dt;
 const boost=btns.nitro&&nitro>1&&speed>70;
 const requested=btns.brake?48:boost?a.boost:a.target;
 speed=lerp(speed,requested,dt*(btns.brake?4.8:2.35));
 if(boost)nitro=clamp(nitro-42*dt,0,100);else nitro=clamp(nitro+7.2*dt,0,100);
 const steer=Number(btns.right)-Number(btns.left);
 lateral=lerp(lateral,steer*(boost?14:17.5),dt*10);
 x=clamp(x+lateral*dt,-4.9,4.9);
 // Accurate miles/hour -> meters/second; 1.27 cinematic track scale makes
 // roadside geometry and hazards pass quickly enough to FEEL the speed.
 const move=speed*MILES_PER_HOUR_TO_SCENE_MPS*dt;
 progress+=move;score+=move*(boost?3.5:1.4);
 for(const seg of road){let p=seg.getLocalPosition();let z=p.z+move;if(z>77)z-=RLEN*RCNT;seg.setLocalPosition(0,0,z)}
 for(const g of city){let p=g.getLocalPosition(),z=p.z+move;if(z>110)z-=94*4;g.setLocalPosition(p.x,0,z)}
 for(const t of towers){let z=t.getLocalPosition().z+move;if(z>105)z-=90*towers.length;t.setLocalPosition(0,0,z)}
 for(const s of streaks){let p=s.getLocalPosition(),z=p.z+move*1.23;if(z>40)z-=360;s.setLocalPosition(p.x,p.y,z)}
 if(progress>spawnAt){spawn();spawnAt+=a.spawn+random()*21}
 for(const t of hazards){
  if(!t.active)continue;
  const previousZ=t.z;
  if(t.cone){
    // Roadside cone remains stationary in the world.
    t.z+=move;
  }else{
    // Each autonomous car accelerates at its own rate toward its own cruise MPH.
    // Player brake makes faster traffic pull away; boost catches slower vehicles.
    t.speedMph=lerp(t.speedMph,t.cruiseMph,dt*t.accelerationMph/35);
    t.z+=(speed-t.speedMph)*MILES_PER_HOUR_TO_SCENE_MPS*dt;
    t.laneCooldown-=dt;
    if(t.laneCooldown<=0 && t.z < -19 && random()<.38){
      const choices=TRAFFIC_LANES.map((lane,i)=>i).filter(i=>
        i!==t.targetLane && Math.abs(i-t.targetLane)===1 &&
        traffic.every(other=>other===t||!other.active||other.targetLane!==i||Math.abs(other.z-t.z)>15)
      );
      if(choices.length)t.targetLane=choices[Math.floor(random()*choices.length)];
      t.laneCooldown=3.5+random()*5.5;
    }else if(t.laneCooldown<=0)t.laneCooldown=2+random()*3;
    const targetX=TRAFFIC_LANES[t.targetLane];
    t.x=lerp(t.x,targetX,dt*(.65+(t.driverId%4)*.18));
    t.obj.setLocalEulerAngles(0,180+(targetX-t.x)*-7,0);
  }
  t.obj.setLocalPosition(t.x,0,t.z);
  // Collision is only based on actual separation in world-relative coordinates.
  if(t.z>-.1&&t.z<6.9&&Math.abs(t.x-x)<(t.cone?1.05:1.52)){collision(t);continue}
  if(!t.near && previousZ<8 && t.z>=8 && Math.abs(t.x-x)>=1.52 && Math.abs(t.x-x)<2.65){
    t.near=true;score+=350;near++;nitro=clamp(nitro+19,0,100);labelToast('NEAR MISS +350');
  }
  if(!t.cone && !t.passed && previousZ<7 && t.z>=7){
    t.passed=true;passes++;score+=225;nitro=clamp(nitro+5,0,100);labelToast('OVERTAKE +225');
  }
  // Despawn both vehicles passed by player and faster cars that escaped ahead.
  if(t.z>39 || (!t.cone && t.z< -330)){t.active=false;t.obj.enabled=false}
 }
 for(let s of sparks){if(s.t<=0)continue;s.t-=dt;if(s.t<=0){s.obj.enabled=false;continue}
 let p=s.obj.getPosition();s.vy-=21*dt;s.obj.setPosition(p.x+s.vx*dt,p.y+s.vy*dt,p.z+s.vz*dt);s.obj.setLocalScale(.1*s.t,.1*s.t,.1*s.t)}
 if(car){car.setLocalPosition(x,.14+Math.sin(time*24)*.016,3);car.setLocalEulerAngles(steer*.4,-lateral*1.14,-lateral*.50)}
 const fov=boost?94:79+Math.min(12,speed/22);
 camera.camera.fov=lerp(camera.camera.fov,boost?94:79+Math.min(12,speed/22),dt*7);
 wiggle=Math.max(0,wiggle-dt);
 let shake=wiggle?((random()-.5)*wiggle*.8):0;
 const eyex=x*.62 + shake,eyez=boost?8.25:9.2,eyey=boost?2.8:3.18;
 let camPos=camera.getPosition();camera.setPosition(lerp(camPos.x,eyex,dt*8),lerp(camPos.y,eyey,dt*6),lerp(camPos.z,eyez,dt*7));camera.lookAt(x*.2,.93,-27);
 $('rush').style.opacity=String(boost?.6:clamp((speed-170)/550,.02,.30));
 if(flash>0){flash=Math.max(0,flash-dt*3);$('flash').style.opacity=String(flash*.48)}
 if(callout>0){callout=Math.max(0,callout-dt);$('callout').style.opacity=String(Math.min(1,callout*3))}else $('callout').style.opacity='0';
 uiclock+=dt;
 if(uiclock>=.095){uiclock=0;$('speedNum').textContent=String(Math.round(speed));$('nitroFill').style.width=nitro+'%';$('healthFill').style.width=health+'%';$('progFill').style.width=clamp(100*progress/a.distance,0,100)+'%';$('clock').textContent=fmt(time);$('score').textContent=String(Math.floor(score)).padStart(5,'0');$('near').textContent=near;$('passes').textContent=passes}
 if(progress>=a.distance)end(true);
});
$('start').addEventListener('click',setupRace);$('retry').addEventListener('click',setupRace);$('home').addEventListener('click',menu);$('next').addEventListener('click',()=>{level++;setupRace()});$('pause').addEventListener('click',pause);$('resume').addEventListener('click',pause);$('quit').addEventListener('click',menu);
document.querySelectorAll('.track').forEach(e=>e.addEventListener('click',()=>{const l=Number(e.dataset.track);if(l<=unlocked){level=l;applyLevel()}}));
for(const k in btns){const b=$(k);const set=v=>{btns[k]=v;b.classList.toggle('active',v)};b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);set(true)});b.addEventListener('pointerup',()=>set(false));b.addEventListener('pointercancel',()=>set(false));b.addEventListener('lostpointercapture',()=>set(false))}
const keyMap={KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyS:'brake',ArrowDown:'brake',Space:'nitro',ArrowUp:'nitro'};
addEventListener('keydown',e=>{const k=keyMap[e.code];if(k){e.preventDefault();btns[k]=true;$(k).classList.add('active')}if(e.code==='Escape'||e.code==='KeyP')pause()});
addEventListener('keyup',e=>{const k=keyMap[e.code];if(k){btns[k]=false;$(k).classList.remove('active')}});
addEventListener('blur',()=>{clearButtons();if(state==='race')pause()});
document.addEventListener('contextmenu',e=>e.preventDefault());
