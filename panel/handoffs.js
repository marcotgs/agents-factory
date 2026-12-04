import {coords, vector, beltSpeed, conveyorSpan, ease, swing, approach, armEase, bed, dock, worldPoint, clamp, pointOn} from './svg-art.js';

export const machineHold=10;
const parcelSetDown=.89;
export const parcelFadeEnd=parcelSetDown+machineHold+.40;

export function planWave(edges,points,simulateWork=false){
 const sourceReady=new Map(),destinationReady=new Map();
 const trips=edges.map(edge=>{
  const r=coords(edge,points),src=vector(r[0],r[1]),dst=vector(r.at(-1),r.at(-2));
  const {points:beltPoints,length}=conveyorSpan(r);
  const sourceKey=edge.from+'@'+src.angle,destKey=edge.to+'@'+dst.angle;
  const intakeStart=sourceReady.get(sourceKey)||0;
  const start=simulateWork?intakeStart+parcelSetDown+machineHold-.55:intakeStart;
  const departure=start+1.60;
  sourceReady.set(sourceKey,start+1.95);
  return {edge,r,src,dst,sourceKey,destKey,intakeStart,simulateWork,start,departure,beltPoints,length,arrival:departure+length/beltSpeed};
 });
 for(const trip of [...trips].sort((a,b)=>a.arrival-b.arrival)){
  trip.arrival=Math.max(trip.arrival,destinationReady.get(trip.destKey)||0);
  destinationReady.set(trip.destKey,trip.arrival+1.90);
 }
 return trips;
}

export function handoffFrame(trips,count,elapsed){
 const poses=new Map(),states=Array.from({length:count},()=>({open:0,stroke:0,turn:0,action:'Ready',weight:0}));
 const cargoPos=[];
 function state(id,open,stroke,turn,action,weight){
  const s=states[id];s.open=Math.max(open,s.open);s.stroke=Math.max(stroke,s.stroke);s.turn=Math.max(turn,s.turn);
  if(weight>s.weight){s.action=action;s.weight=weight;}
 }
 for(const [i,trip] of trips.entries()){
  const {edge,r,src,dst,start,departure,arrival,length}=trip;
  const u=elapsed-start,v=elapsed-arrival,begin=r[0],end=r.at(-1);
  let at,alpha=1,lift=0;
  const release=armEase(u,.55,1.23),carry=armEase(v,.19,parcelSetDown);
  const intake=elapsed-trip.intakeStart;
  const receivingWork=trip.simulateWork && intake>=0 && u<0;
  if(receivingWork){
   const opened=ease(intake,0,.19)-ease(intake,1.06,1.49);
   const arrival=armEase(intake,.19,parcelSetDown);
   let hand=swing(dock,bed,arrival);
   if(intake>1.02)hand=approach(bed,1-armEase(intake,1.02,1.28));
   hand.grip=ease(intake,0,.17)-ease(intake,parcelSetDown,1.02);
   if(intake<1.29)poses.set(trip.sourceKey,hand);
   const workTime=Math.max(0,intake-1.49);
   const pressure=ease(intake,1.49,1.72);
   state(edge.from,opened,pressure*(.25+.75*Math.sin(Math.PI*workTime*1.5)**2),
     (1-Math.cos(Math.PI*workTime))*.5,intake<1.49?'Loading':'Processing',1);
  }
  if(u>=0 && u<1.96){
   const opened=ease(u,0,.33)-ease(u,1.49,1.92);
   let hand=u<.54?approach(bed,armEase(u,.17,.42)):swing(bed,dock,release);
   if(u>1.40)hand=approach(dock,1-armEase(u,1.40,1.86));
   hand.grip=ease(u,.42,.55)-ease(u,1.24,1.40);
   poses.set(trip.sourceKey,hand);
   state(edge.from,opened,0,0,u<.34?'Opening':u<1.25?'Unloading':u<1.49?'Releasing':'Closing',2);
  }
  if(v>=-.47 && v<parcelFadeEnd){
   const opened=ease(v,-.47,-.08)-ease(v,1.06,1.49);
   let hand=v<.19?approach(dock,armEase(v,-.42,-.04)):swing(dock,bed,carry);
   if(v>1.02)hand=approach(bed,1-armEase(v,1.02,1.28));
   hand.grip=ease(v,0,.17)-ease(v,.89,1.02);
   if(v<1.29)poses.set(trip.destKey,hand);
   const processing=ease(v,1.49,1.72)-ease(v,parcelSetDown+machineHold,parcelFadeEnd);
   const workTime=Math.max(0,v-1.49);
   const stroke=processing*(.25+.75*Math.sin(Math.PI*workTime*1.5)**2);
   state(edge.to,opened,stroke,(1-Math.cos(Math.PI*workTime))*.5,v<0?'Opening':v<.9?'Loading':v<1.5?'Closing':'Processing',v<1.5?4:1);
  }
  // Only the jaw axis matters. Keep the envelope steady on straight transfers.
  const rotation=((dst.angle-src.angle+450)%180)-90;
  const angle=src.angle+rotation*ease(elapsed,departure,arrival);
  if(receivingWork){
   const progress=armEase(intake,.19,parcelSetDown);
   at=worldPoint(begin,src,swing(dock,bed,progress));lift=Math.sin(Math.PI*progress);
  }else if(elapsed<departure){
   const held=swing(bed,dock,release);at=worldPoint(begin,src,held);
   alpha=trip.simulateWork && u>=0?1:ease(u,.12,.39);lift=Math.sin(Math.PI*release);
  }else if(v<0){
   const fraction=clamp((elapsed-departure)/(arrival-departure));
   at=pointOn(trip.beltPoints,length*fraction);
  }else{
   at=worldPoint(end,dst,swing(dock,bed,carry));alpha=1-ease(v,parcelSetDown+machineHold,parcelFadeEnd);lift=Math.sin(Math.PI*carry);
  }
  cargoPos.push({at,alpha,lift,angle,trip,travel:clamp((elapsed-departure)/(arrival-departure))*length});
 }
 return {poses,states,cargoPos};
}

// Only a new, attributable message receipt can start a live trip. The first
// snapshot establishes a baseline so opening a panel never replays old mail.
export function newMessageRoutes(previous,rows){
 const routes=[];
 for(const child of rows){
   if(!child.subagentKey || !child.receivedMessages)continue;
   const parent=rows.find(r=>!r.subagentKey && r.workspaceId===child.workspaceId &&
     r.terminalId===child.terminalId && r.sessionId===child.sessionId);
   if(!parent || !previous.some(r=>r.id===parent.id))continue;
   const old=previous.find(r=>r.id===child.id);
   for(let i=old?.receivedMessages || 0;i<child.receivedMessages;i++){
     routes.push({from:child.id,to:parent.id});
   }
 }
 return routes;
}
