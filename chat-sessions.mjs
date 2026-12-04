// The plugin host lists terminal agents. The Orca CLI also lists native chats.
import {execFile} from 'node:child_process';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';

const run=promisify(execFile);

export function userDataPath(){
  if(process.env.ORCA_USER_DATA_PATH)return process.env.ORCA_USER_DATA_PATH;
  if(process.platform==='darwin')return join(homedir(),'Library','Application Support','orca');
  return join(process.env.APPDATA || process.env.XDG_CONFIG_HOME || join(homedir(),'.config'),'orca');
}

export async function readChatModels(ids,directory=userDataPath()){
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(directory,'agent-session-domain.db'),{readOnly:true});
  try{
    const query=db.prepare(`SELECT json_extract(record_json,'$.options.model') AS model,
      adopted_native_id AS nativeId FROM agent_session_records WHERE session_id=?`);
    return new Map(ids.map(id=>[id,query.get(id)]));
  }finally{db.close();}
}

function workspaceKey(workspace){
  if(workspace.projectId && workspace.path)return workspace.projectId+'::'+workspace.path;
  return workspace.id;
}

export async function addChatSessions(result,workspaces,focused=false){
  if(!workspaces.length)return result;
  try{
    const args=['agent','list','--json','--environment','local'];
    if(focused){
      const {id}=workspaces[0];
      args.push('--worktree',id.startsWith('identity:')?id:'id:'+id);
    }
    const cli=process.env.ORCA_CLI_BIN_DIR?join(process.env.ORCA_CLI_BIN_DIR,'orca'):'orca';
    const {stdout}=await run(cli,args,{timeout:5000,maxBuffer:8*1024*1024});
    const {agents,truncated}=JSON.parse(stdout).result;
    const byWorkspace=new Map(workspaces.map(w=>[workspaceKey(w),w]));
    const chats=agents.filter(a=>a.kind==='chat' && (focused || byWorkspace.has(a.worktreeId)));
    if(!chats.length)return {...result,partial:Boolean(result.partial || truncated)};
    let models=new Map(),partial=Boolean(result.partial || truncated);
    try{models=await readChatModels(chats.map(chat=>chat.orcaSessionId));}
    catch{partial=true;}
    const rows=[...result.agents];
    for(const chat of chats){
      const workspace=focused?workspaces[0]:byWorkspace.get(chat.worktreeId);
      const metadata=models.get(chat.orcaSessionId);
      const index=rows.findIndex(row=>row.workspaceId===workspace.id && !row.terminalId &&
        row.sessionId && (row.sessionId===chat.orcaSessionId || row.sessionId===metadata?.nativeId));
      const existing=rows[index];
      const row={...existing,workspaceId:workspace.id,workspace:workspace.name,sessionId:chat.orcaSessionId,
        terminalId:null,title:chat.title,agent:chat.agent,state:chat.state,
        model:existing?.model || metadata?.model || ''};
      if(index<0)rows.push(row);
      else rows[index]=row;
    }
    return {agents:rows,partial};
  }catch{return {...result,partial:true};}
}
