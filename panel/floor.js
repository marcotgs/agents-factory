import {layouts,examples} from './layouts.js';
import {planWave,handoffFrame,newMessageRoutes,machineHold,parcelFadeEnd} from './handoffs.js';
import {defs,svg,rect,group,use,machineBody,machineFront,areaFloor,belt,armMarkup,pallet,bindParts,toolPose,drawArm,park,bed,dock,swing,approach,armEase,vector,dPath,coords,ease,worldPoint,beltSpeed,conveyorSpan,pointOn} from './svg-art.js';

const $=id=>document.getElementById(id);
const automatic=-1;
const portKey=(i,angle)=>i+'@'+angle;
const artwork=(layout,i,agent)=>layout===automatic
  ? (agent.provider==='Claude Code'?0:agent.provider==='Codex'?1:7)
  : (layout+4*i)%15;

function automaticLayout(count){
  const points=Array.from({length:count},(_,i)=>[
    count===1?310:90+i*440/(count-1),i%2===0?68:210
  ]);
  return {points,waves:[],lines:[[[32,139],[588,139]],...points.map(([x,y])=>[[x,y],[x,139]])]};
}
function geometry(layout,rows,preview){
  if(layout===automatic)return automaticLayout(rows.length);
  const [name,,,points,template]=layouts[layout];
  let waves=template;
  if(preview && name==='Review bench' && rows[1]?.provider==='Codex' && rows[0]?.provider==='Claude Code'){
    waves=[[{...template[0][0],from:0,to:1}]];
  }
  return {points,waves,lines:waves.flat().map(edge=>coords(edge,points))};
}
function agentPorts(points,waves){
  const ports=points.map(()=>new Map());
  function add(index,unit){ports[index].set(unit.angle,unit);}
  for(const edge of waves.flat()){
    const route=coords(edge,points);
    add(edge.from,vector(route[0],route[1]));
    add(edge.to,vector(route.at(-1),route.at(-2)));
  }
  points.forEach(([x,y],i)=>{if(!ports[i].size)add(i,vector([x,y],[x,139]))});
  return ports;
}
function outputBelt(points,waves,index){
  const origin=points[index];
  if(!waves.length)return conveyorSpan([origin,[origin[0],139],[588,139]],0);
  const edge=waves.flat().find(edge=>edge.from===index || edge.to===index);
  const route=coords(edge,points);
  if(edge.to===index)route.reverse();
  return conveyorSpan(route);
}
function stationLabel(x,y,i,ports,row){
  const top=(y<100&&!ports.has(-90)) || (ports.has(90)&&!ports.has(-90));
  const label=rect(-48,-1,96,34,'#212823',3)+rect(-47,3,1.7,25,row.color)+
    '<text data-name="" text-anchor="middle" y="13" fill="#f5f0dc" font-weight="700" font-size="13"></text>'+
    '<text data-model="" text-anchor="middle" y="26" fill="'+row.color+'" font-size="10.5"></text>';
  return '<g data-select="'+i+'" transform="translate('+x+' '+(top?y-65:y+33)+')">'+label+'</g>';
}
function terminal(x,output){
  const face=output?rect(-8,-9,16,18,'#355c70',1)+rect(-5,-5,5,4,'#bad3dc')+rect(1,2,4,5,'#bad3dc'):rect(-8,-5,13,9,'#ab895b',1)+rect(-4,-8,13,9,'#c5aa78',1);
  return group('translate('+x+' 139)',rect(-14,-13,29,30,'#26302c',2)+rect(-15,-15,28,29,'url(#steel)',2)+face);
}
// One machine handles its own parcel. Inter-agent mail uses the parcel layer.
const motionSeconds=3.2;
const depositTime=.32*motionSeconds;
export function liveCycle(elapsed,beltLength=0,doneAt=null){
  // A running job has no scheduled pickup. Give the parked arm time to approach
  // once completion is observed, even if the parcel has been seated for hours.
  const pickupTime=doneAt===null?Infinity:Math.max(depositTime+machineHold,doneAt+.99);
  const unloading=elapsed-pickupTime;
  const release=.25*motionSeconds;
  const end=Math.max(.32*motionSeconds,release+beltLength/beltSpeed);
  let hand;
  if(elapsed<.12*motionSeconds)hand=approach(dock,armEase(elapsed,0,.08*motionSeconds));
  else if(elapsed<depositTime)hand=swing(dock,bed,armEase(elapsed,.12*motionSeconds,depositTime));
  else if(elapsed<depositTime+1)hand=approach(bed,1-armEase(elapsed,depositTime+.128,depositTime+.78));
  else if(unloading<0)hand=approach(bed,armEase(unloading,-.78,-.128));
  else if(unloading<.21*motionSeconds)hand=swing(bed,dock,armEase(unloading,0,.21*motionSeconds));
  else hand=approach(dock,1-armEase(unloading,release,.32*motionSeconds));
  hand.grip=ease(elapsed,.08*motionSeconds,.12*motionSeconds)-ease(elapsed,depositTime,depositTime+.128)
    +ease(unloading,-.128,0)-ease(unloading,.21*motionSeconds,release);
  const open=ease(elapsed,0,.12*motionSeconds)-ease(elapsed,depositTime+.6,depositTime+.88)
    +ease(unloading,-.99,-.68)-ease(unloading,.23*motionSeconds,.32*motionSeconds);
  const pressure=ease(elapsed,depositTime+.78,depositTime+1)-ease(unloading,-1,-.78);
  const workTime=Math.max(0,Math.min(elapsed,pickupTime-1)-depositTime);
  const stroke=pressure*(.25+.75*Math.sin(Math.PI*workTime*1.5)**2);
  const turn=(1-Math.cos(Math.PI*workTime))*.5;
  let blank=hand;
  if(elapsed<.12*motionSeconds || unloading>=.21*motionSeconds)blank=dock;
  else if(elapsed>=depositTime && unloading<0)blank=bed;
  const beltDistance=Math.min(beltLength,Math.max(0,unloading-release)*beltSpeed);
  const opacity=1-ease(unloading,Math.max(release,end-.18),end);
  return {hand,open,stroke,turn,blank,opacity,beltDistance,finished:unloading>=end};
}

// Keep a job through roster refreshes, waiting states and layout changes. A new
// turn can arrive while the previous turn's finished parcel is still on the belt.
export function syncJobs(jobs,roster){
  const present=new Set(roster.map(a=>a.id));
  // A partial roster may temporarily omit a session. Keep recent absent jobs.
  for(const id of jobs.keys()){
    if(jobs.size<=Math.max(100,present.size))break;
    if(!present.has(id))jobs.delete(id);
  }
  for(const agent of roster){
    const queue=jobs.get(agent.id);
    const latest=queue?.at(-1);
    if(agent.state==='working' && (!latest || latest.doneAt!==null)){
      const job={elapsed:0,doneAt:null};
      if(queue)queue.push(job);
      else jobs.set(agent.id,[job]);
    }else if(agent.state==='done' && latest && latest.doneAt===null){
      latest.doneAt=latest.elapsed;
    }
  }
}
const shorten=(value,n)=>value.length>n?value.slice(0,n-1)+'…':value;
function positionCargo(el,at,alpha,lift,angle){
  el.setAttribute('transform','translate('+at.join(' ')+') rotate('+angle+')');el.setAttribute('opacity',String(alpha));
  el.firstElementChild.setAttribute('transform','translate('+(1.5+2*lift)+' '+(2+3*lift)+')');
}

export function createFloor(onPick,playback,onDeparture){
  $('svg-library').innerHTML=defs;
  let entries=[],points=[],ports=[],waves=[],layout=automatic,preview=false,moving=true,selected=null;
  let signature='',stationParts=[],arms=new Map(),transport=[],wave=0,trips=[],duration=0;
  let phase=0,last=0,frame=0;
  let deliveries=[],workpieces=[],outputBelts=[];
  let jobs=new Map(),workspace=null,view=null,views={},previewChoice=-1;
  const jobsInMotion=new Set();
  function checkpoint(running=false){
    if(!workspace)return;
    const at=Date.now();
    views[view]={wave,phase,at:running && moving && (preview || deliveries.length)?at:null,deliveries:[...deliveries],
      baseline:entries.filter(a=>a.id).map(a=>({id:a.id,receivedMessages:a.receivedMessages || 0}))};
    const advancing=running && moving && !preview?[...jobsInMotion]:[];
    playback.save(workspace,{workspace,jobs:structuredClone([...jobs]),views:{...views},
      at,advancing,preview,moving,previewChoice});
  }
  const scene=$('scene');
  function pick(event){
    const hit=event.target.closest('[data-select]');
    if(!hit)return;
    const agent=entries[Number(hit.dataset.select)];
    if(agent?.id)onPick(agent.id);
  }
  scene.onclick=pick;
  scene.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){if(e.target.closest('[data-select]')){e.preventDefault();pick(e);}}};
  function redraw(lines){
    const paths=[...new Set(lines.map(dPath))];
    outputBelts=entries.map((a,i)=>{
      if(preview || a.vacant)return null;
      const route=outputBelt(points,waves,i);
      const origin=points[i];
      route.inlet=waves.length?route:conveyorSpan([origin,[origin[0],139],[32,139]],0);
      route.outPath=dPath(route.points);
      route.inPath=dPath(route.inlet.points);
      return route;
    });
    let out=areaFloor()+paths.map(belt).join('')+'<g id="treads"></g>';
    outputBelts.forEach((route,i)=>{
      if(route)out+='<path data-work-belt="'+i+'" d="'+dPath(route.points)+'" fill="none" stroke="#a8a792" stroke-width="5.5" stroke-dasharray="1 5" opacity="0"/>';
    });
    points.forEach(([x,y],i)=>{
      const a=entries[i];
      if(a.vacant){out+=group('translate('+x+' '+y+')','<rect x="-24" y="-22" width="48" height="44" rx="4" fill="#52605b" fill-opacity=".25" stroke="#879487" stroke-dasharray="3 4"/>');return;}
      out+=group('translate('+x+' '+y+')','<g filter="url(#penumbra)">'+use('contact')+'</g>');
      out+='<g data-machine="'+i+'" data-select="'+i+'" tabindex="'+(a.id?'0':'-1')+'" role="'+(a.id?'button':'img')+'" transform="translate('+x+' '+y+')">'+machineBody(artwork(layout,i,a))+'</g>';
    });
    ports.forEach((map,i)=>{if(!entries[i].vacant)for(const p of map.values()){
      out+=group('translate('+points[i].join(' ')+') rotate('+p.angle+')','<g data-arm="'+portKey(i,p.angle)+'">'+armMarkup()+'</g>');
    }});
    entries.forEach((a,i)=>{
      if(preview || a.vacant)return;
      out+='<g data-workpiece="'+i+'" pointer-events="none" aria-hidden="true">'+pallet()+'</g>';
    });
    out+='<g id="floor-parcels" pointer-events="none"></g>';
    points.forEach(([x,y],i)=>{
      if(entries[i].vacant)return;
      out+='<g data-front="'+i+'" pointer-events="none" transform="translate('+x+' '+y+')">'+machineFront(entries[i].color)+'</g>';
    });
    if(layout===automatic)out+=terminal(32,false)+terminal(588,true);
    points.forEach(([x,y],i)=>{if(!entries[i].vacant)out+=stationLabel(x,y,i,ports[i],entries[i]);});
    const bounds=lines.flat().concat(points);
    const xs=bounds.map(p=>p[0]),ys=bounds.map(p=>p[1]);
    const width=Math.min(620,Math.max(450,Math.max(...xs)-Math.min(...xs)+125,(Math.max(...ys)-Math.min(...ys)+144)*1.92));
    const height=width/1.92;
    const left=Math.max(0,Math.min(620-width,(Math.min(...xs)+Math.max(...xs)-width)/2));
    const top=Math.max(-27,Math.min(305-height,(Math.min(...ys)+Math.max(...ys)-height)/2+4));
    scene.innerHTML=svg(out,[left,top,width,height].join(' '),'aria-label="Agent factory floor"');
    stationParts=entries.map((a,i)=>a.vacant?null:bindParts(scene.querySelector('[data-machine="'+i+'"]'),scene.querySelector('[data-front="'+i+'"]')));
    arms=new Map([...scene.querySelectorAll('[data-arm]')].map(el=>[el.dataset.arm,bindParts(el)]));
    for(const el of scene.querySelectorAll('[data-select]')){
      const a=entries[Number(el.dataset.select)];
      el.setAttribute('aria-label',[a.name,a.model,a.provider,a.status].filter(Boolean).join(' · '));
      if(el.hasAttribute('data-machine'))continue;
      el.querySelector('[data-name]').textContent=shorten(a.name,13);
      el.querySelector('[data-model]').textContent=shorten(a.model || 'Model unavailable',16);
    }
    outputBelts.forEach((route,i)=>{if(route)route.tread=scene.querySelector('[data-work-belt="'+i+'"]');});
    workpieces=entries.map((_,i)=>scene.querySelector('[data-workpiece="'+i+'"]'));
    setupWave();
  }
  function setupWave(){
    let edges=[];
    if(preview)edges=waves[wave];
    else if(deliveries.length){
      const {from,to}=deliveries[0];
      const src=entries.findIndex(row=>row.id===from),dst=entries.findIndex(row=>row.id===to);
      if(src>=0 && dst>=0)edges=[{from:src,to:dst,via:[[points[src][0],139],[points[dst][0],139]]}];
    }
    trips=planWave(edges,points,preview);
    duration=trips.length?Math.max(...trips.map(t=>t.arrival))+parcelFadeEnd:0;
    const lines=trips.map(t=>t.beltPoints);
    $('treads').innerHTML=lines.map(r=>'<path d="'+dPath(r)+'" fill="none" stroke="#a8a792" stroke-width="5.5" stroke-dasharray="1 5"/>').join('');
    $('floor-parcels').innerHTML=lines.map(()=>'<g>'+pallet()+'</g>').join('');
    transport=lines.map((_,i)=>({cargo:$('floor-parcels').children[i],belt:$('treads').children[i]}));
    $('route-status').textContent=preview?trips.map(({edge:e})=>entries[e.from].name+' → '+entries[e.to].name+' · '+e.payload).join(' / '):'';
  }
  function liveFrame(dt){
    jobsInMotion.clear();
    let parcelDelivered=false;
    const result=handoffFrame(trips,entries.length,phase);
    entries.forEach((a,i)=>{
      if(a.vacant)return;
      const blank=workpieces[i],queue=jobs.get(a.id),job=queue?.[0];
      const handlingMail=result.states[i].weight>0 || result.cargoPos.some(parcel=>
        parcel.trip.edge.to===i && phase>=parcel.trip.arrival && parcel.alpha>0);
      const route=outputBelts[i];
      if(!job || handlingMail || (a.parcelDelegated && job.doneAt===null)){
        blank.setAttribute('opacity','0');route.tread.setAttribute('opacity','0');return;
      }
      if(a.state==='working' || job.doneAt!==null){job.elapsed+=dt;jobsInMotion.add(a.id);}
      const intake=route.inlet.length/beltSpeed;
      const elapsed=job.elapsed-intake;
      const cycle=liveCycle(elapsed,route.length,job.doneAt===null?null:job.doneAt-intake);
      const port=ports[i].values().next().value;
      const arriving=elapsed<0;
      const distance=arriving?-elapsed*beltSpeed:cycle.beltDistance;
      const onBelt=arriving || distance>0;
      const at=onBelt?pointOn(arriving?route.inlet.points:route.points,distance):worldPoint(points[i],port,cycle.blank);
      if(onBelt)route.tread.setAttribute('d',arriving?route.inPath:route.outPath);
      route.tread.setAttribute('opacity',onBelt?'1':'0');
      route.tread.setAttribute('stroke-dashoffset',String(-distance));
      blank.setAttribute('transform','translate('+at.join(' ')+') rotate('+port.angle+')');
      blank.setAttribute('opacity',String(cycle.opacity));
      result.states[i]=cycle;
      const key=portKey(i,port.angle);
      if(!result.poses.has(key))result.poses.set(key,cycle.hand);
      if(cycle.finished){
        queue.shift();
        if(!queue.length)jobs.delete(a.id);
        if(!queue.length && a.departing)queueMicrotask(onDeparture);
        if(!queue.length || (queue[0].doneAt===null && a.state!=='working'))jobsInMotion.delete(a.id);
        parcelDelivered=true;
        route.tread.setAttribute('opacity','0');
      }
    });
    if(parcelDelivered)checkpoint(!document.hidden);
    return result;
  }
  function draw(dt=0){
    const {poses,states,cargoPos}=preview?handoffFrame(trips,entries.length,phase):liveFrame(dt);
    stationParts.forEach((parts,i)=>{if(parts){const s=states[i];toolPose(parts,s.open,s.stroke,s.turn);}});
    for(const [key,parts] of arms)drawArm(parts,poses.get(key)||park);
    cargoPos.forEach((p,i)=>{
      positionCargo(transport[i].cargo,p.at,p.alpha,p.lift,p.angle);
      transport[i].belt.setAttribute('stroke-dashoffset',String(-p.travel));
    });
    if(preview)$('playhead').value=String(Math.round(1000*phase/duration));
  }
  function nextWave(){wave=(wave+1)%waves.length;phase=0;setupWave();draw();checkpoint(!document.hidden);}
  function schedule(){
    if(!frame && moving && !document.hidden && (preview||deliveries.length||entries.some(a=>a.state==='working' || jobs.get(a.id)?.[0]?.doneAt!=null)))frame=requestAnimationFrame(tick);
  }
  function tick(now){
    frame=0;const dt=last?Math.min(now-last,120)/1000:0;last=now;
    if(preview){phase+=dt;if(phase>=duration)nextWave();else draw();}
    else{
      const arrived=deliveries.length && (phase+=dt)>=duration;
      if(arrived){deliveries.shift();phase=0;setupWave();}
      draw(dt);
      if(arrived)checkpoint(!document.hidden);
    }
    schedule();
  }
  function resetClock(){cancelAnimationFrame(frame);frame=0;last=0;schedule();}
  document.addEventListener('visibilitychange',()=>{checkpoint(!document.hidden);resetClock();});
  window.addEventListener('pagehide',()=>checkpoint());
  return {
    hasParcel(id){return jobs.has(id) && entries.some(a=>a.id===id);},
    update(rows,chosen,simulation,agentId,animate,roster=rows,slot=0,choice=-1){
      const k=simulation&&chosen===automatic?0:chosen;
      const nextWorkspace=rows[0]?.workspaceId??null;
      const nextView=slot+'/'+(simulation?'preview-'+k:'live');
      const changed=workspace!==nextWorkspace || view!==nextView;
      let previous=entries;
      let resumeSeconds=0;
      if(changed){
        checkpoint();
        if(workspace!==nextWorkspace){
          workspace=nextWorkspace;
          const saved=playback.get(workspace);
          jobs=new Map(structuredClone(saved?.jobs || []));
          views={...saved?.views};
          // A frame may be destroyed before pagehide. Its last checkpoint
          // anchors the active job clocks, including a parcel already unloading.
          for(const id of saved?.advancing || []){
            const job=jobs.get(id)?.[0];
            if(job)job.elapsed+=Math.max(0,Date.now()-saved.at)/1000;
          }
        }
        view=nextView;
        const saved=views[view];
        wave=saved?.wave??0;phase=saved?.phase??0;
        if(saved?.at)resumeSeconds=Math.max(0,Date.now()-saved.at)/1000;
        deliveries=[...(saved?.deliveries || [])];
        previous=saved?.baseline || [];
      }
      syncJobs(jobs,roster.filter(a=>a.workspaceId===workspace));
      const shape=geometry(k,rows,simulation);
      const next=shape.points.map((_,i)=>rows[i]|| (simulation
        ? {...examples[i],name:'Demo '+examples[i].name,status:'Example',state:'example'}
        : {name:'',status:'Empty',state:'empty',color:'#7e887d',vacant:true}));
      const key=JSON.stringify([k,simulation,next.map(a=>[a.id,a.name,a.model,a.provider,a.status,a.color,a.vacant])]);
      const first=deliveries[0];
      deliveries=deliveries.filter(d=>next.some(r=>r.id===d.from) && next.some(r=>r.id===d.to));
      if(!simulation)deliveries.push(...newMessageRoutes(previous,next));
      const deliveryChanged=first!==deliveries[0];
      if(deliveryChanged)phase=0;
      entries=next;selected=agentId;moving=animate;preview=simulation;previewChoice=choice;
      if(signature!==key || changed){
        signature=key;layout=k;points=shape.points;waves=shape.waves;ports=agentPorts(points,waves);redraw(shape.lines);
      }else if(deliveryChanged)setupWave();
      if(resumeSeconds && duration && !deliveryChanged){
        phase+=resumeSeconds;
        if(preview && phase>=duration){
          const lengths=waves.map(edges=>Math.max(...planWave(edges,points,true).map(t=>t.arrival))+parcelFadeEnd);
          phase%=lengths.reduce((sum,n)=>sum+n,0);
          while(phase>=lengths[wave]){phase-=lengths[wave];wave=(wave+1)%waves.length;}
          setupWave();
        }else while(deliveries.length && duration && phase>=duration){
          phase-=duration;deliveries.shift();setupWave();
        }
      }
      scene.querySelectorAll('[data-machine]').forEach(el=>el.classList.toggle('picked',!!selected && entries[Number(el.dataset.machine)].id===selected));
      draw();resetClock();checkpoint(!document.hidden);
    },
    step(){if(preview)nextWave();},
    seek(value){if(preview){phase=duration*value;draw();checkpoint();}}
  };
}
