import {claudeSubagents,waitingForSubagents} from './claude-subagents.mjs';
// Match model fields and CLI status bars. Task names and conversational mentions
// of models are not evidence of which model a terminal is running.
const codex=/^(?:(?:gpt|codex)-[a-z0-9][a-z0-9.-]*|o[1-9](?:-[a-z0-9.-]+)?)(?=\s|$)/i;
const claude=/^(?:claude-(?:[a-z0-9]+-)*(?:opus|sonnet|haiku|fable)(?:-[a-z0-9]+)*|(?:claude\s+)?(?:opus|sonnet|haiku|fable)(?:\s+\d+(?:\.\d+)*)?)(?=\s|$)/i;
const effort=/^(?:(?:minimal|low|medium|high|xhigh|max|ultra|fast|default)(?:\s+|$)|\([^)]{1,32}\)\s*)*/i;

export function terminalModel(agent,lines){
  const kind=agent?.toLowerCase();
  const pattern=kind==='codex'?codex:['claude','claude-code'].includes(kind)?claude:null;
  for(let i=lines.length-1;i>=0;i--){
    const line=lines[i].trim().replace(/^[│┃|▐▛▜▝▘█▌▟▙ ▀▄]+/u,'').replace(/[│┃|]\s*$/,'').trim();
    // Claude's custom status line uses a robot icon and pipe-separated fields.
    if(pattern===claude && /^🤖\uFE0F?\s*/u.test(line)){
      const [label,next]=line.replace(/^🤖\uFE0F?\s*/u,'').split(/\s*[|│]\s*/,2);
      const model=label.match(claude)?.[0];
      if(model && model.length===label.length && next && /^effort\s+\w+$/i.test(next))return model;
    }
    const field=line.match(/^(?:current model|model)\s*:\s*(.+)$/i);
    // The CLI draws "model: <id> … /model to change" inside its header.
    const value=field?field[1]:line;
    const token=pattern?value.match(pattern)?.[0]:field && value.match(/^[a-z0-9][a-z0-9./:_-]{1,79}(?=\s|$)/i)?.[0];
    if(!token)continue;
    const suffix=value.slice(token.length).trim().replace(effort,'').trim();
    if((field && /^(?:$|\/model\b|·|•)/.test(suffix)) || /^[·•]\s+\S/.test(suffix))return token;
  }
  return '';
}

export function createModelReader(host){
  const recent=new Map();
  async function resolve(row){
    const isClaude=['claude','claude-code'].includes(row.agent?.toLowerCase());
    if(!row.terminalId || (row.model && !isClaude))return [row];
    const key=JSON.stringify([row.workspaceId,row.agent,row.sessionId,row.terminalId]);
    let entry=recent.get(key);
    if(!entry || Date.now()-entry.at>=3000){
      const previous=row.sessionId?entry:undefined;
      let lines=[];
      try{
        const output=await host.call('terminal.read',{terminalId:row.terminalId,maxLines:isClaude?400:100});
        lines=output.lines;
      }catch{/* A sleeping terminal can still appear in the roster. */}
      entry={
        model:terminalModel(row.agent,lines) || previous?.model || '',
        children:isClaude?claudeSubagents(lines,previous?.children):[],
        waiting:isClaude && waitingForSubagents(lines),
        at:Date.now(),
      };
      if(recent.size>=500 && !recent.has(key))recent.delete(recent.keys().next().value);
      recent.set(key,entry);
    }
    const parent={...row,model:row.model || entry.model};
    if(parent.state==='working' && entry.waiting && entry.children.some(c=>c.state==='working'))parent.state='waiting';
    const children=entry.children.map(child=>({
      agent:row.agent,workspaceId:row.workspaceId,workspace:row.workspace,
      sessionId:row.sessionId,terminalId:row.terminalId,subagentKey:child.key,receivedMessages:child.received || 0,
      title:child.name,task:{title:child.task},state:child.state,
      parentTitle:row.title || 'Claude Code',
    }));
    return [parent,...children];
  }
  return async rows=>{
    const result=[];
    for(let i=0;i<rows.length;i+=4)result.push(...(await Promise.all(rows.slice(i,i+4).map(resolve))).flat());
    return result;
  };
}
