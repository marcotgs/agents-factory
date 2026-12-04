import {addChatSessions} from './chat-sessions.mjs';
import {registerSessionFocus} from './session-focus.mjs';
import {createModelReader} from './model-observer.mjs';
// The frame can list agents in a workspace, but only a worker can enumerate workspaces.
export async function fleet(host,includeChats) {
  const {workspaces,truncated}=await host.call('workspace.list',{});
  const agents=[];
  let missed=0;
  for(let start=0;start<workspaces.length;start+=4){
    const group=workspaces.slice(start,start+4);
    const pages=await Promise.allSettled(group.map(w=>host.call('agents.list',{workspaceId:w.id})));
    for(const [index,page] of pages.entries()){
      if(page.status==='rejected'){missed++;continue;}
      const w=group[index];
      for(const agent of page.value.agents){
        agents.push({...agent,workspaceId:w.id,workspace:w.name});
      }
    }
  }
  const result={agents,partial:truncated || missed>0};
  return includeChats?includeChats(result,workspaces):result;
}
export default function activate(orca) {
  registerSessionFocus(orca);
  const readModels=createModelReader(orca.host);
  orca.panels.handle('factory.fleet',async()=>{
    const result=await fleet(orca.host,addChatSessions);
    return {...result,agents:await readModels(result.agents)};
  });
}
