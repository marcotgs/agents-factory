const rect=(x,y,w,h,fill,rx=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"/>';
const circ=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
const path=(d,c,stroke='none',sw=1)=>'<path d="'+d+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round"/>';
const group=(transform,markup)=>'<g transform="'+transform+'">'+markup+'</g>';
function repeat(n,fn){return Array.from({length:n},(_,i)=>fn(i)).join('')}
const steel='url(#steel)', brass='url(#bronze)', graphite='url(#graphite)', chrome='url(#chrome)';
const use=id=>'<use href="#'+id+'"/>';
const part=(type,markup,attrs='')=>'<g data-part="'+type+'" '+attrs+'>'+markup+'</g>';
function bolt(x,y,r=1.2){
 return group('translate('+x+' '+y+')',circ(.45,.7,r+.4,'#202723')+circ(0,0,r,chrome)+path('M-.6 .4 L.6 -.4','none','#43483f',.5));
}
function rim(r){
 return circ(.6,1.1,r+1.1,'#202827')+circ(0,0,r,steel)+circ(0,0,r-2,graphite)+repeat(8,i=>group('rotate('+(i*45+22.5)+')',circ(0,1.1-r,.55,'#35413b')));
}
function wheel(r,n){
 return repeat(n,i=>group('rotate('+i*360/n+')',rect(-1.6,-r,3.2,4,chrome,.4)))+circ(0,0,r-1.7,steel)+
  repeat(5,i=>group('rotate('+i*72+')',circ(0,r*.54,r*.14,'#37443f')))+circ(0,0,r*.33,brass)+bolt(0,0);
}
function ram(){return rect(-4,-16,8,15,chrome,1)+rect(-10,-4,20,6,brass,.8)+rect(-9,1,18,1.3,'#d9d6b9')}
function spindle(r){
 return rim(r)+part('rotate',repeat(3,i=>group('rotate('+i*120+')',part('jaw',path('M4 -1.7 L7 -4 H12 L13 -2 V2 L9 3.6 H5Z',steel,'#333d39',.65)+path('M7 -2 H11 M8 -.5 H11','none','#c2c8b9',.55)))))+circ(0,0,r*.24,brass)+bolt(0,0);
}
function motor(x,y,r,direction){
 return group('translate('+x+' '+y+')',rim(r)+part(direction,wheel(r-2,9)));
}
function pipe(d){
 return path(d,'none','#313833',4.6)+path(d,'none','#8c775a',3)+path(d,'none','#d4bc8b',.9);
}
function aperture(){
 return '<g clip-path="url(#optic)">'+circ(0,0,13,'url(#lens)')+
 repeat(6,i=>path('M-13 '+(-9+i*3.5)+' H13','none','#87959a',.35))+
 path('M-7 -4 L2 -6 L6 -1 L3 5 L-6 4Z','#999d99')+path('M-4 -3 L2 -4 L4 0 L2 2 H-3Z','#47515d')+
 part('scan',rect(-14,-3,28,3,'url(#beam)')+rect(-14,0,28,.85,'#c8efff'))+
 path('M-10 -3 Q-9 -8 -4 -10','none','#bdc9c7',.9)+'</g>';
}
const tools=[
 rim(16)+circ(0,0,14,brass)+aperture()+repeat(4,i=>group('rotate('+(45+i*90)+')',rect(10,-1.5,5,3,steel,.4))),
 spindle(16)+part('slide',path('M-18 -12 L-15 -16 L-6 -9 L-8 -6Z',steel)+path('M-9 -9 L-6 -9 L-4 -5Z','#e1c48c')),
 rect(-16,-15,6,30,steel,1)+part('swing',pipe('M-10 8 L1 -9 L12 0')+bolt(1,-9,2)+path('M10 1 L14 5 L18 1','none',chrome,2)),
 path('M-17 -5 H-4 L8 -15 L15 -10 L4 0 L15 10 L8 15 L-4 5 H-17Z',steel)+part('switch',path('M-12 -1 H0 L11 -10','none',brass,4))+bolt(-9,0,1.6),
 path('M-17 -13 H17 L7 3 V12 H-7 V3Z',brass,'#383b31',1)+path('M-12 -9 H12 L4 2 H-4Z',graphite)+part('piston',rect(-7,1,14,8,steel,1)+rect(-6,2,12,1,'#c6cbb7')),
 rim(16)+part('index',circ(0,0,13,brass)+repeat(5,i=>group('rotate('+72*i+')',circ(0,-8,3.2,graphite)+circ(0,-8,1.4,'#77796a'))))+bolt(0,0,2),
 rect(-13,-15,3.5,30,chrome,1)+rect(9,-15,3.5,30,chrome,1)+rect(-15,-16,30,5,brass,1)+part('piston',ram())+rect(-13,12,26,3,steel,1),
 motor(-6,-3,10,'rotate')+motor(8,6,8,'reverse')+pipe('M-12 13 H-17 V-5'),
 group('translate(-8 0) scale(.65)',spindle(15))+group('translate(9 0) scale(.65)',spindle(15))+pipe('M-16 10 V14 H16'),
 path('M-16 10 H-3 L13 -11 M-3 10 H14','none',steel,5)+part('switch',path('M-5 8 L14 -10','none',brass,4))+bolt(-5,8,2.6),
 rim(16)+repeat(4,i=>group('rotate('+i*90+')',rect(-3.4,-17,6.8,7,brass,1)))+part('index',circ(0,0,10,steel)+path('M-5 6 L8 -7','none',brass,3.5))+bolt(0,0,2),
 rim(16)+part('index',repeat(6,i=>group('rotate('+i*60+')',circ(0,-9,3.4,steel)+circ(0,-9,1.8,i%2?'#b49d71':'#90aaa3'))))+circ(0,0,4,brass),
 pipe('M-16 0 H14 M-4 0 V-12 H13 M-4 0 V12 H13')+repeat(3,i=>rect(9,-15+i*12,7,6,steel,1))+part('rotate',wheel(6,7)),
 rect(-17,-14,34,28,graphite,2)+repeat(5,i=>rect(-14+i*5.8,-11,3.8,19,i%2?brass:steel,.8))+part('slide',rect(-17,8,30,3.5,chrome,.7)+rect(-17,-2,3.2,14,brass,.7)),
 part('left',rect(-15,-14,12,25,steel,2)+path('M-14 -7 L-5 1 M-14 0 L-5 8','none',brass,2))+
 part('right',rect(3,-14,12,25,steel,2)+path('M4 -7 L13 1 M4 0 L13 8','none',brass,2))+rect(-9,10,18,4,chrome,1)
];
function grad(id,stops,attrs='x1="0%" y1="0%" x2="75%" y2="100%"'){
 return '<linearGradient id="'+id+'" '+attrs+'>'+stops.map(([at,c])=>'<stop offset="'+at+'%" stop-color="'+c+'"/>').join('')+'</linearGradient>';
}
const colors=grad('steel',[[0,'#c4c8bb'],[14,'#919d97'],[25,'#adb5a5'],[52,'#586564'],[78,'#414c4c'],[100,'#777f73']])+
 grad('chrome',[[0,'#4b5857'],[24,'#a0aaa5'],[39,'#e8eada'],[56,'#8a958d'],[82,'#465351'],[100,'#8c978c']])+
 grad('bronze',[[0,'#68523b'],[22,'#b28e58'],[40,'#e4c689'],[62,'#ab8756'],[100,'#69593e']])+
 grad('graphite',[[0,'#182222'],[36,'#3e4a47'],[70,'#293331'],[100,'#5b655a']])+
 grad('guard',[[0,'#909b93'],[13,'#596865'],[60,'#43524f'],[91,'#34433f'],[100,'#889488']])+
 '<radialGradient id="lens" cx="32%" cy="25%" r="82%"><stop stop-color="#a5afbb"/><stop offset=".38" stop-color="#627080"/><stop offset=".85" stop-color="#384458"/><stop offset="1" stop-color="#232f3b"/></radialGradient>'+
 '<linearGradient id="beam" x2="0" y2="1"><stop stop-color="#b2eaff" stop-opacity="0"/><stop offset="1" stop-color="#a1dff8" stop-opacity=".75"/></linearGradient>'+
 '<radialGradient id="falloff" cx="42%" cy="38%" r="75%"><stop offset="0" stop-color="#e7d7b1" stop-opacity=".06"/><stop offset="1" stop-color="#14211c" stop-opacity=".29"/></radialGradient>';
const outline='M-27 -20 L-20 -27 H17 L25 -19 V17 L18 24 H-20 L-27 18Z';
const pan='M-19 -15 L-14 -20 H11 L17 -14 V12 L11 18 H-15 L-20 12Z';
const cabin=path('M-28 -22 L-22 -29 H20 L28 -21 V19 L20 27 H-22 L-29 20Z','#222b29')+path(outline,steel,'#444d45',.75)+
 path('M-26 -19 L-19 -25 H16 L21 -21 H-18 L-25 -15Z','#b3bcae')+
 path('M-26 13 L-19 20 H18 L24 14 V19 L18 24 H-20 L-26 18Z','#343e39')+
 path(pan,graphite,'#303b36',1.2)+rect(18,-17,7.5,31,'#26312f',1)+repeat(8,i=>rect(18.4,-16+i*3.7,6.6,2.3,steel,.45))+
 pipe('M-27 -14 V12 Q-27 16 -22 16')+repeat(3,i=>rect(-29,-13+i*11,5,2,steel,.6))+
 [[-20,-22],[16,-22],[-21,16],[19,17]].map(([x,y])=>bolt(x,y,1.25)).join('')+
 rect(-16,20,17,1.4,'#36403a')+repeat(5,i=>rect(-15+i*3,20,1.2,.65,'#9c9e89'));
function casting(type){
 const reservoir=rect(-32,-12,5.5,22,brass,2)+rect(-33,-9,7,2.3,steel,.4)+rect(-33,5,7,2.3,steel,.4);
 const motorPod=rect(-34,-10,8,22,graphite,2)+repeat(7,i=>rect(-34,-9+i*2.8,8,1.1,steel,.4));
 const rails=rect(-34,-13,10,2.2,chrome)+rect(-34,6,10,2.2,chrome)+rect(-36,-14,4,24,steel,1);
 return cabin+[reservoir,motorPod,rails][type%3];
}
function guardLeaf(top){
 const border=top?'M-18 -14 H17 V-10 H-18Z M-18 -10 H-15 V0 H-18Z M14 -10 H17 V0 H14Z M-18 -2 H17 V0 H-18Z':'M-18 0 H17 V2 H-18Z M-18 2 H-15 V10 H-18Z M14 2 H17 V10 H14Z M-18 10 H17 V14 H-18Z';
 const y=top?-13:1;
 const shadow=path(top?'M-17 1.6 H17':'M-17 14.8 H17','none','rgba(19,25,21,.48)',2.1);
 return shadow+rect(-17,y,33,12,'rgba(149,178,177,.22)',1)+path(border,'url(#guard)','#34413b',.45)+
 path('M-17 '+(top?-1:1)+' H16','none','#c3cbb5',.85)+path('M-10 '+(y+9)+' l5 -7 M-6 '+(y+9)+' l4 -6','none','rgba(220,232,224,.35)',.7)+
 repeat(3,i=>rect(5+i*3.2,top?-13:11,1.7,2,'#cfaa66'))+bolt(-15.8,top?-11:12,.78);
}
function machineBody(type){
 return use('case-'+type)+tools[type];
}
function machineFront(color,staticView=false){
 const close=staticView?' transform="translate(0 -7)"':'';
 return '<g clip-path="url(#guard-window)">'+part('upper',use('upper-guard'),close)+part('lower',use('lower-guard'),staticView?'transform="translate(0 7)"':'')+'</g>'+
 rect(6.5,19.3,9,3.3,'#222c25',.7)+rect(7.3,20,7,1.45,color,.35)+
 part('lamp',circ(21,-21,3.8,color),'opacity=".12"')+circ(21,-21,1.4,color);
}
let seed=37;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n}
const groundTile=repeat(4,n=>{
 const x=n%2*56,y=Math.floor(n/2)*36,base=['#51564e','#565a51','#5a5e54','#53584f'][n];
 return group('translate('+x+' '+y+')',rect(0,0,56,36,base)+path('M0 0 H56 V36','none','#394239',1.5)+path('M1 35 V1 H55','none','#777b6d',.65)+
 repeat(142,()=>rect(rand(55),rand(35),.4+rand(3),.3+rand(2)*.2,['#666b5e','#484e45','#62695c'][rand(3)]))+
 path('M56 21 l-4 -2 -2 1 -4 -3','none','#454d43',.6));
});
const defs=colors+'<clipPath id="optic"><circle r="13"/></clipPath><clipPath id="guard-window"><rect x="-19" y="-20" width="38" height="39" rx="3"/></clipPath>'+
 '<pattern id="slab" width="112" height="72" patternUnits="userSpaceOnUse">'+groundTile+'</pattern>'+
 '<filter id="penumbra" x="-50%" y="-50%" width="210%" height="215%"><feGaussianBlur stdDeviation="2.3"/></filter>'+
 '<g id="upper-guard">'+guardLeaf(true)+'</g><g id="lower-guard">'+guardLeaf(false)+'</g>'+
 '<g id="pallet">'+path('M-6.2 -4.3 L-4 -6 H5 L7 -4 V4 L4.5 6 H-6Z',steel,'#313832',.7)+rect(-4.7,-4.2,9.6,7.6,'#dcb479',.6)+path('M-4.4 -3.5 L.2 .3 L4.6 -3.5','none','#6c5038',.9)+rect(2,.7,2.4,1.5,'#fbe1a4')+'</g>'+
 '<g id="contact">'+group('translate(5 6)',path(outline,'rgba(18,23,20,.65)'))+'</g>'+
 tools.map((_,i)=>'<g id="case-'+i+'">'+casting(i)+'</g><g id="machine-'+i+'">'+machineBody(i)+machineFront('#d7b674',true)+'</g>').join('');
const svg=(markup,view,extra='')=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'" '+extra+'>'+markup+'</svg>';
function coords(edge,points){return [points[edge.from],...edge.via,points[edge.to]]}
function dPath(points){return 'M'+points.map(p=>p.join(' ')).join(' L')}
const lerp=(a,b,p)=>a+(b-a)*p;
function clamp(n){return Math.max(0,Math.min(1,n))}
function ease(t,start,end){const p=clamp((t-start)/(end-start));return p*p*(3-2*p)}
function vector(a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
 return {x:dx/len,y:dy/len,length:len,angle:Math.atan2(dy,dx)*180/Math.PI};
}
function move(a,v,d){return [a[0]+v.x*d,a[1]+v.y*d]}
function pointOn(route,distance){
 for(let i=0;i<route.length-1;i++){
  const seg=vector(route[i],route[i+1]);
  if(distance<=seg.length)return move(route[i],seg,Math.max(0,distance));
  distance-=seg.length;
 }
 return route.at(-1);
}
// The belt begins at the jaw release point, outside the machine casing.
const beltSpeed=72;
function conveyorSpan(route,endInset=DOCK){
 const first=route[0],last=route.at(-1);
 const start=move(first,vector(first,route[1]),DOCK);
 const end=move(last,vector(last,route.at(-2)),endInset);
 const points=[start,...route.slice(1,-1),end];
 const length=points.slice(1).reduce((sum,p,i)=>sum+vector(points[i],p).length,0);
 return {points,length};
}
function areaFloor(){
 const drain=rect(-2,-2,31,11,'#8a8d79',1)+rect(-1,-1,29,9,'#333d38',.7)+repeat(9,i=>rect(1+i*2.8,0,1.2,7,steel));
 return rect(0,-30,620,336,'url(#slab)')+rect(0,-30,620,336,'url(#falloff)')+
 [-25,296].map(y=>group('translate(0 '+y+')',rect(0,0,620,6,graphite)+rect(0,0,620,.85,'#a2a38c')+repeat(33,i=>bolt(4+i*19,2.8,.8)))).join('')+
 group('translate(23 20)',drain)+group('translate(557 233)',drain)+
 [24,582].map(x=>group('translate('+x+' 257)',rect(-4,0,11,5,graphite,1)+rect(-2,.8,7,1.6,'#e5c690'))).join('');
}
function belt(d){
 return group('translate(2 4)',path(d,'none','rgba(17,23,19,.42)',16))+
 path(d,'none','#262f2b',15)+path(d,'none','#8e8d78',13)+path(d,'none','#454b40',11)+
 '<path d="'+d+'" fill="none" stroke="#ae925c" stroke-width="12" stroke-dasharray="7 18"/>'+
 path(d,'none','#2e3836',8.8)+path(d,'none','#444d47',6.8)+
 '<path d="'+d+'" fill="none" stroke="#6f786c" stroke-width="6.5" stroke-dasharray="1 5"/>';
}
// All dimensions are in the port's local frame. The open side of the jaws faces +y.
const shoulder={x:23,y:-28};
const linkLength=18;
const wristOffset=9;
function armMarkup(){
 const link=rect(0,-2.2,linkLength,4.4,graphite,1.8)+rect(0,-1.6,linkLength,3.2,brass,1.4)+rect(3,-1.25,11,.55,'#e2c790',.2);
 const finger=rect(-.9,0,1.8,10,chrome,.65)+rect(-1.15,7,2.3,4,graphite,.6);
 const wrist=rect(-10.6,-1.8,21.2,3.6,steel,1.4)+bolt(0,0,1.5)+part('fingerA',finger)+part('fingerB',finger);
 return part('armShade',path('M0 0','none','rgba(20,24,20,.38)',4.8),'transform="translate(2 3)"')+
 part('upperLink',link)+part('lowerLink',link)+part('elbow',circ(0,0,3.1,graphite)+bolt(0,0,2))+
 group('translate('+shoulder.x+' '+shoulder.y+')',circ(.6,1,4.6,'#27322e')+circ(0,0,3.9,steel)+bolt(0,0,2))+part('wrist',wrist);
}
const DOCK=43;
function bindParts(...roots){
 const result={};
 for(const root of roots){
  for(const node of root.querySelectorAll('[data-part]'))(result[node.dataset.part]??=[]).push(node);
 }
 return result;
}
function attr(nodes,name,value){
 for(const el of nodes||[])if(el.getAttribute(name)!==value)el.setAttribute(name,value);
}
function tr(parts,key,value){attr(parts[key],'transform',value)}
function toolPose(parts,open,stroke,turn){
 tr(parts,'upper','translate(0 '+(-15.5*open)+')');tr(parts,'lower','translate(0 '+(15.5*open)+')');
 tr(parts,'rotate','rotate('+(turn*720)+')');tr(parts,'reverse','rotate('+(-turn*900)+')');
 tr(parts,'index','rotate('+(turn*360)+')');tr(parts,'piston','translate(0 '+(stroke*8.2)+')');
 tr(parts,'left','translate('+(-stroke*3.6)+' 0)');tr(parts,'right','translate('+(stroke*3.6)+' 0)');
 tr(parts,'slide','translate('+(stroke*3.7)+' '+(stroke*2.1)+')');tr(parts,'jaw','translate('+(-stroke*1.65)+' 0)');
 tr(parts,'swing','rotate('+(-28*stroke)+' -10 8)');tr(parts,'switch','rotate('+(32*stroke)+' -7 2)');
 tr(parts,'scan','translate(0 '+(-10+turn*20)+')');attr(parts.scan,'opacity',String(stroke));attr(parts.lamp,'opacity',String(.12+.36*Math.max(stroke,open)));
}
const park={x:26,y:-14,grip:0};
const bed={x:3,y:0},dock={x:DOCK,y:0};
function drawArm(parts,pose){
 // Solve the shoulder and elbow on the same side of the reach throughout the stroke.
 const wx=pose.x,wy=pose.y-wristOffset;
 const axis=vector([shoulder.x,shoulder.y],[wx,wy]);
 const bend=Math.sqrt(Math.max(0,linkLength**2-(axis.length/2)**2));
 const ex=(shoulder.x+wx)/2+axis.y*bend,ey=(shoulder.y+wy)/2-axis.x*bend;
 function link(key,x,y,endX,endY){
  const angle=Math.atan2(endY-y,endX-x)*180/Math.PI;
  tr(parts,key,'translate('+x+' '+y+') rotate('+angle+')');
 }
 link('upperLink',shoulder.x,shoulder.y,ex,ey);link('lowerLink',ex,ey,wx,wy);
 tr(parts,'elbow','translate('+ex+' '+ey+')');tr(parts,'wrist','translate('+wx+' '+wy+')');
 const jawSpacing=10-2.6*pose.grip;
 tr(parts,'fingerA','translate('+(-jawSpacing)+' 0)');tr(parts,'fingerB','translate('+jawSpacing+' 0)');
 parts.armShade[0].firstElementChild.setAttribute('d','M'+shoulder.x+' '+shoulder.y+' L'+ex+' '+ey+' L'+wx+' '+wy);
}
// Minimum-jerk timing brings the gripper to rest before each contact.
function armEase(time,start,end){
 const t=clamp((time-start)/(end-start));
 return t*t*t*(10+t*(-15+6*t));
}
// Enter the pickup along the fingers so they straddle the parcel before closing.
// Follow the same path backwards after the jaws release it.
function approach(target,t){
 const align=ease(t,0,.68),insert=ease(t,.38,1);
 return {x:lerp(park.x,target.x,align),y:lerp(park.y,target.y,insert)};
}
function swing(a,b,t){
 return {x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)+5*Math.sin(Math.PI*t)};
}
function worldPoint(origin,direction,p){
 return [origin[0]+direction.x*p.x-direction.y*p.y,origin[1]+direction.y*p.x+direction.x*p.y];
}
function pallet(){
 return '<g data-shadow="1" transform="translate(2 3)" opacity=".45">'+rect(-6,-4.5,13,10,'#131a17',2)+'</g>'+use('pallet');
}

export {defs, svg, rect, group, use, machineBody, machineFront, areaFloor, belt, armMarkup, pallet, bindParts, toolPose, drawArm, park, bed, dock, swing, approach, armEase, worldPoint, vector, pointOn, beltSpeed, conveyorSpan, dPath, coords, ease, clamp, DOCK};
