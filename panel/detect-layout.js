import {layouts} from './layouts.js';

const workflows=[
  ['Release gate', /\b(release gate|release approval|ship to production)\b/i],
  ['Delegation tree', /\b(delegation|delegate|subtasks)\b/i],
  ['Dispatch hub', /\b(dispatch|fan.out)\b/i],
  ['Candidate arena', /\b(compare candidates|competing implementations)\b/i],
  ['Repair loop', /\b(rework|retest|failing test|regression)\b/i],
  ['Evidence merge', /\b(synthesize|combine findings|root cause)\b/i],
  ['Parallel fork', /\b(parallel review|parallel checks)\b/i],
  ['Review bench', /\b(review|audit)\b/i],
  ['Two-way exchange', /\b(pair programming|question and answer)\b/i],
];
const defaults=['','','Review bench','Assembly line','Independent lanes','Shared work queue'];

export function floorsFor(rows,capacity=5){
  const workspaces=new Map();
  for(const row of rows){
    if(!workspaces.has(row.workspaceId)) workspaces.set(row.workspaceId,[]);
    workspaces.get(row.workspaceId).push(row);
  }
  const pages=[];
  for(const agents of workspaces.values()){
    for(let i=0;i<agents.length;i+=capacity) pages.push(agents.slice(i,i+capacity));
  }
  return pages.length?pages:[[]];
}

export function detectLayout(rows){
  const count=rows.length;
  const reason=count+' agent'+(count===1?'':'s')+' on this floor';
  if(count<2)return {index:-1,name:count?'Solo workstation':'Empty floor',reason};
  if(rows.some(row=>row.subagentKey))return {index:-1,name:'Delegated work',reason};
  const current=rows.filter(row=>row.state!=='done');
  const titles=(current.length?current:rows).map(row=>row.task?.title || row.title || '');
  for(const [name,pattern] of workflows){
    const index=layouts.findIndex(layout=>layout[0]===name);
    if(layouts[index][3].length<count)continue;
    for(const title of titles){
      const match=title.match(pattern);
      if(match)return {index,name,reason:'Task mentions “'+match[0]+'”'};
    }
  }
  const name=defaults[count];
  return {index:layouts.findIndex(layout=>layout[0]===name),name,reason};
}
