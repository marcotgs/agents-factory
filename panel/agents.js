const providers = {claude:'Claude Code', 'claude-code':'Claude Code', codex:'Codex', gemini:'Gemini', opencode:'OpenCode', copilot:'GitHub Copilot'};
export const states = {
  working:{label:'Working',color:'#ffbc57'},
  waiting:{label:'Waiting',color:'#85caff'},
  blocked:{label:'Blocked',color:'#ff947d'},
  observed:{label:'Last seen',color:'#b2b7ab'},
  done:{label:'Done',color:'#a6da90'},
};

export function identify(agents) {
  const seen=new Map();
  const rows=agents.map(row=>{
    const raw=row.agent?.trim() || 'Agent';
    const provider=Object.hasOwn(providers,raw.toLowerCase())?providers[raw.toLowerCase()]:raw;
    const identity=[row.workspaceId,row.sessionId || row.terminalId || [raw,row.title]];
    if(row.subagentKey)identity.push(row.terminalId,row.subagentKey);
    const base=JSON.stringify(identity);
    const ordinal=seen.get(base)||0;
    seen.set(base,ordinal+1);
    const id=JSON.stringify([base,ordinal]);
    const title=row.title?.trim() || '';
    // A short terminal name works as a callsign. Full session titles stay in the inspector.
    const name=title && title.length<=20 && !title.includes('|') ? title : provider;
    return {...row,id,provider,title,name};
  });
  const counts=new Map();
  for(const row of rows) counts.set(row.name,(counts.get(row.name)||0)+1);
  for(const row of rows){
    if(counts.get(row.name)>1 && row.name===row.provider) row.name=row.title || row.workspace || row.provider;
  }
  return rows;
}

// Only finish a parcel already on the visible floor. Historical completion
// receipts alone cannot create a station when a workspace is reopened.
export function departingStations(previous,live,hasParcel){
  return previous.filter(row=>row.subagentKey && hasParcel(row.id) &&
    !live.some(agent=>agent.id===row.id) && live.some(parent=>
      parent.workspaceId===row.workspaceId && parent.terminalId===row.terminalId &&
      parent.sessionId===row.sessionId && !parent.subagentKey &&
      (row.departing || parent.finishedSubagents?.includes(row.subagentKey))))
    .map(row=>({...row,state:'done',departing:true}));
}
