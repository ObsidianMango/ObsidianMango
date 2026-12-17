// The race clock shares the physics timeline so pausing freezes the combo too.
export const RUSH_SECONDS=60;
const WINDOW=4;
export function createWreckRush(){
 let last=-Infinity,chain=0,best=0,pending=0;
 function award(points,now){
  chain=now-last<=WINDOW?chain+1:1;
  last=now;best=Math.max(chain,best);
  const value=Math.round(points*Math.min(3,1+(chain-1)*.5));
  pending+=value;
  return value;
 }
 function status(now){
  const left=Math.max(0,RUSH_SECONDS-now),remaining=Math.max(0,last+WINDOW-now);
  const hits=remaining>0?chain:0;
  return {left,remaining,chain:hits,best,multiplier:Math.min(3,1+Math.max(0,hits-1)*.5)};
 }
 function takeAward(){const value=pending;pending=0;return value;}
 return {award,status,takeAward};
}
