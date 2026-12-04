import {claudeSubagents,codexReview,waitingForSubagents} from './claude-subagents.mjs';
import {readClaudeActivity} from './claude-activity.mjs';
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

export function createModelReader(host,readActivity=readClaudeActivity){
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
      const transcript=previous?.transcript || {};
      let activity;
      if(isClaude && row.sessionId){
        try{activity=await readActivity(row,transcript);}catch{/* Screen-only and remote sessions use terminal receipts. */}
      }
      entry={
        model:terminalModel(row.agent,lines) || activity?.model || previous?.model || '',
        activity,transcript,hostState:row.state,hostSince:row.stateStartedAt,
        children:isClaude?claudeSubagents(lines,previous?.children):[],
        review:isClaude?codexReview(lines,previous?.review):undefined,
        waiting:isClaude && waitingForSubagents(lines),
        at:Date.now(),
      };
      if(recent.size>=500 && !recent.has(key))recent.delete(recent.keys().next().value);
      recent.set(key,entry);
    }
    const parent={...row,model:row.model || entry.model};
    if(entry.hostState===row.state && entry.hostSince===row.stateStartedAt &&
      ['working','waiting','blocked','done'].includes(entry.activity?.state))parent.state=entry.activity.state;
    if(parent.state==='working' && entry.waiting && entry.children.some(c=>c.state==='working'))parent.state='waiting';
    const finishedSubagents=entry.children.filter(child=>child.state==='done').map(child=>child.key);
    const children=entry.children.filter(child=>child.state!=='done').map(child=>({
      agent:row.agent,workspaceId:row.workspaceId,workspace:row.workspace,
      sessionId:row.sessionId,terminalId:row.terminalId,subagentKey:child.key,receivedMessages:child.received || 0,
      title:child.name,task:{title:child.task},state:child.state,
      parentTitle:row.title || 'Claude Code',
    }));
    const recorded=entry.activity?.reviews || [];
    const reviews=entry.activity?.hasRecordedReviews || recorded.length?recorded:entry.review?[entry.review]:[];
    if(parent.state==='working' && reviews.some(r=>r.state==='working' && r.foreground))parent.state='waiting';
    if(parent.state==='waiting' && reviews.some(r=>r.state==='working'))parent.parcelDelegated=true;
    for(const review of reviews){
      const subagentKey=review.id?'codex-review:'+review.id:'codex-review';
      // Both success and failure receipts close a shell job. Only a successful
      // exit needs a delivery for panels that actually saw its parcel.
      if(review.state!=='working'){
        if(review.state==='done')finishedSubagents.push(subagentKey);
        continue;
      }
      children.push({
        agent:'codex',workspaceId:row.workspaceId,workspace:row.workspace,
        sessionId:row.sessionId,terminalId:row.terminalId,subagentKey,
        title:'Codex',task:{title:review.task},state:review.state,model:review.model,
        parentTitle:row.title || 'Claude Code',
      });
    }
    if(finishedSubagents.length)parent.finishedSubagents=finishedSubagents;
    return [parent,...children];
  }
  return async rows=>{
    const result=[];
    for(let i=0;i<rows.length;i+=4)result.push(...(await Promise.all(rows.slice(i,i+4).map(resolve))).flat());
    return result;
  };
}
