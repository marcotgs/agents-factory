import {createFloor} from './floor.js';
import {createPlaybackStore} from './playback.js';
import {detectLayout,floorsFor} from './detect-layout.js';
import {layouts} from './layouts.js';
import {departingStations,identify,states} from './agents.js';
import {snapshot,scopeLabel,canSaveNames,pollModels,canFocusSession,playbackStorage} from './source.js';

const $=id=>document.getElementById(id);
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let chosen=-1, simulation=false;
$('layout').add(new Option('Follow live layout','-1'));
layouts.forEach(([title],i)=>$('layout').add(new Option(title,String(i))));
let animate=!motion.matches, rows=[], selected=null, page=0, loading=true, partial=false, error=false;
let generation=0, refreshing=false, pending=false, aliases={}, saving=false;
let focusRequest=0;
let restoreControls=true;
const playback=createPlaybackStore(playbackStorage);
const floor=createFloor(pickMachine,playback,render);

function clearFocusFeedback(){
  focusRequest++;
  $('focus-feedback').hidden=true;
}
async function pickMachine(id){
  if(rows.some(row=>row.id===id && row.departing))return;
  selectAgent(id,true);
  if(simulation || !canFocusSession)return;
  const row=rows.find(agent=>agent.id===id);
  if(!row)return;
  const request=focusRequest;
  let message='';
  if(!row.terminalId)message='Orca has no terminal pane for this session.';
  else try{
    const {status}=await orca.plugin.request('factory.focusSession',{
      workspaceId:row.workspaceId,sessionId:row.sessionId??null,terminalId:row.terminalId,
    });
    if(status==='unavailable')message='This session has moved or closed.';
    if(status==='unfocused')message='Orca could not focus this terminal.';
  }catch{message='Orca could not open this session.';}
  if(request===focusRequest && selected===id && message){
    $('focus-feedback').textContent=message;
    $('focus-feedback').hidden=false;
  }
}

function element(type,cls,text) {
  const el=document.createElement(type); if(cls) el.className=cls; el.textContent=text; return el;
}
function labelFor(row) {
  const saved=aliases[row.id];
  return typeof saved==='string'?{name:saved}:saved || {};
}
function nameOf(row) { return labelFor(row).name || row.name; }
function roleOf(row){ return row.subagentKey?'Subagent of '+row.parentTitle:row.provider; }
function modelOf(row) {
  return (typeof row.model==='string' && row.model.trim()) || labelFor(row).model || '';
}
function statusOf(row) { return states[row.state] || {label:row.state || 'Unknown',color:'#ccccbb'}; }
function selectAgent(id,keepSelected=false) {
  clearFocusFeedback();
  selected=!keepSelected && selected===id?null:id;
  $('inspector').dataset.agent='';
  render();
}
function render(){
  rows=rows.filter(row=>!row.departing || (animate && !simulation && floor.hasParcel(row.id)));
  const roster=rows.filter(row=>!row.departing);
  const active=roster.filter(row=>row.state==='working').length;
  const override=simulation && chosen>=0;
  const floors=floorsFor(rows,override?layouts[chosen][3].length:5);
  const count=roster.length,pages=floors.length;
  if(selected) page=Math.max(0,floors.findIndex(group=>group.some(r=>r.id===selected)));
  page=Math.min(page,pages-1);
  $('workspace').textContent=scopeLabel+' · '+active+' working';
  $('connection').textContent=error?'Offline':loading?'Connecting':partial?'Partial coverage':'Live';
  $('connection').dataset.live=String(!error && !loading && !partial);
  $('motion').textContent=animate?'Ⅱ  Pause':'▶  Resume';
  $('motion').setAttribute('aria-label',animate?'Pause factory motion':'Resume factory motion');
  $('pages').hidden=pages<=1;
  $('page').textContent='Floor '+(page+1)+' / '+pages;
  $('next').disabled=page>=pages-1;$('prev').disabled=page===0;
  $('total').textContent=String(count);
  $('floor-title').textContent=simulation?'Handoff preview':'Production floor';
  $('simulate').textContent=simulation?'Back to live':'Preview handoffs';
  $('simulate').setAttribute('aria-pressed',String(simulation));
  $('preview-controls').hidden=!simulation;
  const detected=detectLayout(floors[page]);
  $('layout').hidden=$('layout-label').hidden=!simulation;
  $('detected-layout').hidden=simulation;
  $('detected-layout').textContent=detected.name+' · '+detected.reason;
  const visible=floors[page].map(row=>{
    const status=statusOf(row);
    return {...row,name:nameOf(row),model:modelOf(row),status:status.label,color:status.color};
  });
  const focus=document.activeElement?.dataset;
  const slot=floors.slice(0,page).filter(group=>group[0]?.workspaceId===visible[0]?.workspaceId).length;
  floor.update(visible,override?chosen:detected.index,simulation,selected,animate,rows,slot,chosen);
  $('agents').replaceChildren(...roster.map(r=>{
    const button=element('button','agent',''), title=element('span','title',''), status=statusOf(r);
    button.dataset.agent=r.id;button.setAttribute('aria-pressed',String(selected===r.id));
    button.style.setProperty('--color',status.color);
    title.append(element('strong','',nameOf(r)),element('small','',[roleOf(r),modelOf(r) || 'Model unavailable',r.workspace].filter(Boolean).join(' · ')));
    const tag=element('span','tag',r.provider.slice(0,2).toUpperCase());
    button.append(tag,title,element('span','state',status.label));
    button.onclick=()=>selectAgent(r.id);
    return button;
  }));
  if(focus?.agent){
    Array.from($('agents').children).find(el=>el.dataset.agent===focus.agent)?.focus({preventScroll:true});
  }
  if(!count || partial || error){
    const message=error?'Couldn’t refresh the agent roster.':loading?'Connecting to Orca…':partial?'Some workspaces could not be listed.':'Open an agent in Orca to bring its machine online.';
    $('agents').append(element('p','empty',message));
  }
  const row=rows.find(r=>r.id===selected);
  $('inspector').hidden=!row;
  if(!row) return;
  $('inspect-name').textContent=nameOf(row);
  $('inspect-meta').textContent=[roleOf(row),modelOf(row) || 'Model unavailable',row.workspace,statusOf(row).label].filter(Boolean).join(' · ');
  $('task').textContent=[...new Set([row.title,row.task?.title].filter(Boolean))].join(' · ');
  $('since').textContent=row.stateStartedAt>0?'Since '+new Date(row.stateStartedAt).toLocaleString():'';
  if($('inspector').dataset.agent!==row.id){
    $('nickname').value=labelFor(row).name || '';
    $('model-label').value=labelFor(row).model || '';
    $('feedback').textContent='';
    $('inspector').dataset.agent=row.id;
  }
}

async function refresh(){
  pending=true;generation++;
  if(refreshing) return;
  refreshing=true;
  try{
    while(pending){
      pending=false;const request=generation;
      try{
        const result=await snapshot();
        const workspaces=[...new Set(result.agents.map(a=>a.workspaceId))];
        await Promise.all(workspaces.map(playback.load));
        if(request!==generation) continue;
        // Orca sorts by last status change. Keep occupied stations in place across updates.
        const previous=new Map(rows.map((r,i)=>[r.id,i]));
        for(const id of workspaces){
          for(const [key,view] of Object.entries(playback.get(id)?.views || {})){
            if(!key.endsWith('/live'))continue;
            for(const agent of view.baseline)if(!previous.has(agent.id))previous.set(agent.id,previous.size);
          }
        }
        const live=identify(result.agents);
        rows=[...live,...departingStations(rows,live,floor.hasParcel)]
          .sort((a,b)=>(previous.get(a.id)??Infinity)-(previous.get(b.id)??Infinity));
        if(restoreControls && rows.length){
          restoreControls=false;
          const saved=playback.get(rows[0].workspaceId);
          if(saved){
            simulation=saved.preview;
            animate=saved.moving && !motion.matches;
            chosen=saved.previewChoice??-1;
            $('layout').value=String(chosen);
          }
        }
        if(selected && !live.some(r=>r.id===selected)){selected=null;clearFocusFeedback();}
        partial=result.partial;error=false;
      }catch{if(request!==generation) continue;error=true;}
      loading=false;render();
    }
  }finally{refreshing=false;}
}
$('naming').onsubmit=async e=>{
  e.preventDefault();
  if(!selected || saving) return;
  const id=selected,name=$('nickname').value.trim(),model=$('model-label').value.trim();
  const next={...aliases};
  if(name || model) next[id]={name,model};
  else delete next[id];
  const submit=$('naming').querySelector('button');
  saving=true;submit.disabled=true;
  try{
    if(canSaveNames) await orca.host.call('storage.set',{key:'machine-names',value:next});
    aliases=next;
    render();
    if(selected===id) $('feedback').textContent=canSaveNames?'Machine labels saved.':'Labels saved for this panel session.';
  }catch{
    if(selected===id) $('feedback').textContent='Couldn’t save these labels. Try again.';
  }finally{saving=false;submit.disabled=false;}
};
$('motion').onclick=()=>{animate=!animate;render();};
motion.onchange=e=>{animate=!e.matches;render();};
$('prev').onclick=()=>{page--;selected=null;clearFocusFeedback();render();};
$('next').onclick=()=>{page++;selected=null;clearFocusFeedback();render();};
$('layout').onchange=()=>{chosen=Number($('layout').value);page=0;render();};
$('simulate').onclick=()=>{simulation=!simulation;clearFocusFeedback();page=0;render();};
$('step').onclick=()=>floor.step();
$('playhead').oninput=()=>{const value=Number($('playhead').value)/1000;animate=false;render();floor.seek(value);};
$('refresh').onclick=refresh;
render();
async function start(){
  if(canSaveNames) try{const {value}=await orca.host.call('storage.get',{key:'machine-names'});aliases=value||{};}catch{}
  for(const event of ['agent.status.changed','workspace.changed','workspace.created','workspace.removed']) orca.on(event,refresh);
  await refresh();
  if(pollModels) {
    setInterval(()=>{if(!document.hidden && !refreshing) refresh();},10000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  }
}
start();
