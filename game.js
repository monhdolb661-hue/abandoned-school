import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const $ = id => document.getElementById(id);
const names = ["Rectr","Igris","Momie","Meowie","BL"];
const pics = ["rectr.jpg","igris.jpg","momie.jpg","meowie.jpg","bl_monster.jpg"];
let chosen = 0, started = false, hidden = false, flashlight = false, keys = 0, batteries = 0, floorNo = 15;
let socket = null, myId = null, peers = new Map(), lastSync = 0, moveTouch = {x:0,y:0}, running = false;
let audioCtx = null, master = null, musicGain = null, soundGain = null, monsterActive = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x080b10); scene.fog = new THREE.FogExp2(0x080b10, 0.012);
const camera = new THREE.PerspectiveCamera(76, innerWidth/innerHeight, .08, 500);
camera.position.set(0,1.7,0);
const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const renderer = new THREE.WebGLRenderer({antialias:false, powerPreference:"low-power", precision:"mediump"});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 0.85 : 1));
renderer.shadowMap.enabled = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$("game").appendChild(renderer.domElement);
const hemi = new THREE.HemisphereLight(0x8091a5,0x17120d,.48); scene.add(hemi);
const lamp = new THREE.PointLight(0xffd49a,1.1,22); lamp.position.set(0,3,0); scene.add(lamp);
const flashlightLight = new THREE.SpotLight(0xe8f1ff,0,42,Math.PI/8,.45,1.5); flashlightLight.castShadow=false; scene.add(flashlightLight); scene.add(flashlightLight.target);
const mat = (c,r=.9,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const wallMat=mat(0x34383b), floorMat=mat(0x44413a), darkMat=mat(0x16191c), woodMat=mat(0x49372a), metalMat=mat(0x4c555c,.5,.55);
const colliders=[], interactables=[], hideSpots=[], stairTriggers=[];
const builtFloors=new Set(), floorLights=new Map(); let buildFloorNo=15;
const boxGeometries = new Map();
function box(w,h,d,material,x,y,z,collide=true){
 const key=`${w}|${h}|${d}`;
 let geometry=boxGeometries.get(key);
 if(!geometry){geometry=new THREE.BoxGeometry(w,h,d);boxGeometries.set(key,geometry);}
 const o=new THREE.Mesh(geometry,material); o.position.set(x,y,z); scene.add(o);
 if(collide) colliders.push({x,z,w,d,minY:y-h/2,maxY:y+h/2,floor:Math.max(1,Math.min(15,15-Math.round(y/4.2)))}); return o;
}
function addFloor(n){
 const y=(15-n)*4.2;
 box(76,.35,76,floorMat,0,y,0,false);
 // ceiling slab and perimeter walls
 box(76,.25,76,darkMat,0,y+3.8,0,false);
 box(76,3.8,.7,wallMat,0,y+1.9,-38); box(76,3.8,.7,wallMat,0,y+1.9,38);
 box(.7,3.8,76,wallMat,-38,y+1.9,0); box(.7,3.8,76,wallMat,38,y+1.9,0);
 // central long corridor with classroom partitions and door gaps
 for(const wz of [-30,-18,-6,6,18]){box(.7,3.7,10,wallMat,-8,y+1.85,wz);box(.7,3.7,10,wallMat,8,y+1.85,wz);}
 for(let z=-30;z<=30;z+=12){
   box(5.1,3.7,.65,wallMat,-5.05,y+1.85,z); box(5.1,3.7,.65,wallMat,5.05,y+1.85,z);
   // doors / doorframes are suggested by dark openings; add classroom blocks behind corridor
   box(19,3.7,.55,wallMat,-22,y+1.85,z);
   box(19,3.7,.55,wallMat,22,y+1.85,z);
   // desks in rooms
   for(const side of [-1,1]) for(let j=0;j<2;j++){
     const desk=box(2.5,.22,1.4,woodMat,side*23,y+1.1,z+(j?3:-3),false);
     box(.16,1,.16,metalMat,desk.position.x-1,y+.55,desk.position.z-0.5,false);
     box(.16,1,.16,metalMat,desk.position.x+1,y+.55,desk.position.z+0.5,false);
   }
 }
 // stairs landing, stairwell shaft
 box(9,.3,9,darkMat,29,y+.1,29,false);
 for(let i=0;i<9;i++) box(7,.32,1.1,metalMat,29,y+.2+i*.34,24+i*.65,false);
 // Mobile performance: use ambient lighting instead of dozens of realtime point lights.
 // floor number sign
 const sign=box(2.2,1.2,.12,mat(0x8b7a58),0,y+2.7,-36.9,false);
 // Ceiling fixtures: only the current floor's lamps are energized.
 const lamps=[];
 for(const z of [-24,0,24]){
   const bulbMat=new THREE.MeshStandardMaterial({color:0x625d4c,emissive:0xffd28a,emissiveIntensity:0.0,roughness:.4});
   const bulb=new THREE.Mesh(new THREE.BoxGeometry(2.0,.12,.55),bulbMat); bulb.position.set(0,y+3.55,z); scene.add(bulb);
   const light=new THREE.PointLight(0xffd49a,0,15,2); light.position.set(0,y+3.25,z); scene.add(light);
   lamps.push({bulb,light,mat:bulbMat,base: z===0?1.25:.9,broken: (Math.floor(z/12)+n)%3===0});
 }
 floorLights.set(n,lamps);
 // Scattered old blood stains on the corridor floor.
 const bloodMat=new THREE.MeshBasicMaterial({color:0x4b080b,transparent:true,opacity:.78,depthWrite:false,side:THREE.DoubleSide});
 for(const [bx,bz,scale] of [[-3,-17,1.1],[4,11,.8],[1,27,1.25],[-4,-3,.55]]){
   const stain=new THREE.Mesh(new THREE.CircleGeometry(scale,12),bloodMat); stain.rotation.x=-Math.PI/2; stain.position.set(bx,y+.19,bz); stain.scale.set(1,.72,1); scene.add(stain);
 }
}
addFloor(15); builtFloors.add(15);
// ground exit vestibule
box(18,.4,12,woodMat,0, 60.5, -31,false);
box(5,3.5,.5,metalMat,0,62.5,-37,false);
const exitDoor=box(4,3.2,.3,mat(0x6d3329),0,62.5,-37,false);
// Prius 20 outside (simple recognizable blockout)
const car= new THREE.Group(); scene.add(car); car.position.set(12,61.7,-51);
const body=new THREE.Mesh(new THREE.BoxGeometry(5.2,1.15,9),mat(0x8e969b,.35,.35));body.position.y=.9;car.add(body);
const cabin=new THREE.Mesh(new THREE.BoxGeometry(4.1,1.25,4.5),mat(0x273a47,.3,.3));cabin.position.set(0,2,0);car.add(cabin);
for(const x of [-2.5,2.5])for(const z of [-2.8,2.8]){const wh=new THREE.Mesh(new THREE.CylinderGeometry(.62,.62,.35,20),darkMat);wh.rotation.z=Math.PI/2;wh.position.set(x,.55,z);car.add(wh);}
const carPrompt={kind:"car",x:12,z:-51,y:61.7,used:false};

// Player body is visible to other players; local camera is first-person.
const playerBody=new THREE.Group();scene.add(playerBody);
const bodyMesh=new THREE.Mesh(new THREE.CapsuleGeometry(.38,.85,4,8),mat(0x242a30));bodyMesh.position.y=1.05;playerBody.add(bodyMesh);
const headMesh=new THREE.Mesh(new THREE.SphereGeometry(.28,16,12),mat(0x8b5945));headMesh.position.y=1.82;playerBody.add(headMesh);
playerBody.visible=false;
const monster=new THREE.Group();scene.add(monster);
const monsterMat=mat(0x171719,.98), boneMat=mat(0x3c3a38);
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.55,1.5,5,9),monsterMat);torso.position.y=1.55;monster.add(torso);
const mHead=new THREE.Mesh(new THREE.SphereGeometry(.48,16,12),boneMat);mHead.position.y=2.75;monster.add(mHead);
for(const x of [-.62,.62]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.16,1.5,4,7),monsterMat);arm.position.set(x,1.6,0);arm.rotation.z=x*.45;monster.add(arm);const claw=new THREE.Mesh(new THREE.ConeGeometry(.13,.55,7),boneMat);claw.position.set(x*1.2,.65,.05);claw.rotation.z=Math.PI;monster.add(claw);}
for(const x of [-.2,.2]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.075,8,8),mat(0xff2211,.3));eye.position.set(x,2.82,-.4);monster.add(eye);}
monster.position.set(20, (15-15)*4.2, -20);

// Pickups and hiding places are generated only when a player reaches a floor.
function ensureFloor(f){
 if(builtFloors.has(f)) return;
 addFloor(f); builtFloors.add(f);
 addItemsForFloor(f); addHideSpotsForFloor(f);
}
function addItemsForFloor(f){
 const y=(15-f)*4.2;
 if([15,10,5].includes(f)){
   const x=f===15?-22:f===10?22:-22, z=f===15?-25:f===10?13:25;
   const k=new THREE.Mesh(new THREE.TorusGeometry(.28,.08,8,14),pickupMat); k.position.set(x,y+.9,z); k.rotation.x=Math.PI/2; scene.add(k); interactables.push({mesh:k,kind:"key",x,y:y+.9,z,used:false});
 }
 const bx=f%2?22:-22, bz=((f*13)%44)-22;
 const b=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.65,10),batteryMat); b.position.set(bx,y+.8,bz); scene.add(b); interactables.push({mesh:b,kind:"battery",x:bx,y:y+.8,z:bz,used:false});
}
function addHideSpotsForFloor(f){
 const y=(15-f)*4.2;
 for(const side of [-1,1]) for(const z of [-24,0,24]){
   const x=side*26;
   const bed=box(3.2,.65,5,metalMat,x,y+.45,z,false);
   box(3.2,.2,5,mat(0x454a4d),x,y+.9,z,false);
   hideSpots.push({x,z,y:y+1.7,type:"bed",used:false,mesh:bed});
   const locker=box(1.5,2.6,1.5,metalMat,side*33,y+1.3,z+4,false);
   hideSpots.push({x:side*33,z:z+4,y:y+1.7,type:"locker",used:false,mesh:locker});
 }
}
const pickupMat=mat(0xc6a34d,.45,.25), batteryMat=mat(0x7dcae8,.35,.3);
addItemsForFloor(15); addHideSpotsForFloor(15);
let player={x:0,y:0,z:0,yaw:0,pitch:0}, velocity=new THREE.Vector3(), keysDown={};
const clock=new THREE.Clock();
function currentY(){return (15-floorNo)*4.2;}
function floorFromY(y){return Math.max(1,Math.min(15,15-Math.round(y/4.2)));}
function showToast(t){$("toast").textContent=t;$("toast").style.display="block";setTimeout(()=>$("toast").style.display="none",2200);}
function updateHud(){ $("floor").textContent=floorNo; $("items").textContent=`🔑 ${keys}/3 · 🔋 ${batteries} · ❤️ ${lives}/3`;$("lightState").textContent=flashlight?"🔦 ON":"🔦 OFF";}
function sound(freq=180,dur=.12,type="sine",vol=.15){
 if(!audioCtx)return;const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.value=freq;g.gain.value=vol*Number($("soundVol").value);o.connect(g);g.connect(soundGain);o.start();g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);o.stop(audioCtx.currentTime+dur);
}
function startAudio(){
 if(audioCtx)return;audioCtx=new AudioContext();master=audioCtx.createGain();master.gain.value=1;master.connect(audioCtx.destination);
 musicGain=audioCtx.createGain();musicGain.gain.value=Number($("musicVol").value);musicGain.connect(master);
 soundGain=audioCtx.createGain();soundGain.gain.value=1;soundGain.connect(master);
 // Original low ambient drone, synthesized locally.
 const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type="sawtooth";o.frequency.value=43;g.gain.value=.035;o.connect(g);g.connect(musicGain);o.start();
 const o2=audioCtx.createOscillator(),g2=audioCtx.createGain();o2.type="sine";o2.frequency.value=57;g2.gain.value=.02;o2.connect(g2);g2.connect(musicGain);o2.start();
}
$("musicVol").oninput=e=>{if(musicGain)musicGain.gain.value=Number(e.target.value);};
$("soundVol").oninput=()=>{};
$("quality").onchange=e=>{const q=e.target.value;renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?(q==="high"?1:q==="medium"?0.85:0.62):(q==="high"?1.25:q==="medium"?1:0.8)));renderer.shadowMap.enabled=false;};
$("settingsOpen").onclick=()=>$("settings").style.display="flex";
$("settingsClose").onclick=()=>$("settings").style.display="none";
$("start").onclick=()=>playCinematic();
function playCinematic(){
 startAudio();
 const overlay=$("cinematic"); overlay.style.display="flex"; $("menu").style.display="none";
 const lines=["Улаанбаатар. 02:17 AM.","Хаягдсан сургуулийн 15-р давхарт IGRIS нүдээ нээв.","Гэрэл тасарсан коридороос хэн нэгний амьсгал сонсогдоно.","Гарах хаалга түгжээтэй. Түлхүүрүүдийг ол.","Гэхдээ... чи ганцаараа биш."];
 let i=0; const label=$("cinematicText");
 const show=()=>{label.classList.remove("fadeIn"); void label.offsetWidth; label.textContent=lines[i]; label.classList.add("fadeIn"); i++; if(i<lines.length) cinematicTimer=setTimeout(show,3100); else cinematicTimer=setTimeout(()=>{overlay.style.display="none";$("select").style.display="flex";},3300);};
 show();
}
$("skipStory").onclick=()=>{clearTimeout(cinematicTimer);$("cinematic").style.display="none";$("select").style.display="flex";};
function buildCharacters(){
 $("characters").innerHTML="";
 names.forEach((n,i)=>{const d=document.createElement("div");d.className="char"+(i===chosen?" selected":"");d.innerHTML=`<img src="./${pics[i]}"><b>${n}</b>`;d.onclick=()=>{chosen=i;buildCharacters();};$("characters").appendChild(d);});
}buildCharacters();
$("solo").onclick=()=>begin(false);$("multi").onclick=()=>begin(true);
function begin(multiplayer){
 if(chosen===4){showToast("BL бол мангас. Тоглогч Rectr, Igris, Momie эсвэл Meowie-г сонгоно.");return;}
 $("select").style.display="none";$("hud").style.display="block";started=true;startAudio();
 player.x=0;player.y=0;player.z=0;floorNo=15;lives=3;keys=0;batteries=0;camera.position.set(0,1.7,0);monster.position.set(20,0,-20);updateHud();
 if(multiplayer)connectLobby();
 if(!/Mobi|Android|iPhone/i.test(navigator.userAgent))renderer.domElement.requestPointerLock?.();
 showToast("15-р давхарт сэрлээ. 3 түлхүүр олоод гарах хаалганд хүр!");
}
function connectLobby(){
 if(!window.io){showToast("Socket.IO холболт олдсонгүй.");return;}
 socket=io();socket.on("connect",()=>socket.emit("joinRoom",{roomCode:$("roomCode").value,playerName:$("playerName").value,character:names[chosen]}));
 socket.on("roomError",showToast);
 socket.on("joined",d=>{myId=d.id;d.players.forEach(p=>{if(p.id!==myId)addPeer(p);});showToast(`Lobby ${d.roomCode} · ${d.players.length}/5`);});
 socket.on("playerJoined",addPeer);
 socket.on("playerMoved",p=>{let q=peers.get(p.id);if(q){q.group.position.set(p.x,p.y,p.z);q.group.rotation.y=p.rot;}});
 socket.on("playerLeft",id=>{const q=peers.get(id);if(q){scene.remove(q.group);peers.delete(id);}});
 socket.on("roomCount",n=>{$("objective").textContent=`Найзууд: ${n}/5 · 3 түлхүүр ол`;});
}
function addPeer(p){
 const g=new THREE.Group(), m=new THREE.Mesh(new THREE.CapsuleGeometry(.38,.85,4,8),mat(0x42515c));m.position.y=1.05;g.add(m);
 const h=new THREE.Mesh(new THREE.SphereGeometry(.28,12,10),mat(0x95644c));h.position.y=1.82;g.add(h);g.position.set(p.x,p.y-1.7,p.z);scene.add(g);peers.set(p.id,{group:g});
}
function setFlash(on){flashlight=on;flashlightLight.intensity=on?3.4:0;updateHud();sound(on?650:240,.07,"square",.05);}
function nearestInteractable(){
 let best=null,dist=3.2;
 for(const a of interactables){if(a.used)continue;const d=Math.hypot(player.x-a.x,player.z-a.z);if(d<dist&&Math.abs(player.y-a.y)<3){best=a;dist=d;}}
 for(const h of hideSpots){if(h.used)continue;const d=Math.hypot(player.x-h.x,player.z-h.z);if(d<dist&&Math.abs(player.y-h.y)<2.5){best=h;dist=d;}}
 if(Math.hypot(player.x-carPrompt.x,player.z-carPrompt.z)<5&&Math.abs(player.y-carPrompt.y)<4&&keys>=3)return carPrompt;
 return best;
}
function use(){
 if(hidden){hidden=false;playerBody.visible=false;showToast("Чи нуугдсан газраасаа гарлаа.");return;}
 const a=nearestInteractable();if(!a){showToast("Ойр хавьд ашиглах зүйл алга.");return;}
 if(a.kind==="key"){a.used=true;a.mesh.visible=false;keys++;sound(880,.22,"triangle");showToast(`Түлхүүр оллоо! (${keys}/3)`);if(keys===3)$("objective").textContent="Доод давхарт бууж Prius 20-д хүр!";}
 else if(a.kind==="battery"){a.used=true;a.mesh.visible=false;batteries++;sound(520,.15);showToast("Гар чийдэнгийн батарей +1");}
 else if(a.type){hidden=true;playerBody.visible=false;showToast(a.type==="bed"?"Орны доор нуугдлаа.":"Шүүгээнд нуугдлаа.");}
 else if(a.kind==="car"){carPrompt.used=true;showToast("PRIUS 20! Та нар сургуулиас зугтлаа.");$("hint").textContent="ESC — цэс";$("objective").textContent="ТА НАР АМЬД ГАРЛАА";sound(1200,.5,"sine");}
 updateHud();
}
window.addEventListener("keydown",e=>{keysDown[e.code]=true;if(e.code==="KeyE")use();if(e.code==="KeyF")setFlash(!flashlight);if(e.code==="ShiftLeft")running=true;if(e.code==="Escape"&&started){document.exitPointerLock?.();}});
window.addEventListener("keyup",e=>{keysDown[e.code]=false;if(e.code==="ShiftLeft")running=false;});
renderer.domElement.addEventListener("click",()=>{if(started&&!hidden&&!/Mobi|Android|iPhone/i.test(navigator.userAgent))renderer.domElement.requestPointerLock?.();});
document.addEventListener("mousemove",e=>{if(document.pointerLockElement===renderer.domElement){const s=Number($("sens").value)*.0022;player.yaw-=e.movementX*s;player.pitch=Math.max(-1.25,Math.min(1.25,player.pitch-e.movementY*s));}});
$("touchUse").onclick=use;$("touchLight").onclick=()=>setFlash(!flashlight);$("touchRun").onpointerdown=()=>running=true;$("touchRun").onpointerup=()=>running=false;
const joy=$("mobile"),stick=$("stick");
joy.addEventListener("pointerdown",e=>{joy.setPointerCapture(e.pointerId);moveJoy(e);});
joy.addEventListener("pointermove",e=>{if(e.buttons)moveJoy(e);});
joy.addEventListener("pointerup",()=>{moveTouch={x:0,y:0};stick.style.left="35px";stick.style.top="35px";});
function moveJoy(e){const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const l=Math.hypot(dx,dy),m=35;if(l>m){dx=dx/l*m;dy=dy/l*m;}moveTouch={x:dx/m,y:dy/m};stick.style.left=`${35+dx}px`;stick.style.top=`${35+dy}px`;}
let touchLook=null;
renderer.domElement.addEventListener("touchstart",e=>{if(e.touches.length){touchLook={x:e.touches[0].clientX,y:e.touches[0].clientY};}},{passive:true});
renderer.domElement.addEventListener("touchmove",e=>{if(touchLook&&e.touches.length){const t=e.touches[0],s=Number($("sens").value)*.004;player.yaw-=(t.clientX-touchLook.x)*s;player.pitch=Math.max(-1.2,Math.min(1.2,player.pitch-(t.clientY-touchLook.y)*s));touchLook={x:t.clientX,y:t.clientY};}},{passive:true});
function blocked(x,z,y){const f=floorFromY(y);for(const c of colliders){if(c.floor!==f)continue;if(y<c.minY-1||y>c.maxY+1)continue;if(Math.abs(x-c.x)<c.w/2+.38&&Math.abs(z-c.z)<c.d/2+.38)return true;}return false;}
let lastFrameTime=0, lampClock=0, stairCooldown=0, lives=3, cinematicTimer=null;
function animate(now=0){
 requestAnimationFrame(animate);
 const frameInterval=isMobile?1000/30:1000/45;
 if(now-lastFrameTime<frameInterval)return;
 lastFrameTime=now;
 const dt=Math.min(clock.getDelta(),.05);
 if(started&&!hidden){
   let f=(keysDown.KeyW?1:0)-(keysDown.KeyS?1:0)-moveTouch.y;
   let s=(keysDown.KeyD?1:0)-(keysDown.KeyA?1:0)+moveTouch.x;
   const len=Math.hypot(f,s);if(len>1){f/=len;s/=len;}
   const speed=running?7.5:4.2,dx=(Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*speed*dt,dz=(-Math.cos(player.yaw)*f+Math.sin(player.yaw)*s)*speed*dt;
   if(!blocked(player.x+dx,player.z,player.y))player.x+=dx;
   if(!blocked(player.x,player.z+dz,player.y))player.z+=dz;
   // Stairwell interaction changes floors when crossing the landing.
   if(stairCooldown>0) stairCooldown-=dt; if(Math.abs(player.x-29)<5&&Math.abs(player.z-29)<5&&stairCooldown<=0){if(keysDown.KeyW||keysDown.KeyS){floorNo=Math.max(1,Math.min(15,floorNo+(keysDown.KeyW?-1:1)));ensureFloor(floorNo);player.y=currentY();player.z=29;stairCooldown=1.2;}}
   camera.position.set(player.x,player.y+1.7,player.z);camera.rotation.order="YXZ";camera.rotation.y=player.yaw;camera.rotation.x=player.pitch;
   flashlightLight.position.copy(camera.position);flashlightLight.position.add(new THREE.Vector3(0,-.1,0));const dir=new THREE.Vector3(0,0,-1).applyEuler(camera.rotation);flashlightLight.target.position.copy(camera.position).add(dir.multiplyScalar(10));
   floorNo=floorFromY(player.y); ensureFloor(floorNo); $("floor").textContent=floorNo;
   lampClock+=dt;
   for(const [fl,arr] of floorLights){const active=fl===floorNo; for(let j=0;j<arr.length;j++){const L=arr[j]; let power=active?L.base:0; if(active&&L.broken){power*=((Math.sin(lampClock*13+j*4)>-.25)?1:0.08);} L.light.intensity=power; L.mat.emissiveIntensity=active?(L.broken?power*.8:.7):0; }}
   const target=nearestInteractable();$("hint").textContent=hidden?"E — НУУГДСАН ГАЗРААС ГАРАХ":target?(target.kind==="key"?"E — ТҮЛХҮҮР АВАХ":target.kind==="battery"?"E — БАТАРЕЙ АВАХ":target.kind==="car"?"E — PRIUS 20-Д СУУХ":`E — ${target.type==="bed"?"ОРНЫ ДООР":"ШҮҮГЭНД"} НУУГДАХ`):"WASD хөдөл · E харилцах · F гэрэл";
   playerBody.position.set(player.x,player.y,player.z);playerBody.rotation.y=player.yaw;
   // BL monster patrols then pursues. It pauses when the player is hidden.
   if(monsterActive&&!hidden){
     const dx=player.x-monster.position.x,dz=player.z-monster.position.z,dist=Math.hypot(dx,dz);
     if(Math.abs(player.y-monster.position.y)<5){
       const sp=dist<16?3.5:1.15;monster.position.x+=dx/(dist||1)*sp*dt;monster.position.z+=dz/(dist||1)*sp*dt;monster.rotation.y=Math.atan2(dx,dz);
       if(dist<1.35){
       lives--; sound(48,.9,"sawtooth",.3); hidden=false; playerBody.visible=false; keys=Math.max(0,keys-1); updateHud();
       if(lives>0){showToast(`BL ЧАМАЙГ БАРИЛАА! REVIVE ${lives}/3`); player.x=0;player.z=0;player.y=currentY(); monster.position.set(20,player.y,-20);}
       else {started=false; showToast("GAME OVER · 3 REVIVES ДУУССАН"); $("gameOver").style.display="flex";}
     }
     }
   }
   if(socket&&socket.connected&&performance.now()-lastSync>80){lastSync=performance.now();socket.emit("playerMove",{x:player.x,y:player.y,z:player.z,rot:player.yaw,floor:floorNo});}
 }
 renderer.render(scene,camera);
}
$("restartGame").onclick=()=>{ $("gameOver").style.display="none"; $("menu").style.display="flex"; lives=3; keys=0; batteries=0; updateHud(); };
animate();
window.addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
