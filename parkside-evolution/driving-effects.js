// Fixed pools shared by every level and vehicle. No physics bodies or shadow pass.
function texture(T,w,h,paint){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 paint(canvas.getContext('2d'));
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 return map;
}
const material=(T,map)=>new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide});

export function createRouteBeacon(T,scene){
 const portal=texture(T,512,256,c=>{
  for(const side of [0,1]){
   c.save();if(side){c.translate(512,0);c.scale(-1,1);}
   const glow=c.createLinearGradient(0,0,84,0);
   glow.addColorStop(0,'#ffb22b99');glow.addColorStop(1,'#ffb22b00');
   c.fillStyle=glow;c.fillRect(0,0,84,256);
   c.fillStyle='#ffca48';c.fillRect(0,0,7,256);c.fillRect(0,0,58,7);
   c.fillStyle='#fff9cb';c.fillRect(7,0,2,256);
   for(const y of [40,86,132]){
    c.fillStyle='#ffce51';c.beginPath();c.moveTo(14,y);c.lineTo(30,y);
    c.lineTo(47,y+18);c.lineTo(30,y+36);c.lineTo(14,y+36);c.lineTo(31,y+18);c.fill();
   }
   c.restore();
  }
 });
 const gate=new T.Mesh(new T.PlaneGeometry(1,1),material(T,portal));
 const labels=new Map(),badge=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));
 gate.name='Active gate';badge.name='Route pin';badge.renderOrder=6;
 scene.add(gate,badge);gate.visible=badge.visible=false;
 function pin(text,green){
  if(!labels.has(text))labels.set(text,texture(T,256,160,c=>{
   c.fillStyle=green?'#66efbc':'#ffcb56';
   c.beginPath();c.moveTo(24,6);c.lineTo(232,6);c.lineTo(250,24);c.lineTo(250,112);
   c.lineTo(232,130);c.lineTo(149,130);c.lineTo(128,154);c.lineTo(107,130);
   c.lineTo(24,130);c.lineTo(6,112);c.lineTo(6,24);c.closePath();c.fill();
   c.strokeStyle='#0d1a26';c.lineWidth=7;c.stroke();c.fillStyle='#0d1a26';
   c.font='900 78px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(text,128,68,212);
  }));
  return labels.get(text);
 }
 function update(camera,ox,level,index,bay,car,visible,height){
  const active=visible&&level.gates[index];
  gate.visible=!!active;badge.visible=false;
  if(!visible)return;
  const target=active||bay,x=ox+target.x,z=target.z;
  if(active){
   gate.position.set(x,1.66,z);gate.scale.set(level.gateWidth,3.2,1);gate.rotation.y=active.yaw;
  }
  if(Math.hypot(x-car.x,z-car.z)<(active?3:6))return;
  const compact=camera.aspect<.8&&height<680;
  badge.position.set(x,active?(compact?1.22:2.58):2.9,z);
  const width=camera.position.distanceTo(badge.position)*2*Math.tan(camera.fov*Math.PI/360)*Math.min(.11,(compact?42:64)/height);
  badge.scale.set(Math.min(7,width),Math.min(7,width)*.625,1);
  const map=pin(active?(active.reverse?'R '+(index+1):'0'+(index+1)):'P',!active);
  if(badge.material.map!==map){badge.material.map=map;badge.material.needsUpdate=true;}
  badge.visible=true;
 }
 return {update};
}

export function createDrivingEffects(T,scene){
 const shadowMap=texture(T,128,192,c=>{
  for(let i=0;i<24;i++){
   c.fillStyle='rgba(4,8,14,.033)';
   c.beginPath();c.roundRect(i+2,i+3,124-i*2,186-i*2,24-i*.6);c.fill();
  }
 });
 const shadow=new T.Mesh(new T.PlaneGeometry(1,1),material(T,shadowMap));
 shadow.name='Vehicle contact shadow';shadow.rotation.order='YXZ';shadow.rotation.x=-Math.PI/2;
 const trailerShadow=shadow.clone();trailerShadow.material=shadow.material.clone();
 scene.add(shadow,trailerShadow);
 function project(mesh,pose,w,d,lift){
  mesh.visible=!!pose&&lift<3;
  if(!mesh.visible)return;
  const q=pose.quaternion;
  mesh.rotation.y=Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y));
  mesh.material.opacity=.92-Math.min(.85,Math.max(lift,0)*.3);
  mesh.position.set(pose.position.x,.105,pose.position.z);
  mesh.scale.set(w*2.35,d*2.08,1);
 }
 const capacity=480,positions=new Float32Array(capacity*18);
 const attr=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',attr);
 const tireTracks=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x111315,transparent:true,opacity:.53,depthWrite:false,side:T.DoubleSide}));
 tireTracks.name='Tire tracks';tireTracks.frustumCulled=false;scene.add(tireTracks);
 const last=Array.from({length:4},()=>({x:0,z:0,dx:0,dz:0,active:false}));
 let count=0,cursor=0,slip=0;
 function reset(){
  count=cursor=slip=0;geometry.setDrawRange(0,0);
  for(const p of last)p.active=false;
  tireTracks.visible=shadow.visible=trailerShadow.visible=false;
 }
 reset();
 function step(wheels,parts,slips,speed,active){
  slip=0;
  for(let i=0;i<last.length;i++){
   const prev=last[i],wheel=wheels[i];
   if(!active||speed<2.6||!wheel?.isInContact||!parts[i]?.userData.attached){prev.active=false;continue;}
   const intensity=Math.max(slips[i],wheel.sliding?1-wheel.skidInfo:0);
   const p=wheel.raycastResult.hitPointWorld;
   if(intensity<.27||Math.abs(p.y)>.14){prev.active=false;continue;}
   slip=Math.max(slip,Math.min(intensity,1));
   const dx=p.x-prev.x,dz=p.z-prev.z,len=Math.hypot(dx,dz);
   if(!prev.active||len>2.5){
    prev.x=p.x;prev.z=p.z;prev.dx=prev.dz=0;prev.active=true;continue;
   }
   if(len<.12)continue;
   const w=Math.min(.18,wheel.radius*.28)/len,x=-dz*w,z=dx*w;
   if(!prev.dx&&!prev.dz){prev.dx=x;prev.dz=z;}
   const offset=cursor*6,ax=prev.x-prev.dx,az=prev.z-prev.dz,bx=prev.x+prev.dx,bz=prev.z+prev.dz;
   attr.setXYZ(offset,ax,.096,az);attr.setXYZ(offset+1,bx,.096,bz);attr.setXYZ(offset+2,p.x+x,.096,p.z+z);
   attr.setXYZ(offset+3,ax,.096,az);attr.setXYZ(offset+4,p.x+x,.096,p.z+z);attr.setXYZ(offset+5,p.x-x,.096,p.z-z);
   cursor=(cursor+1)%capacity;count=Math.min(count+1,capacity);
   geometry.setDrawRange(0,count*6);attr.needsUpdate=true;
   prev.x=p.x;prev.z=p.z;prev.dx=x;prev.dz=z;
  }
 }
 function render(root,spec,trailer,visible){
  tireTracks.visible=visible&&count>0;
  project(shadow,visible&&root,spec.halfWidth||1.27,spec.halfLength||2.4,root.position.y);
  project(trailerShadow,visible&&trailer,1.36,6.2,trailer?trailer.position.y-2:0);
 }
 return {step,render,reset,get slip(){return slip;},getInfo:()=>({tracks:count,capacity,slip})};
}
