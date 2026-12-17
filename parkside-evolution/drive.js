import {createWreckRush,RUSH_SECONDS} from './wreck-rush.js';
import {createDrivingEffects,createRouteBeacon} from './driving-effects.js';
import {createLevelDestruction,MEDAL_NAMES} from './level-destruction.js';
import {createTossHoop} from './toss-hoops.js';
import {createSemiTrailer,createTrailerReverseGuide} from './semi-truck.js';
import {createGarageMenu} from './garage-menu.js';
import {createCockpitSeats} from './cockpit-seat.js';
import {passesGate} from './gate-crossing.js';
import {createWheelSpin} from './wheel-spin.js';
import {createPanelDamage} from './vehicle-damage.js';
import {revealWheelMeshes,wheelRenderInfo} from './vehicle-wheels.js';
import {createSimulationClock} from './simulation-clock.js';
import {createFrameLoop} from './frame-loop.js';
import {createRuntimeMetrics} from './runtime-metrics.js';
import {progressStorage} from './progress-storage.js';
import {installSparseContactTracking} from './contact-tracking.js';
import {MULTIPLAYER_LEVELS} from './level-catalog.js';
import {characterById} from './characters.js';
import {createMultiplayer} from './multiplayer.js';
import {prepareBorrowedCar} from './borrowed-vehicle-parts.js';
import {createMultiplayerUI} from './multiplayer-ui.js';
import {createMaybachEjection} from './maybach-ejection.js';
import {createTrafficLOD} from './traffic-lod.js';
import {createCityBroadphase} from './city-broadphase.js';
import {createCityShells} from './city-shells.js';
import {createAdaptiveQuality} from './adaptive-quality.js';
import {tunedConfig,vehicleKey,paintVehicle,disposeVehiclePaint} from './garage-upgrades.js';
import {createDemolitionContracts} from './demolition-contracts.js';
import {createBikeDynamics} from './bike-dynamics.js';
import {createWorldBoundary} from './world-boundary.js';
import {createStreetLife} from './street-life.js';
import {createDestructionLoop} from './destruction-loop.js';
import {createSky} from './scenery-detail.js';
import {createXboxControls} from './xbox-controls.js';
import {buildGoldenVehicle} from './golden-fleet.js';
import {buildMonsterTruck} from './monster-truck.js';
import {createVehicleMotion,motorForce} from './vehicle-motion.js';
import {SECRET_LEVEL,DISTRICTS,buildSecretCity} from './secret-city.js';
import {createDestructionObjective,createBarrelEffects} from './destruction-objective.js';
import {buildDetailedVehicle} from './detailed-vehicles.js';
import {createRunScoring} from './run-scoring.js';
import {createVanFailures} from './van-failures.js';
import {sizeChallengeVehicle} from './vehicle-sizing.js';
import {createHitFeedback} from './hit-feedback.js';
import {createParkedTraffic} from './parked-traffic.js';
import {createPedestrians} from './pedestrians.js';
import * as C from './cannon-es.js';
import {createRouteDisplay,parkingCue,bayFits} from './route-display.js';
import {installTouchGuard} from './touch-guard.js';
import {buildRoadster} from './roadster-model.js';
import {VEHICLES} from './garage-models.js';
import {createCrashDirector} from './crash-replay.js';
import {createDestructibleEnvironment} from './destructible-environment.js';
import {createDestructibleTerrain} from './destructible-terrain.js';
import {LOTS,ORIGINAL_LOT_COUNT,buildLots,assessParking,completedThrough,isLotUnlocked,nextLotIndex} from './parking-lots.js';
const T=window.THREE,$=id=>document.getElementById(id),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
installTouchGuard();
try{boot()}catch(e){console.error(e);$('fatal').hidden=false;$('errorText').textContent=e.message;}
function boot(){
const scene=new T.Scene();const sky=createSky(T,scene);scene.background=new T.Color(0xb9c9bc);scene.fog=new T.Fog(0xb9c9bc,110,240);
const mobile=typeof matchMedia==='function'?matchMedia('(pointer: coarse)').matches:devicePixelRatio>1;
const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:!mobile,powerPreference:'high-performance'});const quality=createAdaptiveQuality(renderer,{pixelRatio:devicePixelRatio,mobile});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=T.PCFSoftShadowMap;
const camera=new T.PerspectiveCamera(54,1,.15,520);
const hemisphere=new T.HemisphereLight(0xfff3d9,0x667d50,1.5);scene.add(hemisphere);
const sun=new T.DirectionalLight(0xffdfaa,2.5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-23,right:23,top:23,bottom:-23,near:1,far:120});sun.shadow.bias=-.0007;sun.shadow.normalBias=.035;scene.add(sun,sun.target);
const world=new C.World({gravity:new C.Vec3(0,-9.82,0),allowSleep:true});installSparseContactTracking(C,world);world.broadphase=createCityBroadphase(C,world);world.solver.iterations=8;world.defaultContactMaterial.friction=.45;world.defaultContactMaterial.restitution=.12;
const tireProxyMat=new C.Material({friction:.06,restitution:.05}),skidMat=new C.Material({friction:.1,restitution:.04});
const groundMat=new C.Material('ground'),carMat=new C.Material('car'),rampMat=new C.Material('launch deck');world.addContactMaterial(new C.ContactMaterial(carMat,rampMat,{friction:.025,restitution:0}));world.addContactMaterial(new C.ContactMaterial(tireProxyMat,rampMat,{friction:.015,restitution:0}));world.addContactMaterial(new C.ContactMaterial(skidMat,rampMat,{friction:.015,restitution:0}));world.addContactMaterial(new C.ContactMaterial(carMat,groundMat,{friction:.35,restitution:.1}));
const ground=new C.Body({mass:0,material:groundMat,shape:new C.Plane()});ground.quaternion.setFromEuler(-Math.PI/2,0,0);ground.updateAABB();world.addBody(ground);
const palette={road:0x535956,grass:0x84986a,dirt:0xb5a27c,wood:0x776346,hay:0xc2a258,red:0x9d4638,stone:0x89908a,white:0xede5cf};
const mat=(c,r=.9)=>new T.MeshStandardMaterial({color:c,roughness:r});const mats=Object.fromEntries(Object.entries(palette).map(([k,c])=>[k,mat(c)]));
const unitBox=new T.BoxGeometry(1,1,1),unitSphere=new T.IcosahedronGeometry(1,1);
function visualBox(w,h,d,material,x=0,y=0,z=0){const m=new T.Mesh(unitBox,material);m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;return m;}
function boxBody(w,h,d,mass,x,y,z,quaternion=null){const b=new C.Body({mass,material:mass?carMat:groundMat,shape:new C.Box(new C.Vec3(w/2,h/2,d/2)),position:new C.Vec3(x,y,z)});if(quaternion)b.quaternion.copy(quaternion);world.addBody(b);return b;}
scene.add(camera);const boundary=createWorldBoundary({T,C,world,groundMat});
const lots=buildLots({T,C,scene,world,groundMat}),obstacles=lots.obstacles,loose=[],sparks=[],sparkPool=[],sparkMaterials=[new T.MeshBasicMaterial({color:0xffba56}),new T.MeshBasicMaterial({color:0xfff4c5})];
const barrelEffects=createBarrelEffects(T,scene);let trafficLOD=null,hospitalLOD=null;let cityShells=null;let contracts=null;let secretView=null,objective=null,destructionLoop=null,objectiveClock=0,secretClear=null;try{secretClear=JSON.parse(progressStorage.getItem('parkside-streets-secret-clear-v1')||'null');}catch{}
const environment=createDestructibleEnvironment({T,C,scene,world,lots,onContact:(entry,body,speed,impactBody)=>contracts?.contact(entry,body,speed,impactBody),onExplode:(point,strength)=>{barrelEffects.show(point);traffic.blast(point,strength);crowd.blast(point,strength);terrain.blast(point,strength);burst(point,18);crashSound(32);}}),terrain=createDestructibleTerrain({T,C,scene,world,ground});
const effects=createDrivingEffects(T,scene),beacon=createRouteBeacon(T,scene);
const navigation=createRouteDisplay($('liveMap'),$('radar'),$('map'));
let radarTarget=null;
let gateProgress=0;let duel=null,duelUI=null,resumeAfterDuelPanel=false,duelLevel=null,duelCharacter='mango';try{duelCharacter=characterById(progressStorage.getItem('parkside-duel-character-v1')).id;}catch{}
let runScore=0;
const scoring=createRunScoring(progressStorage);
const tossHoop=createTossHoop({T,world,onScore:award=>{const before=scoring.snapshot(time).pending;scoring.bonus(award.points);runScore=scoring.snapshot(time).pending;streetLife.economy.earn(award.cash);notify((award.long?'LONG SHOT!':'BASKET!')+' +'+(runScore-before)+' pts · +$'+award.cash,2.5);}});
let levelMode='training';
const modeFor=i=>i===LOTS.length?'free':i>=ORIGINAL_LOT_COUNT?'real':'training';
const failures=createVanFailures({random:rand,onLoosePart:()=>{syncCar();const parts=car.assemblies.filter(p=>p.userData.attached&&(p.name.startsWith('mirror-')||p.name.startsWith('exhaust-')));if(parts.length)detach(parts[Math.floor(rand()*parts.length)],0);}});
let seed=842,totalLost=0,levelIndex=0,parkingHold=0,parkingState=null,bumps=0,lastDirection=0,reverseTravel=0,selectedGear=1;
let saves=[];try{saves=JSON.parse(progressStorage.getItem('parkside-chaos-saves-v1')||'[]');if(!Array.isArray(saves))saves=[];}catch{}
function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
const clubArrival=new window.URLSearchParams(location.search).get('from')==='after-hours';
const baseComplete=()=>completedThrough(saves,8),goldUnlocked=()=>completedThrough(saves,ORIGINAL_LOT_COUNT),unlocked=i=>i===LOTS.length?(goldUnlocked()||clubArrival):isLotUnlocked(i,saves),isSecret=()=>levelIndex===LOTS.length;
let completionNext=null,goalFocus='park',destructionClock=0,rush=null,rushCar='';
function setRush(active){
 rush=active?createWreckRush():null;
 rushCar=active?spec.id:'';
 $('rushPanel').hidden=!rush;
 $('finish').classList.toggle('rush-result',!!rush);
 if(rush)goalFocus='destroy';
 $('nextLot').hidden=false;
 $('recover').hidden=!!rush;
 $('restart').textContent=rush?'Restart rush':'Restart lot';
}
function updateDestruction(){
 const progress=levelDestruction.update();
 if(!rush)return;
 const award=rush.takeAward();
 if(award){
  const stats=rush.status(time);
  cue(260+stats.multiplier*115);
  hitFeedback.show(Math.round(award*spec.scoreMultiplier),scoring.snapshot(time).pending,stats.chain,stats.multiplier);
 }
 if(progress.complete||time>=RUSH_SECONDS-1e-7)finishRush(progress);
}
function finishRush(progress){
 const stats=rush.status(time);
 const elapsed=Math.min(RUSH_SECONDS,time);
 const result=scoring.bank({parked:true,endless:true,elapsed,lot:levelIndex+':rush',vehicle:rushCar});
 runScore=result.total;
 state='ended';clearInput();document.body.classList.remove('playing');
 for(const id of ['touch','cameraTools','parkerGoals','rushPanel','pausePanel','streetControls','footControls','perspectiveButton','crosshair'])$(id).hidden=true;
 $('finish').hidden=false;
 $('finishAward').innerHTML=progress.medal?medalBadge('Destruction',progress.medal):'';
 $('finishTag').textContent='WRECK RUSH / '+lot().name.toUpperCase();
 $('finishTitle').textContent=progress.complete?'Lot cleared.':result.newBest&&result.total?'New rush record!':'Time’s up.';
 $('resultDistance').parentElement.querySelector('small').textContent='TARGETS';
 $('resultDistance').textContent=progress.destroyed;
 $('resultParts').parentElement.querySelector('small').textContent='BEST CHAIN';
 $('resultParts').textContent=stats.best;
 $('resultTime').textContent=Math.round(elapsed);
 renderScoreResults('finishScoring',result);
 $('best').textContent=progress.percent+'% destroyed · Break targets within 4 seconds to build a ×3 chain.';
 const next=levelIndex+1;
 completionNext=next<LOTS.length&&modeFor(next)===modeFor(levelIndex)&&unlocked(next)?next:null;
 $('nextLot').textContent='Next rush →';
 $('nextLot').hidden=completionNext===null;
 renderLots();renderGarage();
}
const levelDestruction=createLevelDestruction({onAward:(kind,points)=>{scoring.bonus(rush?rush.award(points,time):points);streetLife.economy.earn(kind==='building'?30:kind==='car'?12:3);},onMedal:p=>{
 const previous=saves[levelIndex]||{},old=previous.destruction||0;
 if(p.medal>old){saves[levelIndex]={...previous,destruction:p.medal,destructionBest:Math.max(previous.destructionBest||0,p.earned)};try{progressStorage.setItem('parkside-chaos-saves-v1',JSON.stringify(saves));}catch{}streetLife.economy.earn((p.medal-old)*75);notify(MEDAL_NAMES[p.medal].toUpperCase()+' DESTRUCTION MEDAL · +$'+((p.medal-old)*75),3);renderLots();renderGarage();}
}});
function resetLevelDestruction(){destructionClock=0;if(!isSecret())levelDestruction.reset({entries:lots.breakables.filter(e=>e.level===levelIndex),cars:traffic.active});}
function setGoalFocus(next){
 if(rush)return;
 goalFocus=next==='destroy'?'destroy':'park';
 notify('',0);
 parkingHold=0;
 if(state==='running'||state==='paused'){hud();streetLife.ui();}
 paintParkerGoal();
}
function paintParkerGoal(){
 const strip=$('parkerGoals');if(!strip)return;strip.hidden=isSecret()||!['running','paused'].includes(state)||!!duel?.info().ready;
 if(strip.hidden)return;
 if(rush){
  strip.hidden=true;
  const stats=rush.status(time),left=Math.ceil(stats.left);
  $('rushClock').textContent='0:'+String(left).padStart(2,'0');
  if(left===60)$('rushClock').textContent='1:00';
  $('rushClock').classList.toggle('last-seconds',left<=10);
  $('rushChain').textContent=stats.chain?stats.chain+(stats.chain===1?' hit · ×':' hits · ×')+stats.multiplier:'Chain hits in 4 s';
  $('rushBar').style.width=((stats.chain?stats.remaining/4:stats.left/RUSH_SECONDS)*100)+'%';
  if(streetLife.mode==='vehicle'){
   $('objectiveLabel').textContent='WRECK RUSH';
   $('parkingHelp').textContent=scoring.snapshot(time).pending.toLocaleString()+' pts';
   const destroyed=levelDestruction.getInfo().destroyed;
   $('objectiveHint').textContent=destroyed?destroyed+' target'+(destroyed===1?'':'s')+' down':'Armored · Ram targets';
   if(radarTarget)updateObjectiveDirection(radarTarget);
  }
  return;
 }
 const p=levelDestruction.getInfo();
 $('goalPark').setAttribute('aria-pressed',String(goalFocus==='park'));$('goalDestroy').setAttribute('aria-pressed',String(goalFocus==='destroy'));
 $('destroyProgress').textContent=p.name==='None'?p.percent+'% · Bronze at 25%':p.name+' · '+p.percent+'%'+(p.medal<3?' · '+MEDAL_NAMES[p.medal+1]+' at '+p.nextPercent+'%':'');
 $('destroyBar').style.width=p.percent+'%';$('bankDestruction').hidden=goalFocus!=='destroy';$('bankDestruction').disabled=p.medal<1;
 if(streetLife.mode==='foot')return;
 if(goalFocus==='destroy'){
  const names={car:'Parked car',building:'Building',barrel:'Barrel',prop:'Prop'};
  $('objectiveLabel').textContent=p.complete?'LOT CLEARED':(p.targets-p.destroyed)+' TARGETS LEFT';
  $('parkingHelp').textContent=radarTarget?names[radarTarget.kind]:p.complete?'100% destroyed':'Wreck the lot';
  $('objectiveHint').textContent=p.medal===3?'Bank your gold medal':'Break cars, structures and props';
  if(radarTarget)updateObjectiveDirection(radarTarget);
  else{$('objectiveDistance').textContent='';$('objectiveArrow').textContent='✓';$('objectiveArrow').style.transform='';}
 }
}

const lot=()=>isSecret()?SECRET_LEVEL:LOTS[levelIndex],view=()=>lots.views[levelIndex];
function parkingTarget(){
 const level=lot();
 if(!level.alternateTargets)return level.target;
 const x=chassis.position.x-view().ox,z=chassis.position.z;
 let nearest=level.target;
 for(const b of level.alternateTargets)if((x-b.x)**2+(z-b.z)**2<(x-nearest.x)**2+(z-nearest.z)**2)nearest=b;
 return nearest;
}
const garage=VEHICLES.map(config=>sizeChallengeVehicle(T,config.id==='roadster'?buildRoadster(T):buildDetailedVehicle(T,config),config));
let savedVehicle='';try{savedVehicle=progressStorage.getItem('parkside-chaos-car')||'';}catch{}
let vehicleIndex=Math.max(0,VEHICLES.findIndex(v=>v.id===savedVehicle.replace(/-gold$/,''))),goldenMode=goldUnlocked()&&savedVehicle.endsWith('-gold');
const goldenGarage=new Map();let monster=null,garageMenu=null,menuVehicleChosen=false,selectedMonster=goldUnlocked()&&savedVehicle==='monster-gold';for(const item of garage){scene.add(item.root);item.root.visible=false;}
function goldenItem(index){if(!goldenGarage.has(index)){const item=buildGoldenVehicle(T,garage[index]);goldenGarage.set(index,item);scene.add(item.root);}return goldenGarage.get(index);}
function monsterItem(){if(!monster){monster=buildMonsterTruck(T);monster.root.visible=false;scene.add(monster.root);}return monster;}
let car=goldenMode?goldenItem(vehicleIndex):garage[vehicleIndex],spec=car.config;car.root.visible=true;
const chassis=new C.Body({mass:950,collisionFilterGroup:1|32,allowSleep:false,material:carMat,position:new C.Vec3(0,1.2,0),linearDamping:.025,angularDamping:.48});chassis.addShape(new C.Box(new C.Vec3(1.16,.26,2.28)),new C.Vec3(0,.05,0));world.addBody(chassis);
const vehicle=new C.RaycastVehicle({chassisBody:chassis,indexRightAxis:0,indexUpAxis:1,indexForwardAxis:2});
const semiTrailer=createSemiTrailer({T,C,world,chassis,material:carMat});
const maybachDummy=createMaybachEjection(T,scene);
 const traffic=createParkedTraffic({T,C,scene,world,lots,garage,onWreck:(point,item)=>{if(item?.model==='maybach')maybachDummy.launch(point,new T.Vector3().copy(item.body.velocity),new T.Vector3(0,0,-1).applyQuaternion(item.body.quaternion));barrelEffects.show(point);burst(point,16);crashSound(30);}});
const hitFeedback=createHitFeedback();
const crowd=createPedestrians({T,C,scene,world,chassis,groundMat,lowDetail:mobile,onThrownImpact:(body,point,power)=>{if(state!=='running')return;environment.strike(body,point,power);traffic.strike(body,point,power);burst(point,5);crashSound(power*.4);},getImpactView:()=>({first:firstPerson&&streetLife.mode==='vehicle'&&!spec.bike,eyeX:car.root.userData.steeringX??-.42,eyeY:cockpitSeat().height,offset:spec.offset,halfWidth:spec.halfWidth||spec.box[0]}),onHit:()=>{if(state!=='running')return;const award=scoring.hit(time);if(award){runScore=award.pending;hitFeedback.show(award.points,runScore,award.combo,spec.scoreMultiplier);}}});
const replayExtras={snapshot:()=>({maybach:maybachDummy.snapshot(),crowd:crowd.snapshot(),traffic:traffic.snapshot(),environment:environment.snapshot(),terrain:terrain.snapshot()}),apply:(a,b,u)=>{if(a&&b){maybachDummy.apply(a.maybach,b.maybach,u);crowd.apply(a.crowd,b.crowd,u);traffic.apply(a.traffic,b.traffic,u);environment.apply(a.environment,b.environment,u);terrain.apply(a.terrain,b.terrain,u);}}};
for(const z of [-1.48,1.45])for(const x of [-1.04,1.04])vehicle.addWheel({radius:.525,directionLocal:new C.Vec3(0,-1,0),axleLocal:new C.Vec3(-1,0,0),chassisConnectionPointLocal:new C.Vec3(x,-.04,z),suspensionStiffness:32,suspensionRestLength:.29,maxSuspensionTravel:.22,frictionSlip:3.4,dampingRelaxation:2.3,dampingCompression:4.4,maxSuspensionForce:90000,rollInfluence:.07,customSlidingRotationalSpeed:-25,useCustomSlidingRotationalSpeed:true});vehicle.addToWorld(world);
// Tires can climb solid rubble and damaged cars; tiny detached trim and pedestrian
// sensors do not become suspension platforms. The chassis still collides with all.
const castWheelRay=vehicle.castRay.bind(vehicle),groundRay=(from,to,result)=>world.raycastClosest(from,to,{skipBackfaces:true,collisionFilterMask:1|8},result);
vehicle.castRay=wheel=>{if(!spec.monster)return castWheelRay(wheel);const rayTest=world.rayTest;world.rayTest=groundRay;try{return castWheelRay(wheel);}finally{world.rayTest=rayTest;}};
let wheelParts=vehicle.wheelInfos.map((w,i)=>car.assemblies.find(p=>p.name===(spec.bike?'wheel-'+(i===0?'front':'rear'):'wheel-'+(i<2?'front':'rear')+'-'+(i%2?'left':'right'))));
const wheelSpin=createWheelSpin(C,vehicle,chassis,()=>spec,()=>wheelParts,()=>input),visualWheelAngle=wheelSpin.angle,visualWheelOmega=wheelSpin.omega,visualWheelSlip=wheelSpin.slip;
const updateVisualWheelSpin=wheelSpin.update,resetVisualWheelSpin=wheelSpin.reset;
const bikeDynamics=createBikeDynamics(C),vehicleMotion=createVehicleMotion(T),fixedStep=1/60,simulationClock=createSimulationClock(fixedStep),metrics=createRuntimeMetrics();
let mode='run',state='menu',health=100,time=0,distance=0,passed=0,speed=0,forwardSpeed=0,steer=0,cameraMode=0,clock=0,physicsTime=0,lastImpact=-10,flash=0,noticeUntil=0,countdown=0,deadTime=0,penalty=0,slow=false,wreckTime=0,pendingHit=null,pausedFrom='running';const keys={},touch={};let input={};
const camGoal=new T.Vector3(),camLook=new T.Vector3(),look=new T.Vector3(),carPos=new T.Vector3();let camInit=false;
let controller=null,padInput={gas:0,brake:0,steering:0,handbrake:false};
const wheel=$('steeringWheel');let wheelAngle=0,wheelPointer=null,wheelLast=0;
const director=createCrashDirector({T,scene,camera,parts:car.assemblies,obstacles,extras:replayExtras,onComplete:showWreck});
function wheelPolar(e){const r=wheel.getBoundingClientRect();return Math.atan2(e.clientX-r.left-r.width/2,-(e.clientY-r.top-r.height/2));}
wheel.addEventListener('pointerdown',e=>{if(state!=='running'&&state!=='countdown')return;if(wheelPointer!==null)return;e.preventDefault();wheelPointer=e.pointerId;wheelLast=wheelPolar(e);wheel.setPointerCapture(e.pointerId);resumeAudio();});
wheel.addEventListener('pointermove',e=>{if(e.pointerId!==wheelPointer)return;e.preventDefault();const a=wheelPolar(e);let delta=a-wheelLast;if(delta>Math.PI)delta-=Math.PI*2;if(delta<-Math.PI)delta+=Math.PI*2;wheelAngle=clamp(wheelAngle+delta*180/Math.PI,-135,135);wheelLast=a;paintWheel();});
function releaseWheel(e){if(e.pointerId===wheelPointer)wheelPointer=null;}
wheel.addEventListener('pointerup',releaseWheel);wheel.addEventListener('pointercancel',releaseWheel);wheel.addEventListener('lostpointercapture',releaseWheel);
function paintWheel(){const keyboard=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0),angle=keyboard?keyboard*95:wheelPointer!==null?wheelAngle:padInput.active?padInput.steering*135:wheelAngle;$('wheelArt').style.transform='rotate('+angle+'deg)';wheel.setAttribute('aria-valuenow',String(Math.round(angle)));}
function updateWheel(dt){if(wheelPointer===null)wheelAngle*=Math.exp(-dt*7);if(Math.abs(wheelAngle)<.05)wheelAngle=0;paintWheel();}
function notify(message,seconds=2){$('notice').textContent=message;noticeUntil=clock+seconds;$('notice').style.opacity='1';}
// The driver uses the actual wheel assemblies, as in the original Mango Edition.
// Never hide their layer or swap them for a second scene-level copy.
const syncOffset=new T.Vector3(),syncLocal=new T.Vector3(),syncTurn=new T.Quaternion();
function syncCar(){const cockpitWheel=car.assemblies.find(p=>p.name==='steering-wheel');if(cockpitWheel?.userData.attached)cockpitWheel.rotation.z=steer/.69*Math.PI*.75;car.root.position.copy(chassis.position);car.root.quaternion.copy(chassis.quaternion);car.root.position.add(syncOffset.set(0,-spec.offset,0).applyQuaternion(car.root.quaternion));if(spec.bike)car.root.rotateZ(bikeDynamics.lean);car.root.updateMatrixWorld(true);const headrest=car.root.getObjectByName('driver-headrest');if(headrest?.userData.attached)headrest.visible=!(firstPerson&&streetLife?.mode==='vehicle');for(let i=0;i<vehicle.wheelInfos.length;i++){const p=wheelParts[i];if(!p?.userData.attached)continue;const w=vehicle.wheelInfos[i],physicsRotation=w.rotation,contact=w.isInContact;w.rotation=visualWheelAngle[i];vehicle.updateWheelTransform(i);w.rotation=physicsRotation;w.isInContact=contact;const t=w.worldTransform;const local=syncLocal.copy(t.position);car.root.worldToLocal(local);p.position.copy(local);p.quaternion.copy(car.root.quaternion).invert().multiply(syncTurn.copy(t.quaternion));}if(spec.bike){const rider=car.root.getObjectByName('rider');if(rider)rider.visible=streetLife?.mode==='vehicle'&&!firstPerson;const fork=car.root.getObjectByName('fork');if(fork)fork.rotation.y=steer;}}

// Integrate once per fixed step, even on displays rendering faster than physics.
world.addEventListener('postStep',()=>updateVisualWheelSpin(world.dt));
function resetVehicleMotion(){simulationClock.reset();if(spec.semi&&!semiTrailer.body)semiTrailer.configure(car);semiTrailer.reset();syncCar();semiTrailer.sync();vehicleMotion.capture(car,true);}
function restore(){chassis.collisionResponse=true;chassis.collisionFilterMask=-1;for(const d of loose){world.removeBody(d.body);scene.remove(d.mesh)}loose.length=0;for(const p of car.assemblies){car.root.add(p);p.position.copy(p.userData.home);p.quaternion.copy(p.userData.homeQuaternion||new T.Quaternion());p.scale.copy(p.userData.homeScale||new T.Vector3(1,1,1));p.userData.attached=true;p.userData.panelDent=0;p.visible=true;}revealWheelMeshes(car);for(const w of vehicle.wheelInfos){w.radius=spec.radius;w.suspensionStiffness=(spec.bike?65:spec.monster?52:32)*(spec.springMultiplier||1);w.frictionSlip=spec.monster?5:3.4;}resetVisualWheelSpin();health=100;}
function detach(part,kick=0,all=false){if(spec.golden)return;if(!part||!part.userData.attached||(!all&&(part.name==='chassis'||part.name==='tub')))return;part.userData.attached=false;part.visible=true;totalLost++;scene.attach(part);const sz=part.userData.size;const body=boxBody(clamp(sz.x,.12,2.3),clamp(sz.y,.12,1.4),clamp(sz.z,.12,2.6),part.name==='engine'?65:part.name==='chassis'?90:part.name==='tub'?45:part.name.startsWith('wheel')?25:12,part.position.x,part.position.y,part.position.z);body.quaternion.copy(part.quaternion);body.velocity.copy(chassis.velocity);const outward=new T.Vector3(part.position.x-chassis.position.x,0,part.position.z-chassis.position.z).normalize();body.velocity.x+=outward.x*kick*.7+(rand()-.5)*4;body.velocity.y+=1+rand()*3+kick*.27;body.velocity.z+=outward.z*kick*.7+(rand()-.5)*4;body.angularVelocity.set((rand()-.5)*8,(rand()-.5)*8,(rand()-.5)*8);body.collisionFilterGroup=2;body.collisionFilterMask=1;body.sleepSpeedLimit=.35;loose.push({mesh:part,body,age:0,size:[sz.x,sz.y,sz.z],carPart:true});let i=wheelParts.indexOf(part);if(i>=0){vehicle.wheelInfos[i].radius=.14;vehicle.wheelInfos[i].suspensionStiffness=8;vehicle.wheelInfos[i].frictionSlip=.4;}while(loose.length>Math.max(64,car.assemblies.length)){const d=loose.shift();world.removeBody(d.body);scene.remove(d.mesh);}}
function burst(point,strength){for(let i=0;i<Math.min(18,5+strength);i++){let p=sparkPool.find(p=>!p.active);if(!p&&sparkPool.length<72){const mesh=new T.Mesh(unitBox,sparkMaterials[i%2]);mesh.scale.set(.035,.035,.16);p={mesh,v:new T.Vector3(),life:0,active:false};sparkPool.push(p);}if(!p)break;p.active=true;p.mesh.position.copy(point);p.mesh.visible=true;scene.add(p.mesh);p.v.set((rand()-.5)*9,rand()*6,(rand()-.5)*9);p.life=.5+rand()*.5;sparks.push(p);}flash=Math.min(.65,strength/35);}

// Defer all body mutations until after the physics solver finishes its step.
chassis.addEventListener('collide',event=>{if(state!=='running'||streetLife?.mode==='foot'||physicsTime-lastImpact<.7)return;const impact=Math.abs(event.contact.getImpactVelocityAlongNormal());if(impact<.8||event.body.collisionFilterGroup===2)return;const kind=event.body.userData?.kind;if(kind==='pedestrian'||kind==='ramp')return;if(event.body===ground&&impact<8)return;const cp=event.contact.bi===chassis?event.contact.ri:event.contact.rj;const point=new T.Vector3(chassis.position.x+cp.x,chassis.position.y+cp.y,chassis.position.z+cp.z);if(!pendingHit||impact>pendingHit.impact)pendingHit={impact,kind:event.body===ground?'ground':kind,point,velocity:new T.Vector3().copy(chassis.velocity)};});
function goldenImpact(hit){lastImpact=physicsTime;health=100;parkingHold=0;if(hit.kind==='ground')return;dentCarPanels(hit);if(hit.impact<(rush?5:8)){burst(hit.point,Math.min(8,hit.impact));crashSound(hit.impact);return;}if(spec.monster){burst(hit.point,Math.min(12,hit.impact));crashSound(Math.min(18,hit.impact));return;}const strength=clamp(hit.impact/8,.8,1.8);environment.blast(hit.point,strength);traffic.blast(hit.point,strength);burst(hit.point,Math.min(12,hit.impact));crashSound(Math.min(10,hit.impact));}
// Cumulative panel crushing uses the car's existing assemblies: no extra draw calls.
 // The original home transforms are restored exactly on recovery and replay restart.
const panelDamage=createPanelDamage(T);function dentCarPanels(hit){panelDamage.dent(hit,car,syncCar);}
 function handleHit(hit){if(spec.golden||rush){goldenImpact(hit);return;}lastImpact=physicsTime;bumps++;parkingHold=0;
  const damage=clamp((hit.impact-2.7)*(hit.kind==='hay'?1.1:1.8)/(spec.armorMultiplier||1),1,60);
  health=Math.max(0,health-damage);
  if((hit.kind!=='ground'&&hit.impact>=16*(spec.armorMultiplier||1))||health<=17){beginWreck(hit);return;}
  dentCarPanels(hit);burst(hit.point,hit.impact);crashSound(hit.impact);
  const candidates=car.assemblies.filter(p=>p.userData.attached&&/fender|pipes|grille|bumper|mirror|headlight|tail.?light|hood|bonnet|door|tailgate|spoiler/i.test(p.name)&&!/wheel|chassis|tub|glass|engine/i.test(p.name));
  candidates.sort((a,b)=>a.getWorldPosition(new T.Vector3()).distanceToSquared(hit.point)-b.getWorldPosition(new T.Vector3()).distanceToSquared(hit.point));
  if(hit.kind!=='ground'&&hit.impact>4.5&&candidates.length)detach(candidates[0],1+hit.impact*.35);
  notify(hit.kind==='ground'?'Hard landing':hit.impact>4.5&&candidates.length?'Bodywork damaged · pieces lost':hit.impact>=1.4?'Bodywork dented':'Small bump',1.3);
 }
function beginWreck(hit){if(spec.golden||rush){goldenImpact(hit);return;}if(state==='wreck'||state==='replay'||state==='wreckReview')return;syncCar();duel?.wreck({vehicleId:spec.id,p:[car.root.position.x-view().ox,car.root.position.y,car.root.position.z],q:car.root.quaternion.toArray(),strength:Math.min(30,Math.max(8,hit.impact))});if(spec.id==='maybach'||vehicleKey(car)==='maybach'||(spec.name||'').includes('Maybach'))maybachDummy.launch(new T.Vector3().copy(chassis.position),new T.Vector3().copy(chassis.velocity),new T.Vector3(0,0,-1).applyQuaternion(chassis.quaternion));director.record(physicsTime,true);const forward=hit.velocity.clone();forward.y=0;if(forward.length()<1)forward.set(0,0,-1).applyQuaternion(car.root.quaternion);forward.normalize();director.mark({point:hit.point,forward,speed:Math.max(hit.impact,hit.velocity.length())},physicsTime);scoring.bank({parked:false,lot:levelIndex,vehicle:spec.id});state='wreck';const blastStrength=Math.max(.8,hit.impact/16);traffic.blast(hit.point,blastStrength);environment.blast(hit.point,blastStrength);terrain.blast(hit.point,blastStrength);wreckTime=0;clearInput();health=0;const kick=clamp(hit.impact*.42,6,13);for(const part of car.assemblies)detach(part,kick,true);chassis.collisionResponse=false;chassis.collisionFilterMask=0;document.body.classList.add('cinematic');$('replayHUD').hidden=false;$('replayTitle').textContent='WRECKED';$('replayAngle').textContent='REPLAY INCOMING';$('replayProgress').style.width='0%';$('impactStats').textContent=Math.round(Math.max(hit.impact,hit.velocity.length())*2.237)+' MPH / '+car.assemblies.length+' PARTS SCATTERED';$('skipReplay').textContent='Skip →';flash=.85;crashSound(35);}
function explode(){if(state!=='running')return;beginWreck({impact:25,point:new T.Vector3().copy(chassis.position),velocity:new T.Vector3().copy(chassis.velocity)});}
function startReplay(){state='replay';clearInput();$('wreckPanel').hidden=true;$('replayHUD').hidden=false;$('replayTitle').textContent='INSTANT REPLAY';$('skipReplay').textContent='Skip replay →';document.body.classList.add('cinematic');if(!director.begin())showWreck();}
function showWreck(){state='wreckReview';$('replayHUD').hidden=true;$('wreckPanel').hidden=false;const info=director.getImpact();$('wreckSpeed').textContent=Math.round((info?.speed||0)*2.237);$('wreckParts').textContent=car.assemblies.filter(p=>!p.userData.attached).length;$('wreckPenalty').textContent='25% of earned points banked';renderScoreResults('wreckScoring',scoring.snapshot(time).result);}
function continueWreck(){start();}
$('skipReplay').onclick=()=>{director.stop();showWreck();};$('continueWreck').onclick=continueWreck;$('watchAgain').onclick=startReplay;
function recover(initial=false){if(rush&&!initial){start();return;}effects.reset();navigation.reset();radarTarget=null;parkingState=null;tossHoop.reset();maybachDummy.reset();streetLife?.reset();const preserveScore=spec.golden&&!initial;gateProgress=0;const resetWorld=initial||!isSecret();if(resetWorld){environment.reset(levelIndex);terrain.reset(view().ox,lot().style);barrelEffects.clear();}if(initial){contracts?.reset();for(const item of view().rideables||[]){item.body.position.copy(item.homePosition);item.body.quaternion.copy(item.homeQuaternion);item.body.aabbNeedsUpdate=true;item.mesh.position.copy(item.homePosition);item.mesh.position.y=0;item.mesh.quaternion.copy(item.homeQuaternion);}objective?.reset();objectiveClock=0;}if(!preserveScore){scoring.reset(spec.scoreMultiplier);runScore=0;}failures.reset(spec.id==='e250');hitFeedback.clear();if(initial)crowd.reset(levelIndex,view().ox,isSecret()?{count:160,routes:secretView.routes}:{});pendingHit=null;director.reset();restore();if(resetWorld)traffic.reset(levelIndex);resetLevelDestruction();if(isSecret()&&!trafficLOD)trafficLOD=createTrafficLOD(T,secretView);if(!isSecret()){if(!view().trafficLOD)view().trafficLOD=createTrafficLOD(T,{...view(),parked:traffic.active},lot().realWorld?28:34);hospitalLOD=view().trafficLOD;}const [x,z,yaw]=lot().spawn;chassis.position.set(view().ox+x,Math.max(1.05,spec.offset+.2),z);chassis.quaternion.setFromEuler(0,yaw,0);chassis.velocity.setZero();chassis.angularVelocity.setZero();chassis.force.setZero();chassis.torque.setZero();chassis.aabbNeedsUpdate=true;chassis.wakeUp();for(let i=0;i<vehicle.wheelInfos.length;i++){const w=vehicle.wheelInfos[i];w.rotation=0;w.deltaRotation=0;w.suspensionLength=spec.suspension||.29;vehicle.applyEngineForce(0,i);vehicle.setBrake(0,i);}steer=0;wheelAngle=0;parkingHold=0;lastDirection=0;reverseTravel=0;selectedGear=1;lastImpact=physicsTime+.4;camInit=false;orbitMode='follow';paintCamera();orbitPitch=.52;orbitDistance=spec.semi?24:spec.monster?18:13;clearInput();if(!initial){if(spec.golden)notify('Golden recovery · no penalty',1.2);else{bumps++;penalty+=10;notify('Unbanked points lost · reset +10s');}}resetVehicleMotion();if(initial&&isSecret()){cityShells?.update();trafficLOD?.update(chassis.position.x-view().ox,chassis.position.z);destructionLoop.reset();secretView.detail.update(0,chassis.position.x-view().ox,chassis.position.z,true);}}
function useLevelVehicle(){releaseBorrowed();director.reset();restore();car.root.visible=false;car=(isSecret()&&!menuVehicleChosen)||selectedMonster?monsterItem():goldenMode?goldenItem(vehicleIndex):garage[vehicleIndex];spec=car.config;car.root.visible=true;configureVehicle();}
function loadLevel(i,{multiplayer=false}={}){i=clamp(i,0,LOTS.length);if(duel?.info().ready&&!multiplayer&&i!==duel.info().level)return false;if(!unlocked(i)&&!multiplayer)return false;if(i===LOTS.length){ensureSecretCity();if(!menuVehicleChosen)goldenMode=true;}setRush(false);streetLife?.reset();levelIndex=i;goalFocus='park';levelMode=modeFor(i);useLevelVehicle();document.body.classList.toggle('secret-level',isSecret());lots.show(levelIndex);boundary.show(view(),isSecret());tossHoop.show(view(),isSecret());paintLotLighting();recover(true);renderGarage();renderLots();return true;}
function paintLotLighting(){
 const dusk=lot().style==='churchStreet',horizon=dusk?0x5a749b:lot().theme;
 document.body.classList.toggle('church-street',dusk);
 $('dockCamera').hidden=!dusk;
 scene.background.setHex(horizon);
 scene.fog.color.setHex(horizon);
 scene.fog.near=isSecret()?180:110;
 scene.fog.far=isSecret()?600:240;
 sky.theme(horizon,dusk);
 hemisphere.color.setHex(dusk?0xc1d7f8:0xfff3d9);
 hemisphere.groundColor.setHex(dusk?0x70737e:0x667d50);
 hemisphere.intensity=dusk?1.7:1.5;
 sun.color.setHex(dusk?0x9fb9e5:0xffdfaa);
 sun.intensity=dusk?1.08:2.5;
 camera.far=isSecret()?900:520;
}
function ensureSecretCity(){if(secretView)return;secretView=buildSecretCity({T,C,scene,lots,groundMat,rampMat});environment.register(lots.breakables.filter(e=>e.level===LOTS.length));objective=createDestructionObjective({view:secretView,crowd,onClear:t=>{destructionLoop?.clear(t);if(t.kind!=='person')streetLife?.economy.earn(t.kind==='building'?15:4);}});destructionLoop=createDestructionLoop({view:secretView,objective,environment,traffic,scoring,protectedPositions:()=>[...(borrowed?[borrowed.position]:[]),...(contracts?.protectedPositions()||[])],onAward:(points,chain,mult)=>{if(chain===1||chain%3===0)hitFeedback.show(points,scoring.snapshot(time).pending,chain,mult);},onJob:job=>{streetLife?.economy.earn(75);notify('Job '+job.number+' complete · $75 cash · '+job.banked.toLocaleString()+' banked'+(job.quick?' · quick bonus':''),2);}});contracts=createDemolitionContracts({T,view:secretView,economy:streetLife.economy,notify});cityShells=createCityShells(T,secretView);traffic.reset(LOTS.length);trafficLOD=createTrafficLOD(T,secretView);}
function start(){if(!unlocked(levelIndex)&&!duel?.info().ready)return;maybachDummy.reset();if(isSecret()&&['running','paused'].includes(state))destructionLoop.save(spec.id,time);document.body.append(document.querySelector('.top'));if(isSecret()&&!spec.monster)useLevelVehicle();document.body.classList.add('playing');director.reset();document.body.classList.remove('cinematic');$('replayHUD').hidden=true;$('wreckPanel').hidden=true;time=0;runScore=0;totalLost=0;penalty=0;bumps=0;deadTime=0;recover(true);
 if(rush)setRush(true);
 else if(!isSecret()&&!duel?.info().ready&&!bayFits(spec,lot().target))goalFocus='destroy';
 state='running';$('intro').hidden=true;$('finish').hidden=true;$('pausePanel').hidden=true;$('hud').hidden=false;$('touch').hidden=false;$('cameraTools').hidden=false;$('explodeButton').hidden=true;notify(spec.noBrakes?'No brakes · opposite gear + gas slows you down':spec.id==='nova'?'1,200 HP · use a light throttle':'',spec.noBrakes||spec.id==='nova'?3:0);hud();paintParkerGoal();resumeAudio();}
function finish(){
 if(duel?.info().ready)return;
 if(isSecret()){finishDestruction();return;}
 $('resultDistance').parentElement.querySelector('small').textContent='RATING';$('resultParts').parentElement.querySelector('small').textContent='BUMPS';
 const previouslyOpen=LOTS.slice(0,ORIGINAL_LOT_COUNT).filter((_,i)=>unlocked(i)).length,wasGoldUnlocked=goldUnlocked();
 document.body.classList.remove('playing');state='ended';clearInput();$('touch').hidden=true;$('cameraTools').hidden=true;$('finish').hidden=false;$('parkerGoals').hidden=true;
 const elapsed=time+penalty,stars=spec.golden?3:bumps===0&&elapsed<=lot().par?3:bumps<=2?2:1,previous=saves[levelIndex];
 const result=scoring.bank({parked:true,stars,elapsed,par:lot().par,failures:failures.snapshot().count,lot:levelIndex,vehicle:spec.id});runScore=result.total;renderScoreResults('finishScoring',result);
 if(!spec.golden&&(!(previous?.stars>=1)||stars>previous.stars||(stars===previous.stars&&elapsed<previous.time)))saves[levelIndex]={...previous,stars,time:Math.round(elapsed)};
 if(!spec.golden&&stars>(previous?.stars||0))streetLife.economy.earn((stars-(previous?.stars||0))*75);
 try{progressStorage.setItem('parkside-chaos-saves-v1',JSON.stringify(saves))}catch{}
 $('finishAward').innerHTML=medalBadge('Parking',stars);$('finishTag').textContent='BAY '+lot().code+' / PARKED';$('finishTitle').textContent=stars===3?'Perfect parking.':'Nicely parked.';
 $('resultDistance').textContent='★'.repeat(stars)+'☆'.repeat(3-stars);$('resultTime').textContent=Math.round(elapsed);$('resultParts').textContent=bumps;
 $('best').textContent=stars===3?'Clean, accurate and on time.':'For three stars: no bumps, within '+lot().par+' seconds.';
 const nowOpen=LOTS.slice(0,ORIGINAL_LOT_COUNT).filter((_,i)=>unlocked(i)).length,newChapter=nowOpen>previouslyOpen;
 completionNext=newChapter?previouslyOpen:nextLotIndex(levelIndex,saves);if(completionNext!==null&&modeFor(completionNext)!==modeFor(levelIndex))completionNext=null;
 if(newChapter){$('finishTag').textContent='LOTS '+(previouslyOpen+1)+'–'+nowOpen+' UNLOCKED';$('best').textContent='Eight new parking challenges are open.';}
 else if(!wasGoldUnlocked&&goldUnlocked()){$('finishTag').textContent='GOLD FLEET UNLOCKED';$('finishTitle').textContent='Go for gold.';$('best').textContent='Golden fleet and Golden Grounds unlocked.';}
 else if(spec.golden){$('finishTag').textContent='GOLDEN RUN COMPLETE';$('best').textContent='No penalties · original challenge ratings preserved.';}
 else if(goldUnlocked()){$('finishTag').textContent='ALL '+ORIGINAL_LOT_COUNT+' ORIGINAL LOTS COMPLETE';$('finishTitle').textContent='Parking mastered.';$('best').textContent='Your golden fleet is unlocked in the garage.';}
 $('nextLot').textContent=!wasGoldUnlocked&&goldUnlocked()?'Try the golden fleet →':completionNext===null?'Choose a lot':newChapter?'Enter new lots →':'Next lot →';renderLots();renderGarage();
}
function finishDestruction(){if(!isSecret()){finishLevelDestruction();return;}if(!['running','paused'].includes(state)||!isSecret())return;$('pausePanel').hidden=true;state='ended';document.body.classList.remove('playing');clearInput();$('touch').hidden=true;$('cameraTools').hidden=true;$('finish').hidden=false;const progress=destructionLoop.getInfo();destructionLoop.save(spec.id,time);const result=scoring.bank({parked:true,endless:true,stars:3,elapsed:time,lot:LOTS.length,vehicle:spec.id});runScore=result.total;renderScoreResults('finishScoring',result);secretClear={time:Math.round(time),score:result.total,vehicle:spec.id};try{progressStorage.setItem('parkside-streets-secret-clear-v1',JSON.stringify(secretClear));}catch{}$('finishAward').replaceChildren();$('finishTag').textContent='GOLDEN GROUNDS / RUN BANKED';$('finishTitle').textContent='Demolition payday.';$('resultDistance').textContent=progress.jobs;$('resultDistance').parentElement.querySelector('small').textContent='JOBS';$('resultTime').textContent=Math.round(time);$('resultParts').textContent=progress.total;$('resultParts').parentElement.querySelector('small').textContent='TARGETS';$('best').textContent='Best chain: '+progress.record.chain+' · Destroyed: '+progress.total+' · Restart for another run.';completionNext=null;$('nextLot').textContent='Back to garage →';renderLots();}

function finishLevelDestruction(){
 if(rush)return;
 if(!['running','paused'].includes(state)||duel?.info().ready)return;
 const p=levelDestruction.update();if(!p.medal){notify('Reach 25% destruction for bronze, then bank your run.',2);return;}
 const result=scoring.bank({parked:true,endless:true,elapsed:time,lot:levelIndex+':destroy',vehicle:spec.id});runScore=result.total;
 const previous=saves[levelIndex]||{};saves[levelIndex]={...previous,destruction:Math.max(previous.destruction||0,p.medal),destructionBest:Math.max(previous.destructionBest||0,result.total)};
 try{progressStorage.setItem('parkside-chaos-saves-v1',JSON.stringify(saves));}catch{}
 state='ended';document.body.classList.remove('playing');clearInput();$('touch').hidden=true;$('cameraTools').hidden=true;$('pausePanel').hidden=true;$('finish').hidden=false;$('parkerGoals').hidden=true;
 $('finishAward').innerHTML=medalBadge('Destruction',p.medal);$('finishTag').textContent=MEDAL_NAMES[p.medal].toUpperCase()+' DESTRUCTION MEDAL';$('finishTitle').textContent=p.medal===3?'Beautiful destruction.':'Demolition payday.';
 $('resultDistance').textContent=MEDAL_NAMES[p.medal];$('resultDistance').parentElement.querySelector('small').textContent='MEDAL';$('resultTime').textContent=Math.round(time);$('resultParts').textContent=p.percent+'%';$('resultParts').parentElement.querySelector('small').textContent='DESTROYED';
 renderScoreResults('finishScoring',result);$('best').textContent=p.destroyed+' targets destroyed · '+tossHoop.getInfo().baskets+' baskets. '+(p.medal<3?MEDAL_NAMES[p.medal+1]+' medal at '+p.nextPercent+'% destruction.':'Gold earned. Parking medal is tracked separately.');
 completionNext=nextLotIndex(levelIndex,saves);if(completionNext!==null&&modeFor(completionNext)!==modeFor(levelIndex))completionNext=null;$('nextLot').textContent=completionNext===null?'Choose a lot':'Next lot →';renderLots();renderGarage();
}

function renderScoreResults(id,result){if(!result)return;const el=$(id);el.replaceChildren();const title=document.createElement('b');title.className='score-result-title';title.textContent=spec.name+' · '+(result.destructionComplete?'City cleared':result.parked?'Score banked':'Wreck · 25% retained');el.append(title);for(const [label,value] of [[result.destructionComplete?'Clear bonus':'Parking',result.parkingPoints],['Destruction',result.destructionPoints],['Pedestrians',result.pedestrianPoints],['Limped Home',result.failurePoints],['Vehicle multiplier','×'+spec.scoreMultiplier+' included'],['Earned',result.total],['BANKED',result.banked]]){if(['Limped Home','Destruction','Parking','Pedestrians'].includes(label)&&!value)continue;const row=document.createElement('div');row.className='score-result-row'+(label==='BANKED'?' total':'');const a=document.createElement('span'),b=document.createElement('b');a.textContent=label;b.textContent=typeof value==='number'?value.toLocaleString():value;row.append(a,b);el.append(row);}const best=document.createElement('small');best.textContent=(result.newBest?'NEW BEST · ':'BEST · ')+result.best.toLocaleString()+'  /  BANK '+result.bank.toLocaleString();el.append(best);}
function nextLevel(){return state==='ended'?completionNext:nextLotIndex(levelIndex,saves);}

function paintGear(){document.querySelectorAll('[data-gear]').forEach(b=>{const active=Number(b.dataset.gear)===selectedGear;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});}
function configureVehicle(){
 spec=tunedConfig(car.config,streetLife.economy.upgradeInfo(vehicleKey(car)));paintVehicle(car,streetLife.economy.upgradeInfo(vehicleKey(car)).paint);
 chassis.mass=spec.mass;chassis.angularDamping=spec.monster?.65:.48;bikeDynamics.reset();chassis.angularFactor.set(spec.monster?.55:1,1,spec.monster?.55:1);chassis.collisionFilterMask=-1;chassis.userData={kind:spec.monster?'monster truck':'player car',monster:!!spec.monster};world.solver.iterations=spec.monster?12:8;while(chassis.shapes.length)chassis.removeShape(chassis.shapes[0]);chassis.addShape(new C.Box(new C.Vec3(...spec.box)),new C.Vec3(0,spec.center+(spec.monster?.5:0),0));if(spec.monster){const bumper=new C.Box(new C.Vec3(1.46,.18,2.88));bumper.material=skidMat;chassis.addShape(bumper,new C.Vec3(0,-.22,0));for(const z of [spec.front,spec.rear])for(const x of [-spec.track,spec.track]){const tire=new C.Cylinder(1.02,1.02,.75,12);tire.material=tireProxyMat;chassis.addShape(tire,new C.Vec3(x,-.05,z),new C.Quaternion().setFromEuler(0,0,Math.PI/2));}}chassis.updateMassProperties();chassis.updateBoundingRadius();chassis.aabbNeedsUpdate=true;
 if(vehicle.wheelInfos.length!==(spec.bike?2:4)){vehicle.wheelInfos.length=0;for(let i=0;i<(spec.bike?2:4);i++)vehicle.addWheel({radius:spec.radius,directionLocal:new C.Vec3(0,-1,0),axleLocal:new C.Vec3(-1,0,0),chassisConnectionPointLocal:new C.Vec3(),suspensionStiffness:32,suspensionRestLength:.29,maxSuspensionTravel:.22,frictionSlip:3.8,dampingRelaxation:2.3,dampingCompression:4.4,maxSuspensionForce:90000,rollInfluence:.07});}
 vehicle.wheelInfos.forEach((w,i)=>{w.radius=spec.radius;w.chassisConnectionPointLocal.set(spec.bike?0:i%2?spec.track:-spec.track,spec.bike?0:spec.monster?.46:-.04,(spec.bike?i===0:i<2)?spec.front:spec.rear);w.suspensionRestLength=spec.suspension||.29;w.maxSuspensionTravel=(spec.monster?.48:.22)*(spec.travelMultiplier||1);w.suspensionStiffness=(spec.bike?65:spec.monster?52:32)*(spec.springMultiplier||1);w.maxSuspensionForce=spec.bike?10000:spec.monster?240000:90000;w.dampingRelaxation=(spec.monster?4:2.3)*Math.sqrt(spec.springMultiplier||1);w.dampingCompression=(spec.monster?6:4.4)*Math.sqrt(spec.springMultiplier||1);w.rollInfluence=spec.bike?0:spec.monster?.04:.07;});
 wheelParts=vehicle.wheelInfos.map((w,i)=>car.assemblies.find(p=>p.name===(spec.bike?'wheel-'+(i===0?'front':'rear'):'wheel-'+(i<2?'front':'rear')+'-'+(i%2?'left':'right'))));
 semiTrailer.configure(car);
 const wheelCount=revealWheelMeshes(car);
 if(wheelCount<(spec.bike?2:4))console.warn('Vehicle spawned with missing wheel assemblies:',spec.id,wheelCount);
 director.setParts(car.assemblies);
 const brakeButton=document.querySelector('[data-input=brake]'),holdButton=document.querySelector('[data-input=handbrake]');for(const b of [brakeButton,holdButton]){b.disabled=!!spec.noBrakes;b.classList.toggle('broken',!!spec.noBrakes);}brakeButton.querySelector('span').textContent=spec.noBrakes?'BROKEN':'BRAKE';holdButton.querySelector('span').textContent=spec.noBrakes?'Broken':'Hold';
}
function selectVehicle(i){
 if(state!=='menu'||!garage[i]||goldenMode&&!goldUnlocked())return;if(isSecret())loadLevel(0);selectedMonster=false;director.reset();restore();car.root.visible=false;vehicleIndex=i;car=goldenMode?goldenItem(i):garage[i];spec=car.config;car.root.visible=true;configureVehicle();recover(true);
 try{progressStorage.setItem('parkside-chaos-car',spec.id);}catch{}renderGarage();renderLots();
}
function setGoldenMode(value){if(state!=='menu'||value&&!goldUnlocked())return;if(!value&&isSecret())loadLevel(0);goldenMode=!!value;selectVehicle(vehicleIndex);}
function showroomItems(){const items=garage.map((base,i)=>goldenMode?goldenItem(i):base);if(goldUnlocked())items.push(monsterItem());return items;}
function selectShowroomVehicle(i){if(i<garage.length){selectVehicle(i);return;}if(state!=='menu'||!goldUnlocked())return;selectedMonster=true;useLevelVehicle();recover(true);try{progressStorage.setItem('parkside-chaos-car','monster-gold');}catch{}renderGarage();renderLots();}
function renderGarage(){
 $('goldFleet').disabled=!goldUnlocked();for(const button of document.querySelectorAll('[data-fleet]')){const selected=(button.dataset.fleet==='gold')===goldenMode;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));}
 garageMenu?.render();
}
for(const button of document.querySelectorAll('[data-fleet]'))button.onclick=()=>setGoldenMode(button.dataset.fleet==='gold');


function medalBadge(kind,tier=0){return '<span class="medal medal-'+tier+'" title="'+kind+': '+MEDAL_NAMES[tier]+'"><i aria-hidden="true">'+(tier?'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2 3 6.2 6.8 1-4.9 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1Z"/></svg>':'·')+'</i><span>'+kind+'<b>'+MEDAL_NAMES[tier]+'</b></span></span>';}
function renderLots(){
 const wrap=$('lotList');wrap.replaceChildren();
 const tabs=document.createElement('div');tabs.className='level-modes';tabs.setAttribute('aria-label','Game mode');
 for(const [id,label] of [['training','Training'],['real','Real Locations'],['free','Free Roam']]){const b=document.createElement('button');b.id='mode-'+id;b.className='pill';b.textContent=label+(id==='free'&&!goldUnlocked()?' 🔒':'');b.setAttribute('aria-pressed',String(levelMode===id));b.onclick=()=>{levelMode=id;const next=id==='training'?0:id==='real'?ORIGINAL_LOT_COUNT:LOTS.length;if(modeFor(levelIndex)!==id&&unlocked(next))loadLevel(next);else renderLots();};tabs.append(b);}wrap.append(tabs);
 const groups={};for(const id of ['training','real','free']){const g=document.createElement('div');g.className='mode-levels';g.hidden=levelMode!==id;groups[id]=g;wrap.append(g);}

 LOTS.forEach((l,i)=>{
  if(i%8===0){const d=document.createElement('div'),open=unlocked(i),done=saves.slice(i,i+8).filter(s=>s?.stars>=1||s?.destruction>=1).length;d.className='bonus-divider'+(open?' open':'');
   const title=l.realWorld?'MONMOUTH COUNTY':['CLASSIC','BONUS','EXPERT'][Math.floor(i/8)];
   d.innerHTML='<b>'+title+'</b><small>'+done+' / '+Math.min(8,LOTS.length-i)+' cleared</small>';groups[modeFor(i)].append(d);}
  const locked=!unlocked(i),b=document.createElement('button');b.className='lot-card'+(i===levelIndex?' selected':'')+(locked?' locked':'');b.disabled=locked;
  b.setAttribute('aria-label','Lot '+(i+1)+': '+l.name+(locked?', locked':''));b.setAttribute('aria-pressed',String(i===levelIndex));
  b.innerHTML='<span class="lot-num">'+String(i+1).padStart(2,'0')+'</span><span><b>'+l.name+'</b><small>'+(locked?'Finish lots 1–'+(Math.floor(i/8)*8):(!bayFits(spec,l.target)?'Too large to park':l.kind)+(scoring.best(i,spec.id)?' · BEST '+scoring.best(i,spec.id).toLocaleString():''))+'</small></span><em>'+(locked?'🔒':('<span class="lot-medals">'+medalBadge('Park',saves[i]?.stars||0)+medalBadge('Destroy',saves[i]?.destruction||0)+'</span>'))+'</em>';
  b.onclick=()=>loadLevel(i);groups[modeFor(i)].append(b);
 });const secretButton=document.createElement('button');secretButton.id='secretLot';secretButton.className='lot-card secret-lot'+(isSecret()?' selected':'')+(!goldUnlocked()?' locked':'');secretButton.disabled=!goldUnlocked();secretButton.setAttribute('aria-pressed',String(isSecret()));secretButton.innerHTML='<span class="lot-num">✦</span><span><b>Golden Grounds</b><small>'+(goldUnlocked()?'City · suburbs · harbor · forest':'Earn either medal on all 24 training levels')+'</small></span><em>'+(goldUnlocked()?(secretClear?'ENDLESS':'SECRET'):'🔒')+'</em>';secretButton.onclick=()=>loadLevel(LOTS.length);groups.free.append(secretButton);const canStart=unlocked(levelIndex)&&modeFor(levelIndex)===levelMode;$('start').disabled=!canStart;
 const fits=isSecret()||bayFits(spec,lot().target);
 $('start').textContent=!canStart?'Earn a medal on all 24 training lots':!fits?'Destroy →':'Play →';
 $('rushStart').hidden=!canStart||isSecret();
 const record=scoring.best(levelIndex+':rush',spec.id);
 $('rushBest').textContent='60 s · '+(record?'Best '+record.toLocaleString():'Chain hits');
 const brief=$('lotBrief');
 brief.classList.toggle('warning',!fits&&canStart);
 if(!canStart)brief.textContent='Earn a Park or Destroy medal in each training lot to unlock Free Roam.';
 else if(isSecret())brief.textContent='Free Roam · Complete demolition jobs and explore Golden Grounds.';
 else if(!fits)brief.textContent=spec.semi?'Trailer too long. Park at Church Street or wreck this lot.':'This vehicle won’t fit the bay. You can still wreck the lot.';
 else{
  const best=saves[levelIndex]?.time;
  brief.textContent=lot().code+'  ·  '+lot().kind+'  ·  Par '+lot().par+' s'+(best?'  ·  Best '+best+' s':'');
 }

}
function openMenu(){setRush(false);goalFocus='park';duel?.leave();duelUI?.hide();if(isSecret()&&['running','paused','ended'].includes(state))destructionLoop.save(spec.id,time);$('intro').querySelector('.panel').prepend(document.querySelector('.top'));const freshGold=state==='ended'&&$('finishTag').textContent==='GOLD FLEET UNLOCKED';document.body.classList.remove('playing');state='menu';clearInput();$('finish').hidden=true;$('pausePanel').hidden=true;$('intro').hidden=false;$('hud').hidden=true;$('touch').hidden=true;$('cameraTools').hidden=true;recover(true);if(freshGold)setGoldenMode(true);renderGarage();renderLots();garageMenu?.show('vehicle');}
function pause(){streetLife?.closeShop();if(state==='running'||state==='countdown'){pausedFrom=state;state='paused';clearInput();hud();$('pausePanel').hidden=false;$('touch').hidden=true;}else if(state==='paused'){state=pausedFrom;$('pausePanel').hidden=true;$('touch').hidden=false;}}
function clearInput(){streetLife?.resetInput();if(typeof cameraPointers!=='undefined')cameraPointers.clear();controller?.suspend();padInput={gas:0,brake:0,steering:0,handbrake:false};wheelPointer=null;wheelAngle=0;paintWheel();for(const k in keys)delete keys[k];for(const k in touch)delete touch[k];document.querySelectorAll('.pressed').forEach(b=>b.classList.remove('pressed'));}
$('goalPark').onclick=()=>setGoalFocus('park');$('goalDestroy').onclick=()=>setGoalFocus('destroy');$('bankDestruction').onclick=finishLevelDestruction;$('start').onclick=start;$('again').onclick=start;$('restart').onclick=start;$('resume').onclick=pause;$('pauseButton').onclick=pause;$('cameraButton').onclick=()=>setCamera(orbitMode==='follow'?'back':orbitMode==='back'?'top':'follow');$('recover').onclick=()=>{if(state==='paused')pause();if(state==='running')recover()};$('menu').onclick=openMenu;$('pauseMenu').onclick=openMenu;$('nextLot').onclick=()=>{const next=nextLevel(),carryRush=!!rush;if(next===null)openMenu();else if(loadLevel(next)){if(carryRush)setRush(true);start();}};for(const b of document.querySelectorAll('[data-gear]'))b.onclick=()=>{selectedGear=Number(b.dataset.gear);paintGear();};$('explodeButton').onclick=()=>{pause();explode()};$('endDestruction').onclick=finishDestruction;
window.addEventListener('keydown',e=>{if(duelUI?.open)return;if(streetLife.shopOpen){if(e.code==='Escape'){e.preventDefault();streetLife.closeShop();}return;}if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.repeat)return;if(state==='menu'&&garageMenu){if(garageMenu.step==='vehicle'&&['ArrowLeft','ArrowRight'].includes(e.code)){garageMenu.cycle(e.code==='ArrowLeft'?-1:1);return;}if(e.code==='Enter'&&!['BUTTON','INPUT','SELECT'].includes(document.activeElement?.tagName)){$(garageMenu.defaultButton).click();return;}if(e.code==='Escape'){garageMenu.show('vehicle');return;}}if(e.code==='KeyP'||e.code==='Escape'){if(state==='replay'||state==='wreck'){director.stop();showWreck();}else pause();}if(e.code==='KeyM'&&state==='running'&&!$('liveMap').hidden)navigation.toggle();if(e.code==='KeyF'&&state==='running')togglePerspective();if(e.code==='KeyC')setCamera(orbitMode==='follow'?'back':orbitMode==='back'?'top':'follow');if(e.code==='KeyX'){if(streetLife.mode==='foot')streetLife.cycleWeapon();else selectedGear*=-1;}if(e.code==='KeyR'&&state==='running')recover();if(e.code==='KeyH'&&state==='running')streetLife.hulk.toggle();if(e.code==='KeyQ'&&state==='running')streetLife.hulk.split();if(e.code==='KeyE'&&state==='running')streetLife.interact();});window.addEventListener('keyup',e=>delete keys[e.code]);
for(const b of document.querySelectorAll('[data-input]')){b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touch[b.dataset.input]=true;b.classList.add('pressed');resumeAudio()});const release=()=>{touch[b.dataset.input]=false;b.classList.remove('pressed')};b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);}
window.addEventListener('blur',()=>{clearInput();if(state==='running'||state==='countdown')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();if(state==='running'||state==='countdown')pause()}});
// A short pitched chime confirms a gate or a new destruction chain.
function cue(hz){
 if(!sound||!audioCtx)return;
 const t=audioCtx.currentTime,osc=audioCtx.createOscillator(),amp=audioCtx.createGain();
 osc.frequency.setValueAtTime(hz,t);osc.frequency.setValueAtTime(hz*1.5,t+.06);
 amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(.055,t+.012);
 amp.gain.exponentialRampToValueAtTime(.0001,t+.23);
 osc.connect(amp).connect(audioCtx.destination);osc.start(t);osc.stop(t+.25);
}
let audioCtx,engineOsc,gain,sound=false;function resumeAudio(){if(sound){if(!audioCtx){audioCtx=new(window.AudioContext||window.webkitAudioContext)();engineOsc=audioCtx.createOscillator();engineOsc.type='sawtooth';gain=audioCtx.createGain();gain.gain.value=0;const filter=audioCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=480;engineOsc.connect(filter).connect(gain).connect(audioCtx.destination);engineOsc.start();}audioCtx.resume().catch(()=>{});}}
$('sound').onclick=()=>{sound=!sound;$('sound').classList.toggle('active',sound);$('sound').setAttribute('aria-pressed',String(sound));$('sound').querySelector('span').textContent=sound?'Sound on':'Sound off';resumeAudio();};let lastCrashAudio=-1,crashNoise=null;function crashSound(n){if(!sound||!audioCtx||physicsTime-lastCrashAudio<.08)return;lastCrashAudio=physicsTime;if(!crashNoise){const count=Math.floor(audioCtx.sampleRate*.22);crashNoise=audioCtx.createBuffer(1,count,audioCtx.sampleRate);const data=crashNoise.getChannelData(0);for(let i=0;i<count;i++)data[i]=(Math.random()*2-1)*(1-i/count);}const buffer=crashNoise;const src=audioCtx.createBufferSource(),g=audioCtx.createGain();g.gain.value=Math.min(.35,n*.012);src.buffer=buffer;src.connect(g).connect(audioCtx.destination);src.start();if(n>=30){const bass=audioCtx.createOscillator(),boom=audioCtx.createGain();bass.type='triangle';bass.frequency.setValueAtTime(135,audioCtx.currentTime);bass.frequency.exponentialRampToValueAtTime(28,audioCtx.currentTime+.8);boom.gain.setValueAtTime(.45,audioCtx.currentTime);boom.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+1.1);bass.connect(boom).connect(audioCtx.destination);bass.start();bass.stop(audioCtx.currentTime+1.2);}}
function physics(dt){
 const alpha=simulationClock.advance(dt,physicsStep,()=>vehicleMotion.capture(car),()=>['running','countdown','menu','wreck'].includes(state));
 if(state!=='replay'&&state!=='wreckReview')vehicleMotion.render(alpha);
}
const physicsForward=new C.Vec3(),physicsUp=new C.Vec3(),forwardAxis=new C.Vec3(0,0,-1),upAxis=new C.Vec3(0,1,0);
function physicsStep(dt){const stepX=chassis.position.x-view().ox,stepZ=chassis.position.z;physicsTime+=dt;input={gas:Math.max(keys.KeyW||keys.ArrowUp||keys.KeyS||keys.ArrowDown||touch.gas?1:0,padInput.gas||0),brake:Math.max(touch.brake?1:0,padInput.brake||0),left:keys.KeyA||keys.ArrowLeft||touch.left,right:keys.KeyD||keys.ArrowRight||touch.right,handbrake:keys.Space||touch.handbrake||padInput.handbrake};const active=state==='running'&&streetLife.mode==='vehicle'&&(!duel||duel.canAct())&&!duelUI?.open;streetLife.beforeStep(dt,active?{}:keys,padInput);if(!active)input={gas:0,brake:0,left:false,right:false,handbrake:false};if(spec.noBrakes)input.handbrake=false;const fwd=chassis.quaternion.vmult(forwardAxis,physicsForward);forwardSpeed=chassis.velocity.dot(fwd);speed=chassis.velocity.length();const off=Math.abs(chassis.position.x-view().ox)>(lot().halfSize||48)||Math.abs(chassis.position.z)>(lot().halfSize||48);const axis=(input.left?1:0)-(input.right?1:0)||(wheelPointer!==null?-wheelAngle/135:padInput.active?-padInput.steering:-wheelAngle/135);const desired=active?axis*(spec.bike?.48/(1+speed*.07):.69/(1+speed*.025)):0;steer+=(desired-steer)*Math.min(1,dt*10);vehicle.setSteeringValue(steer,0);vehicle.setSteeringValue(spec.bike?0:steer,1);
 let engine=0,brake=spec.noBrakes?0:active?3:45;const motor=car.assemblies.find(p=>p.name==='engine').userData.attached;
 const desiredGear=keys.KeyW||keys.ArrowUp?1:keys.KeyS||keys.ArrowDown?-1:selectedGear;
 const throttle=input.gas;
 if(active){const nearBay=!isSecret()&&Math.hypot(chassis.position.x-view().ox-parkingTarget().x,chassis.position.z-parkingTarget().z)<8;failures.update(dt,{moving:speed>.8,nearBay});}
 const fault=failures.snapshot();
 if(active&&health>0&&motor){if(spec.noBrakes){if(throttle)engine=throttle*motorForce(spec.power,desiredGear,forwardSpeed,desiredGear>0?spec.maxSpeed:(spec.reverseSpeed||4));}else if(input.brake>0||input.handbrake)brake=input.handbrake?40:3+37*input.brake;else if(throttle){if(forwardSpeed*desiredGear<-.3)brake=32*throttle;else{engine=throttle*motorForce(spec.power,desiredGear,forwardSpeed,desiredGear>0?spec.maxSpeed:(spec.reverseSpeed||4));brake=0;}}}
 const webScale=duel?.movementScale()||1;engine*=fault.throttleFactor*webScale;if(active&&webScale<1){const groundSpeed=Math.hypot(chassis.velocity.x,chassis.velocity.z),drag=Math.exp(-(groundSpeed>5.5?4.8:1.65)*dt);chassis.velocity.x*=drag;chassis.velocity.z*=drag;if(groundSpeed>5.5)brake=Math.max(brake,9);}brake*=fault.brakeFactor*(spec.brakeMultiplier||1);
 for(let i=0;i<vehicle.wheelInfos.length;i++){const attached=wheelParts[i].userData.attached;vehicle.applyEngineForce((spec.monster||(spec.bike?i===1:i>=2))&&attached?engine:0,i);vehicle.setBrake(spec.noBrakes?0:(input.handbrake&&active&&(spec.bike?i===1:i>=2)?70*fault.brakeFactor*(spec.brakeMultiplier||1):brake)*spec.mass/950,i);vehicle.wheelInfos[i].frictionSlip=attached?(spec.bike?5.5:off?(spec.monster?4:1.8):input.handbrake&&i>=2?1.05:spec.monster?5:3.8)*(spec.gripMultiplier||1):.4;}
 if(off&&speed>0){chassis.applyForce(chassis.velocity.scale(-40),new C.Vec3());}else if(speed>0){chassis.applyForce(chassis.velocity.scale(-8-speed*.6),new C.Vec3());}
 if((spec.monster||spec.ramTier)&&active){const push=Math.abs(engine)*4*(spec.ramMultiplier||1);environment.ram(chassis,dt,push,spec.ramMultiplier||1);traffic.ram(chassis,dt,push);}crowd.beforeStep(dt,state==='running');if(spec.bike)bikeDynamics.update(dt,chassis,vehicle,steer,active);semiTrailer.beforeStep(brake);metrics.measure('physics',()=>world.step(dt));effects.step(vehicle.wheelInfos,wheelParts,visualWheelSlip,speed,active);crowd.afterStep(dt,state==='running'||state==='wreck');streetLife.afterStep();tossHoop.update(dt,state==='running'&&!streetLife.inside);traffic.update(dt);environment.update(dt,isSecret()?streetLife.focus:null);barrelEffects.update(dt);maybachDummy.update(dt);syncCar();semiTrailer.sync();if(isSecret()&&state==='running'){objectiveClock+=dt;if(objectiveClock>=.1){const objectiveDt=objectiveClock;objectiveClock=0;const focus=streetLife.focus;destructionLoop.update(objectiveDt,focus.x-view().ox,focus.z,spec.id,time,streetLife.mode==='vehicle');objective.update(focus.x-view().ox,focus.z,destructionLoop.preferred);contracts?.update(objectiveDt);cityShells?.update();secretView.detail.update(objectiveDt,focus.x-view().ox,focus.z);}}
 // Raycast wheels can touch a low curb without the chassis hitting it.
 if(active&&(spec.golden||rush)&&state==='running'&&!pendingHit&&speed>2&&physicsTime-lastImpact>.7){const wheel=vehicle.wheelInfos.find(w=>w.isInContact&&w.raycastResult.body&&w.raycastResult.body!==ground&&w.raycastResult.body.userData?.kind!=='ramp');if(wheel)pendingHit={impact:Math.max(3,speed),kind:'scenery',point:new T.Vector3().copy(wheel.raycastResult.hitPointWorld),velocity:new T.Vector3().copy(chassis.velocity)};}
 if(streetLife.mode==='foot')pendingHit=null;if(pendingHit){const hit=pendingHit;pendingHit=null;handleHit(hit);}
 if(state==='running'){time+=dt;if(!isSecret()&&!duel?.info().ready){destructionClock+=dt;if(destructionClock>=.15||(rush&&time>=RUSH_SECONDS-1e-7)){destructionClock=0;updateDestruction();}}}if(active&&state==='running'){forwardSpeed=chassis.velocity.dot(chassis.quaternion.vmult(forwardAxis,physicsForward));speed=chassis.velocity.length();if(Math.abs(forwardSpeed)>.3)lastDirection=forwardSpeed>0?1:-1;
 if(!isSecret()){const bay=parkingTarget(),bayDistance=Math.hypot(chassis.position.x-view().ox-bay.x,chassis.position.z-bay.z);if(bayDistance>8)reverseTravel=0;else if(forwardSpeed<-.4)reverseTravel+=-forwardSpeed*dt;
 const f=chassis.quaternion.vmult(forwardAxis,physicsForward),up=chassis.quaternion.vmult(upAxis,physicsUp);parkingState=assessParking({x:chassis.position.x-view().ox,z:chassis.position.z,yaw:Math.atan2(-f.x,-f.z),halfWidth:spec.halfWidth||1.27,halfLength:spec.halfLength||2.4,speed,up:up.y,lastDirection:bay.reverse?(reverseTravel>.35?-1:0):lastDirection},bay);
 const gate=lot().gates[gateProgress];if(gate&&!rush){
 if(passesGate(stepX,stepZ,chassis.position.x-view().ox,chassis.position.z,gate,lot().gateWidth,spec.halfWidth||1.27,Math.atan2(-f.x,-f.z),forwardSpeed)){gateProgress++;if(goalFocus==='park'&&!duel?.info().ready){cue(390+gateProgress*115);notify(gateProgress===3?'Route clear · park in '+lot().code:'Gate '+gateProgress+'/3 · follow the next marker');}}}
 if(spec.semi){parkingState.trailerContained=semiTrailer.fits(bay,view().ox,assessParking);parkingState.valid=parkingState.valid&&parkingState.trailerContained;}
 parkingState.routeComplete=gateProgress===3;parkingState.valid=parkingState.valid&&parkingState.routeComplete;
 if(parkingState.valid&&physicsTime-lastImpact>.8)parkingHold+=dt;else parkingHold=0;if(parkingHold>=1.35&&goalFocus==='park')finish();}
 if(chassis.position.y<-8||Math.abs(chassis.position.x-view().ox)>(lot().worldHalf?lot().worldHalf-8:108)||Math.abs(chassis.position.z)>(lot().worldHalf?lot().worldHalf-8:108))recover();}
 for(const o of obstacles){o.mesh.position.copy(o.body.position);o.mesh.quaternion.copy(o.body.quaternion);}for(const d of loose){if(d.heldByHulk)continue;d.age+=dt;if(d.age>.45)d.body.collisionFilterMask=1|8|16|32;d.mesh.position.copy(d.body.position);d.mesh.quaternion.copy(d.body.quaternion);}for(let i=sparks.length-1;i>=0;i--){const p=sparks[i];p.life-=dt;p.v.y-=9.8*dt;p.mesh.position.addScaledVector(p.v,dt);if(p.life<0){scene.remove(p.mesh);p.active=false;sparks.splice(i,1);}}
 if(!isSecret()&&streetLife.mode==='vehicle'&&(state==='running'||state==='wreck'))director.record(physicsTime);if(state==='wreck'){wreckTime+=dt;director.renderEffects(wreckTime);$('replayProgress').style.width=Math.min(100,wreckTime/2.4*100)+'%';if(wreckTime>=2.4)startReplay();}
}
const mapCtx=$('map').getContext('2d');
function mapPose(body,halfWidth,halfLength){
 const q=body.quaternion;
 return {x:body.position.x-view().ox,z:body.position.z,
  yaw:Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.x*q.x+q.y*q.y)),halfWidth,halfLength};
}
function hud(){
 const points=scoring.snapshot(time);runScore=points.pending;const compact=n=>n<10000?n.toLocaleString():(n/1000).toFixed(1)+'K';$('hitScore').textContent=compact(runScore)+' PTS';$('scoreMeta').textContent=(points.settled?'BANKED ×':'UNBANKED ×')+spec.scoreMultiplier+' · BANK '+compact(points.bank);$('comboState').textContent=points.combo>1?points.combo+' HIT · '+points.comboRemaining.toFixed(1)+'s':'';const fault=failures.snapshot();$('vehicleFault').textContent=state==='running'?fault.message:'';$('vehicleFault').hidden=!$('vehicleFault').textContent;
 const paused=state==='paused',solo=!isSecret()&&!duel?.info().ready;
 const showMap=solo&&streetLife.mode==='vehicle'&&(state==='running'||paused);
 $('liveMap').hidden=!showMap||paused;
 $('livePoints').textContent=runScore&&!rush?compact(runScore)+' PTS':'';
 $('liveHealth').style.width=health+'%';
 $('liveHealth').style.backgroundColor=spec.golden||rush?'#ffcb59':health<30?'#ff7055':health<60?'#ffc465':'#71e5bd';
 $('liveHealth').parentElement.setAttribute('aria-label','Vehicle health '+Math.round(health)+'%');
 $('destructionCounts').hidden=!isSecret();$('endDestruction').hidden=!!rush;$('endDestruction').disabled=!isSecret()&&levelDestruction.getInfo().medal<1;$('endDestruction').textContent=isSecret()?'Bank & finish run':'Bank destruction medal';if(isSecret()){
  if(paused&&$('map').width!==168){$('map').width=168;$('map').height=230;}
  hudDestruction();return;
 }
 if(paused&&$('map').width!==360){$('map').width=360;$('map').height=360;}
 $('speed').textContent=Math.round(Math.abs(forwardSpeed)*2.237);$('distance').textContent=(levelIndex+1)+' / '+LOTS.length+' · '+lot().code;$('timer').textContent=Math.floor((time+penalty)/60)+':'+String(Math.floor((time+penalty)%60)).padStart(2,'0');$('progress').style.width=Math.min(100,(gateProgress+parkingHold/1.35)/4*100)+'%';$('healthBar').style.width=health+'%';$('condition').textContent=rush?'ARMORED':spec.golden?'INVINCIBLE':bumps+' bump'+(bumps===1?'':'s');$('gear').textContent=(forwardSpeed<-.3?'R':forwardSpeed>.3?'D':selectedGear===1?'D':'R')+'';paintGear();
 if(rush){
  const left=Math.max(0,Math.ceil(RUSH_SECONDS-time));
  $('timer').textContent=left===60?'1:00':'0:'+String(left).padStart(2,'0');
  $('progress').style.width=(100*left/RUSH_SECONDS)+'%';
  $('distance').textContent='RUSH · '+lot().code;
 }
 const level=lot(),bay=parkingTarget(),gate=level.gates[gateProgress],p=parkingState;
 const destroy=goalFocus==='destroy'&&solo;
 $('parkingHelp').textContent=gate?'Gate '+(gateProgress+1)+' / '+level.gates.length:'Park · '+level.code;
 $('objectiveHint').textContent=gate?(gate.reverse?'Reverse through in R':'Drive through the gate'):parkingCue(p,bay,spec,parkingHold);
 $('objectiveLabel').textContent=gate?(gate.reverse?'REVERSE GATE':'NEXT GATE'):'PARKING BAY';
 updateObjectiveDirection(gate||bay);
 const v=view();
 v.marker.fill.material.opacity=.2+(Math.sin(clock*3)+1)*.05;
 v.marker.fill.material.color.setHex(parkingHold>0?0xd3f59f:0x74e6ab);
 for(const alternate of v.alternates){
  alternate.fill.material.opacity=v.marker.fill.material.opacity;
  alternate.fill.material.color.copy(v.marker.fill.material.color);
 }
 v.gates.forEach((g,i)=>{
  g.group.visible=!destroy&&solo;
  g.line.material.color.setHex(i<gateProgress?0x74e6ab:i===gateProgress?0xffcf72:0x81918a);
  g.line.material.opacity=i===gateProgress?.96:i<gateProgress?.25:.13;
 });
 if(showMap||paused){
  const body=semiTrailer.body;
  radarTarget=navigation.draw({view:v,level,car:mapPose(chassis,spec.halfWidth||1.27,spec.halfLength||2.4),
   trailer:body?mapPose(body,1.36,6.2):null,speed,progress:gateProgress,bay,parking:p,hold:parkingHold,
   destroy,tracker:levelDestruction,paused});
 }
}
function updateObjectiveDirection(target){$('objectiveArrow').textContent='↑';const dx=view().ox+target.x-chassis.position.x,dz=target.z-chassis.position.z,f=chassis.quaternion.vmult(forwardAxis,physicsForward),heading=Math.atan2(-f.x,-f.z),bearing=Math.atan2(-dx,-dz),turn=Math.atan2(Math.sin(bearing-heading),Math.cos(bearing-heading));$('objectiveArrow').style.transform='rotate('+(-turn*180/Math.PI)+'deg)';$('objectiveDistance').textContent=Math.round(Math.hypot(dx,dz))+' m';}
function hudDestruction(){
 const p=objective.getInfo(),loop=destructionLoop.getInfo(),job=loop.job,contract=contracts?.getInfo(),next=contract?.active?contract.target:loop.waiting?loop.escape:p.next;$('speed').textContent=Math.round(Math.abs(forwardSpeed)*2.237);$('distance').textContent=loop.jobs+' JOBS · '+loop.total+' DESTROYED';$('timer').textContent=Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0');$('progress').style.width=(job.done/Math.max(1,job.quota)*100)+'%';$('healthBar').style.width='100%';$('condition').textContent='INVINCIBLE';$('gear').textContent=(forwardSpeed<-.3?'R':selectedGear===1?'D':'R')+' · FREE ROAM';paintGear();
 $('destructionCounts').textContent='Best chain '+loop.record.chain+' · Best run '+loop.record.score.toLocaleString()+' · '+p.byKind.people.done+'/'+p.byKind.people.total+' pedestrians down';
 $('objectiveLabel').textContent='JOB '+job.number+' · '+DISTRICTS[job.district].name+ (loop.chain>1?' · ×'+loop.multiplier.toFixed(1):'');$('parkingHelp').textContent=loop.completed?'Job complete!':next?next.name:'Find a target';$('objectiveHint').textContent=loop.waiting?'Drive to the marker to rebuild safely':loop.completed?'Payday incoming · keep smashing':job.done+'/'+job.quota+' '+job.type+' · '+Math.ceil(loop.bonusRemaining)+'s quick bonus';if(next)updateObjectiveDirection(next);else $('objectiveDistance').textContent='';

 if(contract?.active){$('objectiveLabel').textContent=contract.title+' · $'+contract.reward;$('parkingHelp').textContent=contract.target.name;$('objectiveHint').textContent=contract.step;}
 view().marker.fill.visible=view().beacon.visible=state==='running'&&!!next;if(next){view().marker.fill.position.set(view().ox+next.x,.12,next.z);view().beacon.position.set(view().ox+next.x,5+Math.sin(clock*3)*.35,next.z);}
 if(state!=='paused')return;
 const c=mapCtx,scale=152/500,xy=(x,z)=>[84+x*scale,111+z*scale];c.clearRect(0,0,168,230);c.fillStyle='#526d60';c.fillRect(8,35,152,152);
 for(const d of DISTRICTS){const [x,y]=xy(d.x,d.z);c.fillStyle='#'+d.color.toString(16).padStart(6,'0');c.fillRect(x-35,y-35,70,70);}
 for(const m of view().mini){const [x,y]=xy(m.x,m.z);c.fillStyle=m.color;c.fillRect(x-m.w*scale/2,y-m.d*scale/2,m.w*scale,m.d*scale);}
 for(const t of objective.remaining()){const [x,y]=xy(t.x,t.z);c.fillStyle=t.kind==='person'?'#fff5d2':t.kind==='barrel'?'#ff784c':'#e8be71';c.fillRect(x-1,y-1,2,2);}
 for(const item of view().rideables||[]){const [bx,bz]=xy(item.body.position.x-view().ox,item.body.position.z);c.fillStyle='#74c6ff';c.fillRect(bx-2,bz-2,4,4);c.font='bold 8px system-ui';c.textAlign='center';c.fillText('BIKE',bx,bz-5);}for(const b of view().buildings||[])if(['convenience','gun','casino','garage','club'].includes(b.type)){const [sx,sy]=xy(b.x-view().ox,b.z);c.fillStyle=b.type==='convenience'?'#a6f3b5':'#ffcb8f';c.fillRect(sx-3,sy-3,6,6);c.font='bold 8px system-ui';c.textAlign='center';c.fillText(b.type==='convenience'?'MART':b.type==='casino'?'CASINO':b.type==='garage'?'GARAGE':b.type==='club'?'CLUB':'GUNS',sx,sy-5);}DISTRICTS.forEach((d,i)=>{const [x,y]=xy(d.x,d.z);c.fillStyle='#133c35';c.font='bold 9px system-ui';c.textAlign='center';c.fillText(d.name,x,y);c.font='8px system-ui';c.fillText(p.districts[i].done+'/'+p.districts[i].total,x,y+11);});
 if(next){const [x,y]=xy(next.x,next.z);c.strokeStyle='#fff4a4';c.lineWidth=2;c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.stroke();}const [x,y]=xy(chassis.position.x-view().ox,chassis.position.z),f=chassis.quaternion.vmult(forwardAxis,physicsForward);c.save();c.translate(x,y);c.rotate(-Math.atan2(-f.x,-f.z));c.fillStyle='#ffffff';c.beginPath();c.moveTo(0,-5);c.lineTo(-3,4);c.lineTo(3,4);c.closePath();c.fill();c.restore();c.fillStyle='#fff4d7';c.font='bold 11px system-ui';c.textAlign='center';c.fillText('Golden Grounds',84,19);
}
let orbitYaw=0,orbitPitch=.52,orbitDistance=13,orbitMode='follow',firstPerson=false,vehicleLookYaw=0,pinchLast=0;const cameraPointers=new Map(),canvas=$('view');
// Per-vehicle cockpit seating: separate from chase-camera orbit controls.
const seatSettings=createCockpitSeats(localStorage);
function cockpitSeat(){return seatSettings.get(spec);}
const seatPanel=document.createElement('div');
seatPanel.id='seatAdjustPanel';seatPanel.hidden=true;
seatPanel.style.cssText='position:fixed;right:max(12px,env(safe-area-inset-right));top:min(290px,35vh);z-index:40;padding:10px;background:#142d2fef;color:#fff;border:1px solid #819c90;border-radius:14px;display:grid;grid-template-columns:repeat(2,1fr);gap:7px;width:min(204px,calc(100vw - 24px));max-height:calc(100dvh - 100px);overflow-y:auto;overscroll-behavior:contain;box-shadow:0 5px 20px #0005';
seatPanel.innerHTML='<strong style="grid-column:span 2;font-size:12px">Adjust seat</strong><button data-seat="up">↑ Up</button><button data-seat="forward">Forward →</button><button data-seat="down">↓ Down</button><button data-seat="back">← Back</button><button data-seat="reset" style="grid-column:span 2">Reset seat</button><button data-seat="done" style="grid-column:span 2">Done</button>';
seatPanel.querySelectorAll('button').forEach(b=>{b.style.cssText='background:#dcebdd;color:#17362e;border:0;border-radius:8px;padding:9px 5px;font-size:12px;font-weight:700';b.onclick=()=>{
 if(b.dataset.seat==='done'){seatPanel.hidden=true;seatButton.setAttribute('aria-expanded','false');return;}
 seatSettings.adjust(spec,b.dataset.seat);
 camInit=false;
 };});
document.body.appendChild(seatPanel);
const seatButton=document.createElement('button');seatButton.textContent='Adjust seat';seatButton.setAttribute('aria-label','Adjust driver seat');seatButton.style.cssText='width:auto;min-width:85px;padding:6px;font-size:11px';
seatButton.setAttribute('aria-expanded','false');seatButton.onclick=()=>{seatPanel.hidden=!seatPanel.hidden;seatButton.setAttribute('aria-expanded',String(!seatPanel.hidden));};
document.getElementById('cameraTools').appendChild(seatButton);
function syncSeatControls(){seatButton.hidden=state!=='running'||!firstPerson||streetLife.mode!=='vehicle'||spec.bike||streetLife.shopOpen;if(seatButton.hidden){seatPanel.hidden=true;seatButton.setAttribute('aria-expanded','false');}}
function paintCamera(){syncSeatControls();document.querySelectorAll('[data-camera]').forEach(b=>{const active=b.dataset.camera===orbitMode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});}
function setCamera(m){firstPerson=m==='first';vehicleLookYaw=0;orbitMode=m;document.body.classList.toggle('first-person',firstPerson);paintCamera();syncSeatControls();orbitPitch=m==='top'?(isSecret()?1.22:1.43):m==='dock'?.38:.52;orbitDistance=m==='top'?(isSecret()?52:18):m==='dock'?(spec.semi?18:13):spec.semi?24:spec.monster?18:13;if(firstPerson)orbitPitch=0;camInit=false;}
function togglePerspective(){firstPerson=!firstPerson;vehicleLookYaw=0;orbitPitch=firstPerson?0:streetLife.mode==='foot'?.28:.52;camInit=false;document.body.classList.toggle('first-person',firstPerson);syncSeatControls();}
$('perspectiveButton').onclick=togglePerspective;
for(const b of document.querySelectorAll('[data-camera]'))b.onclick=()=>setCamera(b.dataset.camera);
canvas.addEventListener('pointerdown',e=>{if(!['running','paused','menu'].includes(state))return;canvas.setPointerCapture(e.pointerId);cameraPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(cameraPointers.size===2){const [a,b]=[...cameraPointers.values()];pinchLast=Math.hypot(a.x-b.x,a.y-b.y);}});
canvas.addEventListener('pointermove',e=>{const old=cameraPointers.get(e.pointerId);if(!old)return;const dx=e.clientX-old.x,dy=e.clientY-old.y;cameraPointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(cameraPointers.size===2){const [a,b]=[...cameraPointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y);orbitDistance=clamp(orbitDistance*pinchLast/Math.max(1,d),streetLife.mode==='foot'?2.8:6,streetLife.mode==='foot'?(streetLife.inside?5.5:12):isSecret()?240:29);pinchLast=d;}else{if(!firstPerson){orbitMode='orbit';paintCamera();}if(firstPerson&&streetLife.mode==='vehicle')vehicleLookYaw-=dx*.009;else orbitYaw-=dx*.009;orbitPitch=clamp(orbitPitch+dy*.006,firstPerson?-1.25:.25,firstPerson?1.25:1.48);}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>cameraPointers.delete(e.pointerId));
canvas.addEventListener('wheel',e=>{e.preventDefault();orbitDistance=clamp(orbitDistance+e.deltaY*.014,streetLife.mode==='foot'?2.8:6,streetLife.mode==='foot'?(streetLife.inside?5.5:12):isSecret()?240:29);},{passive:false});
function controllerMenu(){if(duelUI?.open)return duelUI.menu;if(streetLife?.shopOpen)return streetLife.menu;if(!$('fatal').hidden)return {menuRoot:$('fatal'),defaultButton:''};const panels={menu:['intro',garageMenu?.defaultButton||'start'],paused:['pausePanel','resume'],ended:['finish','nextLot'],wreckReview:['wreckPanel','continueWreck'],replay:['replayHUD','skipReplay'],wreck:['replayHUD','skipReplay']},panel=panels[state];return panel?{menuRoot:$(panel[0]),defaultButton:panel[1],menuNavigate:state==='menu'&&garageMenu?.step==='vehicle'?direction=>{if(direction==='left'||direction==='right'){garageMenu.cycle(direction==='left'?-1:1);return true;}return false;}:null}:{};}
for(const b of document.querySelectorAll('[data-controller-help]'))b.onclick=()=>{const bindings=b.parentElement.querySelector('.controller-bindings');bindings.hidden=!bindings.hidden;b.setAttribute('aria-expanded',String(!bindings.hidden));};
controller=createXboxControls({
 onMode:active=>document.body.classList.toggle('controller-active',active),
 onConnection:connected=>{document.querySelectorAll('.controller-status').forEach(el=>el.textContent=connected?'Controller connected':'Pair in Bluetooth, then press a controller button.');if(!connected){clearInput();if(state==='running'||state==='countdown')pause();}},
 onAction:action=>{if(duelUI?.open){if(action==='back'||action==='pause')duelUI.hide();return;}
  if(action==='sound'){$('sound').click();return;}
  if(action==='back'&&streetLife.shopOpen){streetLife.closeShop();return;}if(action==='back'){if(state==='menu'){garageMenu?.show('vehicle');return;}if(state==='paused')pause();else if(state==='ended')openMenu();else if(state==='wreckReview')continueWreck();else if(state==='replay'||state==='wreck')$('skipReplay').click();return;}
  if(action==='menu'){if(streetLife.shopOpen){pause();return;}if(state==='menu')$(garageMenu?.defaultButton||'start').click();else if(state==='paused')pause();else{const button=$(controllerMenu().defaultButton);button?.click();}return;}
  if(action==='hulk'&&state==='running'){streetLife.hulk.toggle();return;}if(action==='rip'&&state==='running'){streetLife.hulk.split();return;}if(action==='drop'&&state==='running'){streetLife.hulk.drop();return;}if(action==='pause'){pause();return;}if(action==='interact'&&state==='running'){streetLife.interact();return;}if(action==='weapon'&&state==='running'){streetLife.cycleWeapon();return;}
  if(!['running','countdown','paused'].includes(state))return;
  if(action==='gear'||action==='drive'||action==='reverse'){selectedGear=action==='gear'?-selectedGear:action==='drive'?1:-1;paintGear();}
  if(action==='camera')setCamera(orbitMode==='follow'?'back':orbitMode==='back'?'top':'follow');
  if(action==='center')togglePerspective();
  if(action==='recover'&&state==='running')recover();
 }
});
function pollController(dt){
 padInput=controller.poll(dt,{...controllerMenu(),driving:state==='running'&&streetLife.mode==='vehicle',walking:state==='running'&&streetLife.mode==='foot'&&!streetLife.shopOpen});
 if(padInput.active&&!streetLife.shopOpen&&['running','countdown','paused'].includes(state)){
  if(padInput.cameraX||padInput.cameraY){if(!firstPerson&&orbitMode!=='orbit'){orbitMode='orbit';paintCamera();}if(firstPerson&&streetLife.mode==='vehicle')vehicleLookYaw-=padInput.cameraX*2.25*dt;else orbitYaw-=padInput.cameraX*2.25*dt;orbitPitch=clamp(orbitPitch+(firstPerson?1:-1)*padInput.cameraY*1.15*dt,firstPerson?-1.25:streetLife.mode==='foot'?.05:.25,firstPerson?1.25:1.48);}
  if(padInput.zoom&&!firstPerson)orbitDistance=clamp(orbitDistance*Math.exp(padInput.zoom*1.25*dt),streetLife.mode==='foot'?2.8:6,streetLife.mode==='foot'?(streetLife.inside?5.5:12):isSecret()?240:29);
 }
 $('controllerGas').style.width=(padInput.gas*100)+'%';$('controllerBrake').style.width=(padInput.brake*100)+'%';
}
const guideGeometry=new T.BufferGeometry(),guidePositions=new Float32Array(2*19*2*3);guideGeometry.setAttribute('position',new T.BufferAttribute(guidePositions,3));const guides=new T.LineSegments(guideGeometry,new T.LineBasicMaterial({color:0xf4d686,transparent:true,opacity:.8,depthTest:false}));guides.frustumCulled=false;guides.renderOrder=3;scene.add(guides);
const drawTrailerGuide=createTrailerReverseGuide(T,scene),guidePoint=new T.Vector3();
function updateGuides(){
 const reversing=streetLife.mode==='vehicle'&&!isSecret()&&state==='running'&&(selectedGear===-1||forwardSpeed<-.2);
 const trailerPose=reversing&&lot().style==='churchStreet'?semiTrailer.reverseGuidePose():null;
 drawTrailerGuide(trailerPose,steer);
 guides.visible=reversing&&!trailerPose;
 if(!guides.visible)return;
 let k=0;
 const q=car.root.quaternion;
 for(const side of [-1,1])for(let i=0;i<19;i++)for(let j=0;j<2;j++){
  const d=(spec.halfLength||2.4)+.1+(i+j)*.22,p=guidePoint.set(side*(spec.halfWidth||1.27)-Math.tan(steer)*d*d/(2*(spec.rear-spec.front||2.93)),0,d).applyQuaternion(q);
  guidePositions[k++]=carPos.x+p.x;guidePositions[k++]=.065;guidePositions[k++]=carPos.z+p.z;
 }
 guideGeometry.attributes.position.needsUpdate=true;
}
const eyeScratch=new T.Vector3(),forwardScratch=new T.Vector3();
function updateCamera(dt){if(state==='replay'||state==='wreckReview')return;carPos.set(0,spec.offset,0).applyQuaternion(car.root.quaternion).add(car.root.position);if(firstPerson&&state!=='wreck'){if(streetLife.mode==='foot')carPos.copy(streetLife.cameraTarget());else{const seat=cockpitSeat();const eye=eyeScratch.set(spec.bike?0:(car.root.userData.steeringX??-.36),spec.bike?1.45:seat.height,spec.bike?-.15:seat.depth);carPos.copy(eye.applyQuaternion(car.root.quaternion).add(car.root.position));const f=forwardScratch.set(0,0,-1).applyQuaternion(car.root.quaternion);orbitYaw=Math.atan2(-f.x,-f.z)+vehicleLookYaw;}camGoal.copy(carPos);look.copy(carPos).add(new T.Vector3(-Math.sin(orbitYaw)*Math.cos(orbitPitch),-Math.sin(orbitPitch),-Math.cos(orbitYaw)*Math.cos(orbitPitch)).multiplyScalar(12));}else if(streetLife.mode==='foot'){carPos.copy(streetLife.cameraTarget());look.copy(carPos);if(!streetLife.inside)look.add(new T.Vector3(-Math.sin(orbitYaw)*6,-Math.sin(orbitPitch)*3,-Math.cos(orbitYaw)*6));const d=streetLife.inside?Math.min(5,orbitDistance):Math.min(12,orbitDistance);camGoal.set(carPos.x+Math.sin(orbitYaw)*Math.cos(orbitPitch)*d,carPos.y+Math.sin(orbitPitch)*d,carPos.z+Math.cos(orbitYaw)*Math.cos(orbitPitch)*d);if(streetLife.inside){camGoal.x=clamp(camGoal.x,-6007.7,-5992.3);camGoal.z=clamp(camGoal.z,-6.7,6.7);camGoal.y=Math.min(3.3,camGoal.y);}else{const hit=new C.RaycastResult();if(world.raycastClosest(new C.Vec3(carPos.x,carPos.y,carPos.z),new C.Vec3(camGoal.x,camGoal.y,camGoal.z),{collisionFilterMask:1|8,skipBackfaces:true},hit)){const v=new T.Vector3().copy(hit.hitPointWorld).sub(carPos),len=v.length();camGoal.copy(carPos).addScaledVector(v,Math.max(.1,(len-.3)/Math.max(.1,len)));}}}else if(state==='wreck'){look.set(0,0,0);for(const p of car.assemblies)look.add(p.position);look.multiplyScalar(1/car.assemblies.length);camGoal.copy(look).add(new T.Vector3(11,8,11));}else{const forward=new T.Vector3(0,0,-1).applyQuaternion(car.root.quaternion);const yaw=Math.atan2(-forward.x,-forward.z);if(orbitMode!=='orbit')orbitYaw=yaw+(orbitMode==='back'?Math.PI:0);
 const dock=orbitMode==='dock';
 const towing=spec.semi&&semiTrailer.body&&orbitMode==='follow';
 const d=orbitDistance*(towing&&camera.aspect<.8?1.45:dock&&camera.aspect<1?1.42:camera.aspect<.8?1.18:1);
 look.copy(carPos);
 if(towing){
  // Keep the fifth wheel near the centre and the trailer above the pedals.
  look.x+=(semiTrailer.body.position.x-carPos.x)*.56;
  look.z+=(semiTrailer.body.position.z-carPos.z)*.56;
 }
 if(dock){
  orbitYaw=yaw+(Math.sin(yaw-2.2)<0?-2.2:2.2);
  const trailer=semiTrailer.body;
  if(trailer){
   look.x+=(trailer.position.x-carPos.x)*.48;
   look.z+=(trailer.position.z-carPos.z)*.48;
  }
 }
 look.y+=spec.monster?.9:.35;camGoal.set(look.x+Math.sin(orbitYaw)*Math.cos(orbitPitch)*d,look.y+Math.sin(orbitPitch)*d,look.z+Math.cos(orbitYaw)*Math.cos(orbitPitch)*d);}
 if(!camInit){camera.position.copy(camGoal);camLook.copy(look);camInit=true;}else{camera.position.lerp(camGoal,firstPerson?1:1-Math.exp(-dt*9));camLook.lerp(look,firstPerson?1:1-Math.exp(-dt*9));}camera.lookAt(camLook);camera.fov=firstPerson?72:orbitMode==='dock'?49:isSecret()?60:54;camera.near=firstPerson?.035:.15;camera.updateProjectionMatrix();sun.position.set(carPos.x-20,45,carPos.z+15);sun.target.position.copy(carPos);updateGuides();}
let borrowed=null;
function releaseBorrowed(){if(!borrowed)return;const b=borrowed,item=b.item;item.occupied=false;item.body.position.copy(chassis.position);if(!item.asset?.config.bike)item.body.position.y=.8;item.body.quaternion.copy(chassis.quaternion);item.body.mass=0;item.body.type=C.Body.STATIC;item.body.updateMassProperties();item.body.velocity.setZero();item.body.angularVelocity.setZero();item.body.aabbNeedsUpdate=true;item.mesh.visible=true;if(item.asset?.config.bike){item.mesh.position.copy(item.body.position);item.mesh.position.y-=item.asset.config.offset;item.mesh.quaternion.copy(item.body.quaternion);item.mesh.getObjectByName('rider').visible=false;}world.addBody(item.body);for(let i=loose.length-1;i>=0;i--){const d=loose[i];if(!car.assemblies.includes(d.mesh))continue;world.removeBody(d.body);scene.remove(d.mesh);loose.splice(i,1);}disposeVehiclePaint(car.root);scene.remove(car.root);world.removeBody(b.parkedBody);car=b.car;spec=car.config;chassis.position.copy(b.position);chassis.quaternion.copy(b.quaternion);chassis.velocity.setZero();chassis.angularVelocity.setZero();chassis.aabbNeedsUpdate=true;car.root.visible=true;borrowed=null;configureVehicle();syncCar();resetVehicleMotion();}
function borrowVehicle(item){if(item.occupied||item.exploded||item.damage>.3)return false;const parkedBody=new C.Body({mass:0,material:carMat,position:chassis.position.clone(),quaternion:chassis.quaternion.clone()});for(let i=0;i<chassis.shapes.length;i++)parkedBody.addShape(chassis.shapes[i],chassis.shapeOffsets[i],chassis.shapeOrientations[i]);parkedBody.userData={kind:'parked player car'};world.addBody(parkedBody);borrowed={item,car,position:chassis.position.clone(),quaternion:chassis.quaternion.clone(),parkedBody};
 if(item.asset?.config.bike){const source=item.asset.root.clone(true);source.visible=true;source.position.set(0,0,0);source.quaternion.identity();const config={...item.asset.config,golden:false,scoreMultiplier:spec.scoreMultiplier},parts=source.children.filter(p=>p.userData.home);for(const p of parts){p.position.copy(p.userData.home);p.quaternion.identity();p.userData={...p.userData,home:p.position.clone(),attached:true};}return activateBorrowed(item,source,config,parts);}
 const {source,parts,config,materials}=prepareBorrowedCar(T,item,garage,spec.scoreMultiplier);
 return activateBorrowed(item,source,config,parts,materials);
}

function activateBorrowed(item,source,config,parts,materials){car={root:source,assemblies:parts,config,materials:materials||item.asset?.materials||garage.find(g=>g.config.id===item.model)?.materials||{}};spec=config;scene.add(source);item.occupied=true;item.mesh.visible=false;world.removeBody(item.body);chassis.position.copy(item.body.position);chassis.position.y=Math.max(spec.bike?.65:1.05,spec.offset+.2);chassis.quaternion.copy(item.body.quaternion);chassis.velocity.setZero();chassis.angularVelocity.setZero();chassis.aabbNeedsUpdate=true;configureVehicle();restore();syncCar();resetVehicleMotion();if(spec.bike)notify('Mango RR · RT throttle · LT brake · R3 rider view',2);return true;
}

const streetLife=createStreetLife({getCarParts:()=>[...loose,...traffic.debris],T,C,scene,world,lots,chassis,crowd,environment,traffic,groundMat,getView:view,getLevel:()=>levelIndex,getCar:()=>car,getState:()=>state,getCamera:()=>({yaw:orbitYaw,pitch:orbitPitch,first:firstPerson,camera}),getAim:()=>{const from=new C.Vec3(camera.position.x,camera.position.y,camera.position.z),direction=camera.getWorldDirection(new T.Vector3()),to=new C.Vec3(from.x+direction.x*100,from.y+direction.y*100,from.z+direction.z*100),hit=new C.RaycastResult();const worldHit=world.raycastClosest(from,to,{collisionFilterMask:1|4|8,checkCollisionResponse:false,skipBackfaces:true},hit),remote=duel?.aimTarget(from,direction,worldHit?hit.distance:100);return remote||(worldHit?new T.Vector3().copy(hit.hitPointWorld):new T.Vector3().copy(to));},canAct:()=>!duelUI?.open&&(!duel||duel.canAct()),movementScale:()=>duel?.movementScale()||1,onShot:(weapon,from,dir)=>duel?.shoot(weapon,from,dir),getContracts:()=>contracts,getFleet:()=>[car,...garage.filter(g=>vehicleKey(g)!==vehicleKey(car))],getRepair:target=>({needed:(!target||target===car)&&(health<99.5||car.assemblies.some(p=>!p.userData.attached)),price:40+Math.ceil((100-health)*1.5)+car.assemblies.filter(p=>!p.userData.attached).length*10}),onTune:target=>{target.thumbnail=null;if(target===car){configureVehicle();resetVehicleMotion();}else paintVehicle(target,streetLife.economy.upgradeInfo(vehicleKey(target)).paint);},onRepair:()=>{restore();configureVehicle();failures.reset(spec.id==='e250');pendingHit=null;notify('Vehicle repaired',1.3);},clearInput,notify,onEnterCar:borrowVehicle,onExitCar:releaseBorrowed,onCamera:kind=>{camInit=false;orbitMode='orbit';orbitPitch=kind==='vehicle'?.52:.28;orbitDistance=kind==='vehicle'?(spec.bike?7:spec.semi?24:spec.monster?18:13):kind==='interior'?4.2:5.5;if(kind==='vehicle'){orbitMode='follow';vehicleLookYaw=0;}if(firstPerson)orbitPitch=0;},onHit:(body,point,power,weapon,direction)=>{crowd.strike(body,point,power,weapon,direction);environment.strike(body,point,power);traffic.strike(body,point,power);burst(point,weapon==='hammer'?4:2);crashSound(power*.25);},onBlast:(point,power)=>{crowd.blast(point,power);environment.blast(point,power);traffic.blast(point,power);barrelEffects.show(point);burst(point,18);crashSound(25);}});
function duelSpawn(role){streetLife.reset();restore();const [sx,sz,yaw]=lot().spawn,side=role==='host'?-5:5;chassis.position.set(view().ox+sx+Math.cos(yaw)*side,Math.max(1.05,spec.offset+.2),sz-Math.sin(yaw)*side);chassis.quaternion.setFromEuler(0,yaw,0);chassis.velocity.setZero();chassis.angularVelocity.setZero();chassis.force.setZero();chassis.torque.setZero();chassis.aabbNeedsUpdate=true;chassis.wakeUp();resetVehicleMotion();clearInput();camInit=false;}
duel=createMultiplayer({T,scene,camera,profile:()=>({level:duelLevel??levelIndex,character:duelCharacter,guns:streetLife.economy.info().owned.filter(w=>['pistol','machine','grenade','hammer'].includes(w))}),sample:()=>({...streetLife.getNetworkState(),vehicleId:spec.id,q:car.root.quaternion.toArray(),wheels:wheelParts.map(p=>p?.userData.attached?[...p.position.toArray(),...p.quaternion.toArray()]:null),wreck:state==='wreck'||state==='replay'||state==='wreckReview',active:state==='running'&&!streetLife.shopOpen&&!duelUI?.open}),
makeVehicle:id=>{const gold=id.endsWith('-gold');if(id==='monster-gold'||id==='monster')return buildMonsterTruck(T);const key=gold?id.slice(0,-5):id;const v=VEHICLES.find(v=>v.id===key)||VEHICLES[0];const base=sizeChallengeVehicle(T,v.id==='roadster'?buildRoadster(T):buildDetailedVehicle(T,v),v);return gold?buildGoldenVehicle(T,base):base;},worldX:()=>view().ox,onStart:(role,level,character)=>{loadLevel(level,{multiplayer:true});start();streetLife.setCharacter(character);duelSpawn(role);},onRespawn:duelSpawn,onNotice:notify,onCombatEffect:e=>{if(e.kind==='vehicle-wreck'){const p=new T.Vector3(e.p[0]+view().ox,e.p[1],e.p[2]);barrelEffects.show(p);burst(p,20);crashSound(32);}else if(e.kind==='blast'){const p=new T.Vector3(e.p[0]+view().ox,e.p[1],e.p[2]);barrelEffects.show(p);burst(p,12);}else if(e.kind==='web'){const from=new T.Vector3(e.from[0]+view().ox,e.from[1],e.from[2]),to=new T.Vector3(e.to[0]+view().ox,e.to[1],e.to[2]),normal=from.clone().sub(to).normalize();streetLife.webs.shoot(from,to,e.hit?normal:null,e.hit?(e.target==='remote'?e.object:streetLife.getWebTarget()):null);}},blocked:(from,dir,range)=>{const a=new C.Vec3(from[0]+view().ox,from[1],from[2]),b=new C.Vec3(a.x+dir[0]*range,a.y+dir[1]*range,a.z+dir[2]*range),hit=new C.RaycastResult();return world.raycastClosest(a,b,{collisionFilterMask:1|8,skipBackfaces:true},hit)?hit.distance:range;}});
duelUI=createMultiplayerUI({duel,levels:MULTIPLAYER_LEVELS,getLevel:()=>duelLevel??levelIndex,onLevel:value=>duelLevel=value,getCharacter:()=>duelCharacter,onCharacter:id=>{duelCharacter=characterById(id).id;streetLife.setCharacter(duelCharacter);try{progressStorage.setItem('parkside-duel-character-v1',duelCharacter);}catch{}},onOpen:()=>{resumeAfterDuelPanel=state==='running'||state==='countdown';if(resumeAfterDuelPanel)pause();clearInput();},onClose:()=>{if(resumeAfterDuelPanel&&state==='paused')pause();resumeAfterDuelPanel=false;clearInput();}});
for(const id of ['intro','pausePanel']){const button=document.createElement('button');button.className='pill duel-launch';button.textContent='Multiplayer';button.onclick=()=>duelUI.show();$(id).querySelector(id==='intro'?'p.intro-copy':'h2').after(button);}
garageMenu=createGarageMenu({T,getItems:showroomItems,getSelected:()=>car,onSelect:selectShowroomVehicle,onConfirm:()=>{
 menuVehicleChosen=true;
 if(spec.semi&&!isSecret()&&!bayFits(spec,lot().target)){
  const dock=LOTS.findIndex(l=>l.style==='churchStreet');
  if(dock>=0)loadLevel(dock);
 }
},isMenu:()=>state==='menu'&&!duelUI?.open});
$('rushStart').onclick=()=>{
 if(state!=='menu'||isSecret()||!unlocked(levelIndex)||modeFor(levelIndex)!==levelMode)return;
 setRush(true);start();
};
function resize(){if(wheelPointer!==null)clearInput();renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();camInit=false;}window.addEventListener('resize',resize);resize();$('intro').querySelector('.panel').prepend(document.querySelector('.top'));configureVehicle();renderGarage();loadLevel(0);$('start').disabled=false;renderLots();
$('view').addEventListener('webglcontextlost',e=>{e.preventDefault();if(state==='running')pause();$('fatal').hidden=false;$('errorText').textContent='The graphics context was interrupted. Reload to resume.';});
function syncGarageModel(item){if(item.root.visible){if(item.root.parent!==scene)scene.add(item.root);}else if(item.root.parent===scene)scene.remove(item.root);}
let hudClock=0;function frame(realDt){metrics.sample('frame',realDt*1000);clock+=realDt;pollController(realDt);updateWheel(realDt);slow=state==='running'&&(keys.ShiftLeft||keys.ShiftRight||touch.slow);$('slowBadge').hidden=!slow;const dt=Math.min(.05,realDt*(slow?.24:1));if(state==='countdown'){countdown-=realDt;if(countdown<=0){state='running';notify('Go!',1);}}
 if(!streetLife.shopOpen&&(state==='running'||state==='countdown'||state==='menu'||state==='wreck'))physics(dt);else if(state==='replay'){cityShells?.originals();trafficLOD?.originals();hospitalLOD?.originals();director.update(realDt);}view().group.userData.powerGrid?.update(realDt,notify);streetLife.updateVisuals(realDt);if(state==='running'||state==='countdown'||state==='menu'||state==='wreck'){crowd.render();streetLife.webs.render();environment.render(dt,isSecret()?streetLife.focus:null);}duel.update(realDt);syncSeatControls();updateCamera(realDt);
 const showRoute=state==='running'&&!isSecret()&&goalFocus==='park'&&!duel.info().ready&&streetLife.mode==='vehicle';
 beacon.update(camera,view().ox,lot(),gateProgress,showRoute?parkingTarget():null,chassis.position,showRoute,innerHeight);
 effects.render(car.root,spec,semiTrailer.body,(state==='running'||state==='paused')&&!streetLife.inside);
 if(isSecret()&&state==='running'&&!streetLife.inside){const focus=streetLife.focus;trafficLOD?.update(focus.x-view().ox,focus.z,camera);}if(!isSecret()&&state==='running'&&!streetLife.inside){const p=streetLife.focus;hospitalLOD?.update(p.x-view().ox,p.z,camera);}if(clock>noticeUntil)$('notice').style.opacity='0';flash*=Math.exp(-realDt*6);$('crashFlash').style.opacity=flash;hudClock+=realDt;if(hudClock>.1){if(state==='running'||state==='countdown')hud();if(duel.info().ready){$('objectiveLabel').textContent='PLAYER DUEL';$('parkingHelp').textContent=duel.info().pose?.safe?'Rival is indoors':duel.info().opponent.hp===0?'Rival knocked out':'Find your rival';$('objectiveHint').textContent='Webs slow · guns damage · leave in Multiplayer';const pose=duel.info().pose;if(pose&&pose.active&&!pose.safe)updateObjectiveDirection({x:pose.p[0],z:pose.p[2]});else $('objectiveDistance').textContent='';}streetLife.ui();paintParkerGoal();$('perspectiveButton').hidden=state!=='running'||streetLife.shopOpen;$('perspectiveButton').textContent=firstPerson?'3rd person · R3':'1st person · R3';$('perspectiveButton').setAttribute('aria-pressed',String(firstPerson));hudClock=0;}if(gain){gain.gain.setTargetAtTime(sound&&state==='running'&&streetLife.mode==='vehicle'&&health>0?.024+(input.gas||0)*.026:0,audioCtx.currentTime,.12);engineOsc.frequency.setTargetAtTime(30+Math.abs(forwardSpeed)*3+(input.gas||0)*12,audioCtx.currentTime,.1);}sky.follow(camera);for(const item of garage)syncGarageModel(item);for(const item of goldenGarage.values())syncGarageModel(item);if(monster)syncGarageModel(monster);if(state==='menu')garageMenu?.tick(realDt);else metrics.measure('renderSubmit',()=>renderer.render(scene,camera));}
createFrameLoop({frame,quality,now:()=>performance.now(),request:requestAnimationFrame}).start();
// Read-only state inspection plus deterministic integration hooks for local development.
window.roadster={getState:()=>({edition:'evolution',title:'Parker Destroy',goal:goalFocus,rush:rush?.status(time)||null,destructionMedal:isSecret()?null:levelDestruction.getInfo(),medals:saves.map(s=>({parking:s?.stars||0,destruction:s?.destruction||0})),tossHoop:tossHoop.getInfo(),levelMode,timings:metrics.snapshot(),simulation:simulationClock.getInfo(),wheelRendering:wheelRenderInfo(car),multiplayer:duel.info(),maybachDummy:maybachDummy.getInfo(),performance:quality.getInfo(),semiTrailer:semiTrailer.getInfo(),power:view().group.userData.powerGrid?.getInfo()||null,cityRendering:cityShells?.getInfo(),trafficRendering:trafficLOD?.getInfo(),contracts:contracts?.getInfo(),upgrades:streetLife.economy.upgradeInfo(vehicleKey(car)),vehiclePower:spec.power,streetLife:streetLife.getInfo(),state,health,distance,time,speed,forwardSpeed,position:{...chassis.position},vehicle:spec.id,partsLost:totalLost,golden:!!spec.golden,monster:!!spec.monster,goldUnlocked:goldUnlocked(),driverSide:car.root.userData.driverSide,penalty,attached:car.assemblies.filter(p=>p.userData.attached).map(p=>p.name),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,level:levelIndex,secretUnlocked:goldUnlocked(),secret:isSecret(),destruction:isSecret()?objective?.getInfo():null,bonusUnlocked:baseComplete(),noBrakes:!!spec.noBrakes,parking:parkingState,parkingHold,bumps,gear:selectedGear,firstPerson,boundary:boundary.getInfo(),orbitMode,orbitYaw,orbitPitch,orbitDistance,controller:controller.getState(),pedals:{gas:input.gas||0,brake:input.brake||0},mode:isSecret()?'destruction':mode,steering:steer,wheelAngle,wheelVisualOmega:visualWheelOmega.slice(0,vehicle.wheelInfos.length),wheelVisualAngle:visualWheelAngle.slice(0,vehicle.wheelInfos.length),wheelSlip:visualWheelSlip.slice(0,vehicle.wheelInfos.length),score:runScore,scoring:scoring.snapshot(time),failure:failures.snapshot(),dimensions:{halfWidth:spec.halfWidth||1.27,halfLength:spec.halfLength||2.4,track:spec.track,front:spec.front,rear:spec.rear,radius:spec.radius},route:{cleared:gateProgress,total:isSecret()?0:3,next:lot().gates[gateProgress]||null},endless:isSecret()?destructionLoop?.getInfo():null,effects:{...effects.getInfo(),sparks:sparks.length,sparkPool:sparkPool.length,sparkLimit:72},memory:renderer.info.memory||null,secretDetail:secretView?.detail.getInfo()||null,environment:environment.getInfo(),terrain:terrain.getInfo(),parkedTraffic:traffic.getInfo(),pedestrians:crowd.getInfo(),replay:director.getInfo()}),start,renderer,scene,camera};
if(location.hostname==='localhost'||location.hostname==='127.0.0.1')window.roadster.test={levelDestruction,setGoalFocus,finishLevelDestruction,tossHoop,semiTrailer,duel,duelUI,maybachDummy,quality,get trafficLOD(){return trafficLOD;},get cityShells(){return cityShells;},boundary,togglePerspective,setFootCamera:(yaw,pitch=.28)=>{orbitYaw=yaw;orbitPitch=pitch;camInit=false;},streetLife,environment,terrain,lots,scoring,failures,chassis,world,vehicle,obstacles,crowd,traffic,get car(){return car;},get objective(){return objective;},get destructionLoop(){return destructionLoop;},get contracts(){return contracts;},get spec(){return spec;},get secretView(){return secretView;},selectVehicle,detach,explode,restore,recover,step:physics,loadLevel,assessParking,setGoldenMode,handleHit,finish,setCamera,setGear:v=>selectedGear=v,director,continueWreck,startReplay,updateWheel,updateVisualWheelSpin,setMode:v=>mode=v,setState:v=>state=v,teleport:(x,z,yaw=0,v=0)=>{chassis.position.set(view().ox+x,Math.max(1,spec.offset+.15),z);chassis.quaternion.setFromEuler(0,yaw,0);const f=chassis.quaternion.vmult(forwardAxis,physicsForward);chassis.velocity.set(f.x*v,0,f.z*v);chassis.angularVelocity.setZero();chassis.aabbNeedsUpdate=true;chassis.wakeUp();resetVehicleMotion();},input:keys};
function arriveFromAfterHours(){
 if(!clubArrival)return;
 if(!loadLevel(LOTS.length))return;
 start();streetLife.refreshDoors();
 const club=view().buildings.find(b=>b.type==='club');
 if(!club?.door){notify('Club entrance unavailable');return}
 const door=club.door,nx=door.nx,nz=door.nz;
 chassis.position.set(door.x+nx*10,Math.max(1.05,spec.offset+.2),door.z+nz*10);
 chassis.velocity.setZero();chassis.angularVelocity.setZero();chassis.aabbNeedsUpdate=true;resetVehicleMotion();
 if(streetLife.exitVehicle()){
  streetLife.body.position.set(door.x+nx*2.1,1.05,door.z+nz*2.1);
  streetLife.body.velocity.setZero();streetLife.body.aabbNeedsUpdate=true;
  orbitYaw=Math.atan2(nx,nz);camInit=false;
 }
 notify('Outside Mango After Hours · enter the club door to return',5);
}
arriveFromAfterHours();
}
