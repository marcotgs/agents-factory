// Recheck the clicked station against the current roster before moving the window.
export function registerSessionFocus(orca,focusedOnly=false){
  let latest=0;
  orca.panels.handle('factory.focusSession',async target=>{
    const request=++latest;
    if(!target?.workspaceId || !target.terminalId)return {status:'unavailable'};
    if(focusedOnly){
      const context=await orca.host.call('workspace.readContext',{});
      if(context?.workspaceId!==target.workspaceId)return {status:'unavailable'};
    }
    const {agents}=await orca.host.call('agents.list',{workspaceId:target.workspaceId});
    const matches=agents.filter(row=>row.terminalId===target.terminalId);
    if(matches.length!==1 || (matches[0].sessionId??null)!==(target.sessionId??null)){
      return {status:'unavailable'};
    }
    if(request!==latest)return {status:'superseded'};
    const {focused}=await orca.host.call('terminal.focus',{terminalId:target.terminalId});
    return {status:focused?'focused':'unfocused'};
  });
}
