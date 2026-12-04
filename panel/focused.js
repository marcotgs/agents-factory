export async function focusedRoster(host,includeChats){
  const workspace=await host.call('workspace.readContext',{});
  if(!workspace?.workspaceId)return {agents:[],partial:false};
  const {agents}=await host.call('agents.list',{workspaceId:workspace.workspaceId});
  const result={
    agents:agents.map(row=>({...row,workspaceId:workspace.workspaceId,workspace:workspace.displayName})),
    partial:false,
  };
  return includeChats?includeChats(result,[{id:workspace.workspaceId,name:workspace.displayName}],true):result;
}
