// Orca's terminal status includes background tools. Its hook record also carries
// the main agent's own state and the transcript for that exact provider session.
import {createReadStream} from 'node:fs';
import {open,realpath,stat} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {userDataPath} from './chat-sessions.mjs';

async function localSession(row){
  if(!row.sessionId)return;
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(userDataPath(),'agent-hooks','last-status.db'),{readOnly:true});
  try{
    const matches=db.prepare(`SELECT json_extract(value,'$.providerSession.transcriptPath') AS transcript,
      json_extract(value,'$.providerSession.cwd') AS cwd, json_extract(value,'$.payload.mainAgent.state') AS mainState,
      json_extract(value,'$.payload.state') AS state, json_extract(value,'$.receivedAt') AS receivedAt,
      CASE WHEN json_extract(value,'$.toolAgentId') IS NULL THEN json_extract(value,'$.payload.model') END AS model
      FROM rows WHERE json_extract(value,'$.providerSession.id')=? AND json_extract(value,'$.source')='claude'
      AND coalesce(json_extract(value,'$.connectionId'),'')=''`).all(row.sessionId);
    if(matches.length===1)return matches[0];
  }finally{db.close();}
}

const launch=/^(?:cd\s+[^;&|()]+\s*&&\s*)?(?:codex\s+review\b|python3\s+[^\s()]*require-codex-review\.py\s+--review\b)/;
function headerModel(text,cwd){
  if(typeof text!=='string' || !cwd)return;
  const header=text.slice(0,4096).split(/^--------\s*$/m);
  if(!/^OpenAI Codex\b/.test(header[0]) || header.length<3)return;
  const workdir=header[1].match(/^workdir: (.+)$/m)?.[1];
  if(workdir && resolve(workdir)===resolve(cwd))return header[1].match(/^model: ([\w.\/-]+)\s*$/m)?.[1];
}
function observe(record,reviews){
  const content=record.message?.content;
  if(record.type==='assistant' && Array.isArray(content)){
    for(const tool of content){
      if(tool.name!=='Bash' || !tool.id || !launch.test(tool.input?.command || '') || reviews.has(tool.id))continue;
      const redirect=tool.input.command.match(/(?:^|\s)1?>\s*(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/);
      reviews.set(tool.id,{id:tool.id,task:tool.input.description || 'Codex review',state:'working',
        foreground:!tool.input.run_in_background,log:redirect?.slice(1).find(Boolean),cwd:record.cwd});
    }
  }else if(record.type==='user' && Array.isArray(content)){
    for(const item of content){
      const review=reviews.get(item.tool_use_id);
      if(!review)continue;
      const result=record.toolUseResult;
      review.model ||= headerModel(result?.stdout,review.cwd) || headerModel(result?.stderr,review.cwd);
      if(item.is_error)review.state='blocked';
      else if(result?.backgroundTaskId){
        review.foreground=false;
        review.backgroundId=result.backgroundTaskId;
        review.output=result.backgroundOutputPath;
      }else review.state='done';
      if(review.state!=='working')review.finishedAt=Date.parse(record.timestamp);
    }
  }else if(record.origin?.kind==='task-notification' && typeof content==='string'){
    const id=content.match(/<tool-use-id>([^<]+)<\/tool-use-id>/)?.[1];
    const review=reviews.get(id);
    if(!review || (review.backgroundId && !content.includes('<task-id>'+review.backgroundId+'</task-id>')))return;
    const status=content.match(/<status>([^<]+)<\/status>/)?.[1];
    if(!['completed','failed','killed','stopped'].includes(status))return;
    review.state=status==='completed' && !/\(exit code [1-9]\d*\)<\/summary>/.test(content)?'done':'blocked';
    review.finishedAt=Date.parse(record.timestamp);
  }
}

// Read only complete JSONL records. A partially written record is retried on
// the next poll, and a replaced/truncated transcript gets a fresh cursor.
async function updateTranscript(file,sessionId,cache){
  const info=await stat(file);
  if(cache.file!==file || cache.ino!==info.ino || info.size<cache.offset){
    Object.assign(cache,{file,ino:info.ino,offset:0,reviews:new Map(),sawReview:false});
  }
  if(cache.offset===info.size)return;
  const stream=createReadStream(file,{start:cache.offset,end:info.size-1,encoding:'utf8'});
  let remainder='';
  for await(const chunk of stream){
    const lines=(remainder+chunk).split('\n');
    remainder=lines.pop();
    for(const line of lines){
      cache.offset+=Buffer.byteLength(line)+1;
      if(!/codex|tool_use_id|task-notification/i.test(line))continue;
      let record;
      try{record=JSON.parse(line);}catch{continue;}
      if(record.sessionId===sessionId && !record.isSidechain)observe(record,cache.reviews);
    }
  }
}

async function outputModel(review,sessionId){
  for(const path of [review.log,review.output]){
    if(!path)continue;
    try{
      const file=await realpath(path);
      // Claude-generated outputs only. Never open arbitrary shell redirections.
      if(path===review.log){
        if(!/\/claude-\d+\/s\/\d+\/scratchpad\/[\w.-]+\.log$/.test(file))continue;
      }else if(basename(file)!==review.backgroundId+'.output' || basename(dirname(file))!=='tasks' ||
          basename(dirname(dirname(file)))!==sessionId)continue;
      const info=await stat(file);
      if(!info.isFile() || (review.finishedAt && info.mtimeMs>review.finishedAt+2000))continue;
      const handle=await open(file,'r');
      try{
        const buffer=Buffer.alloc(4096);
        const {bytesRead}=await handle.read(buffer,0,buffer.length,0);
        const model=headerModel(buffer.toString('utf8',0,bytesRead),review.cwd);
        if(model)return model;
      }finally{await handle.close();}
    }catch{/* Output may not exist yet, or may have been cleaned up. */}
  }
}

export async function readClaudeActivity(row,cache,lookup=localSession){
  const session=await lookup(row);
  if(!session)return;
  const state=session.state===row.state && session.receivedAt>=(row.stateStartedAt || 0)?session.mainState:null;
  const activity={state,model:session.model,reviews:[]};
  if(!session.transcript || basename(session.transcript)!==row.sessionId+'.jsonl')return activity;
  const prior=cache.reviews;
  const running=new Set(prior?.keys());
  try{await updateTranscript(session.transcript,row.sessionId,cache);}catch{return activity;}
  for(const review of cache.reviews.values()){
    cache.sawReview=true;
    if(review.state!=='working'){
      cache.reviews.delete(review.id);
      if(prior!==cache.reviews || !running.has(review.id))continue;
    }else review.model ||= await outputModel(review,row.sessionId);
    activity.reviews.push({id:review.id,task:review.task,state:review.state,model:review.model,foreground:review.foreground});
  }
  activity.hasRecordedReviews=cache.sawReview;
  return activity;
}
