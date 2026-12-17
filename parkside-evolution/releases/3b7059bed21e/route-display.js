// Local X/Z on the map matches the lot and the swept gate/parking tests.
const TAU=Math.PI*2, amber='#ffcc60', mint='#64f1b8', white='#f7fafc', ink='#081421';
const roads=new Set(['#566063','#586164']);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function mapFrame(car,bay,overview,extent,speed=0){
 if(overview)return {x:0,z:0,yaw:0,span:extent*2+12,mode:'lot'};
 if(bay){
  const distance=Math.hypot(car.x-bay.x,car.z-bay.z);
  if(distance<Math.max(12,bay.d*.85)){
   return {x:bay.x,z:bay.z,yaw:bay.yaw,span:Math.max(bay.d+3,(distance+car.halfLength)*2.24),mode:'bay'};
  }
 }
 return {x:car.x,z:car.z,yaw:car.yaw,span:clamp(48+speed*1.15,48,86),mode:'drive'};
}
export function mapPoint(frame,x,z){
 const c=Math.cos(frame.yaw),s=Math.sin(frame.yaw),k=240/frame.span;
 return [120+k*((x-frame.x)*c-(z-frame.z)*s),120+k*((x-frame.x)*s+(z-frame.z)*c)];
}
export function bayFits(spec,bay){
 if(spec.semi&&bay.d<17)return false;
 return bay.w>=2*(spec.halfWidth||1.27)&&bay.d>=2*(spec.halfLength||2.4);
}
export function parkingCue(p,bay,spec,hold){
 if(!bayFits(spec,bay))return spec.semi?'Use the Church Street dock':'Vehicle too large for bay';
 if(hold>0)return 'Hold still · '+Math.max(0,1.35-hold).toFixed(1)+' s';
 if(!p?.near&&!(spec.semi&&p?.offset<bay.d*.85))return bay.reverse?'Back into the bay in R':'Follow the bay arrow';
 if(!p.aligned)return 'Straighten · '+Math.round(p.angle*180/Math.PI)+'° off';
 if(!p.contained)return 'Get all corners inside';
 if(!p.approach)return 'Back into the bay in R';
 if(!p.stopped)return spec.noBrakes?'Coast to a stop':'Brake to a stop';
 if(spec.semi&&!p.trailerContained)return 'Line up the trailer inside';
 return 'Hold still';
}

function disc(c,x,z,r,color){
 c.fillStyle=color;c.beginPath();c.arc(x,z,r,0,TAU);c.fill();
}
function badge(c,x,y,label,color,radius){
 disc(c,x,y,radius+3,ink);disc(c,x,y,radius,color);
 c.textAlign='center';c.textBaseline='middle';c.font='900 '+Math.round(radius*1.45)+'px system-ui';
 c.fillStyle=ink;c.fillText(label,x,y+1);
}
function chevron(c,x,y,angle,color,size){
 c.save();c.translate(x,y);c.rotate(angle);
 c.beginPath();c.moveTo(0,-size);c.lineTo(size*.78,size*.83);c.lineTo(0,size*.48);c.lineTo(-size*.78,size*.83);c.closePath();
 c.lineJoin='round';c.lineWidth=4;c.strokeStyle=ink;c.stroke();c.fillStyle=color;c.fill();c.restore();
}
function vehicle(c,pose,k,project,rotation,valid,trailer=false){
 const [x,y]=project(pose.x,pose.z),w=k*pose.halfWidth*2,d=k*pose.halfLength*2;
 c.save();c.translate(x,y);c.rotate(rotation-pose.yaw);
 c.strokeStyle=ink;c.lineWidth=4;c.strokeRect(-w/2,-d/2,w,d);
 c.fillStyle=valid?mint:white;c.fillRect(-w/2,-d/2,w,d);
 c.fillStyle='#213850';c.fillRect(-w*.39,-d*.26,w*.78,d*(trailer?.52:.2));
 if(!trailer){c.fillRect(-w*.36,d*.21,w*.72,d*.12);c.fillStyle='#fa634b';for(const i of [-1,1])c.fillRect(i*w*.31-w*.13,d*.41,w*.26,d*.08);}
 c.restore();
}

export function createRouteDisplay(button,canvas,pauseCanvas){
 let overview=false,base=null,source=null,extent=0;
 const context=canvas.getContext('2d'),pause=pauseCanvas.getContext('2d');
 function toggle(){
  overview=!overview;button.setAttribute('aria-pressed',String(overview));
  button.setAttribute('aria-label',overview?'Follow vehicle on map':'Show the full lot on map');
 }
 button.onclick=toggle;
 // Only retain one raster across level changes. Static markings never need
 // a walk of the hospital's hundreds of primitives on every HUD refresh.
 function prepare(view,level){
  if(source===view)return;
  source=view;
  extent=level.halfSize|| (level.realWorld?76:52);
  if(!base){base=document.createElement('canvas');base.width=base.height=800;}
  const c=base.getContext('2d'),k=400/extent;
  c.save();c.fillStyle='#142638';c.fillRect(0,0,800,800);c.translate(400,400);c.scale(k,k);
  c.lineWidth=.15;c.strokeStyle='#253849';
  for(let i=-100;i<=100;i+=10){
   c.beginPath();c.moveTo(-extent,i);c.lineTo(extent,i);c.moveTo(i,-extent);c.lineTo(i,extent);c.stroke();
  }
  for(const pass of [true,false])for(const m of view.mini){
   if(roads.has(m.color)!==pass)continue;
   c.save();c.translate(m.x,m.z);c.rotate(-(m.yaw||0));
   c.fillStyle=pass?'#30475a':m.color==='#677e89'?'#65829a':m.color==='#769469'?'#427866':'#516476';
   c.fillRect(-m.w/2,-m.d/2,m.w,m.d);c.restore();
  }
  c.restore();
 }
 function draw({view,level,car,trailer,speed,progress,bay,parking,hold,destroy,tracker,paused}){
  prepare(view,level);
  const c=paused?pause:context;
  const frame=mapFrame(car,!destroy&&progress===level.gates.length?bay:null,paused||overview,extent,speed);
  const k=240/frame.span,project=(x,z)=>mapPoint(frame,x,z),docking=frame.mode==='bay';
  if(!paused)button.dataset.mode=frame.mode;
  const ratio=(paused?pauseCanvas:canvas).width/240;
  c.save();c.setTransform(ratio,0,0,ratio,0,0);
  c.fillStyle=ink;c.fillRect(0,0,240,240);
  c.save();c.translate(120,120);c.rotate(frame.yaw);
  c.drawImage(base,(-extent-frame.x)*k,(-extent-frame.z)*k,extent*2*k,extent*2*k);c.restore();
  if(!docking&&frame.mode==='drive'){
   c.strokeStyle='#aac6df33';c.lineWidth=2;c.beginPath();c.arc(120,120,87,0,TAU);c.stroke();
  }
  let focus=null;
  if(destroy){
   let closest=Infinity;
   tracker.visitRemaining((position,kind)=>{
    const x=position.x-view.ox,z=position.z;
    const d=(car.x-x)**2+(car.z-z)**2;
    if(d<closest){closest=d;focus={x,z,kind};}
    const [px,py]=project(x,z);
    if(px<0||py<0||px>240||py>240)return;
    const r=(kind==='building'?8:kind==='prop'?3:5)*(frame.mode==='lot'?.65:1);
    disc(c,px,py,r+1,ink);disc(c,px,py,r,kind==='barrel'?'#ff594f':kind==='building'?amber:'#ff9068');
   },{x:car.x+view.ox,z:car.z});
   if(focus){
    const [x,y]=project(focus.x,focus.z),s=Math.max(1,Math.abs(x-120)/104,Math.abs(y-120)/104);
    c.strokeStyle=white;c.lineWidth=3;c.beginPath();c.arc(120+(x-120)/s,120+(y-120)/s,12,0,TAU);c.stroke();
   }
  }else{
   const next=level.gates[progress]||bay;
   if(!docking){
    // Bearing only. The broken line ends at the active gate and never
    // claims an obstacle-free driving path across a parking island.
    const [x,y]=project(car.x,car.z),[a,b]=project(next.x,next.z);
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=progress<level.gates.length?amber:mint;
    c.lineWidth=3;c.setLineDash([6,6]);c.stroke();c.setLineDash([]);
    level.gates.forEach((g,i)=>{
     const [gx,gz]=project(g.x,g.z);
     if(i<progress){disc(c,gx,gz,5,mint);return;}
     if(i!==progress){badge(c,gx,gz,String(i+1),'#869dac',11);return;}
     const scale=Math.max(1,Math.abs(gx-120)/100,Math.abs(gz-120)/100);
     if(scale===1){
      c.save();c.translate(gx,gz);c.rotate(frame.yaw-g.yaw);
      const w=Math.max(level.gateWidth*k,36);
      c.fillStyle=amber;c.fillRect(-w/2,-3,w,6);c.restore();
     }
     const x=120+(gx-120)/scale,y=120+(gz-120)/scale;
     badge(c,x,y,g.reverse?'R':String(i+1),amber,16);
     const a=frame.yaw-g.yaw+(g.reverse?Math.PI:0);
     chevron(c,x+27*Math.sin(a),y-27*Math.cos(a),a,amber,9);
    });
   }
   for(const t of [level.target,...(level.alternateTargets||[])]){
    const [x,y]=project(t.x,t.z);
    if(!docking){
     const s=t===next?Math.max(1,Math.abs(x-120)/101,Math.abs(y-120)/101):1;
     badge(c,120+(x-120)/s,120+(y-120)/s,'P',mint,t===next?16:11);
    }else if(t===bay){
     const w=t.w*k,d=t.d*k;
     c.fillStyle='#65ffbf38';c.fillRect(x-w/2,y-d/2,w,d);
     c.strokeStyle=mint;c.lineWidth=4;c.strokeRect(x-w/2,y-d/2,w,d);
     chevron(c,x,y-d/2-11,0,mint,9);
    }
   }
  }
  if(docking){
   if(trailer)vehicle(c,trailer,k,project,frame.yaw,parking?.trailerContained,true);
   vehicle(c,car,k,project,frame.yaw,parking?.valid);
   if(hold>0){c.fillStyle=mint;c.fillRect(0,228,240*Math.min(1,hold/1.35),12);}
  }else{
   const [x,y]=project(car.x,car.z);
   chevron(c,clamp(x,12,228),clamp(y,12,228),frame.yaw-car.yaw,white,17);
  }
  c.restore();
  return focus;
 }
 return {draw,toggle,reset(){if(overview)toggle();}};
}
