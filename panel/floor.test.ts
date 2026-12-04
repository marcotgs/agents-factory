import {test} from 'orca/testing';
import assert from 'node:assert/strict';
import {departingStations,identify} from './agents.js';
import {fleet} from '../worker.mjs';
import {layouts} from './layouts.js';
import {planWave,handoffFrame} from './handoffs.js';

test('named agents, other providers and two Claude sessions get separate machines',()=>{
  const raw=[
    {agent:'claude',title:'Vini',sessionId:'a'},
    {agent:'claude',title:'Mint',sessionId:'b'},
    {agent:'custom',title:'Atlas',sessionId:'c'},
    {agent:'codex',title:'A longer task title from the workspace',sessionId:'d'},
  ];
  const stations=identify(raw);
  assert.deepEqual(stations.map(s=>s.name),['Vini','Mint','Atlas','Codex']);
  assert.deepEqual(stations.map(s=>s.provider),['Claude Code','Claude Code','custom','Codex']);
  assert.equal(new Set(stations.map(s=>s.id)).size,4);
  assert.equal(identify([{...raw[0],title:'New task',state:'done'}])[0].id,stations[0].id);
});
test('one unavailable workspace does not hide agents in other workspaces',async()=>{
  const host={call:async(method,params)=>{
    if(method==='workspace.list')return {workspaces:[{id:'a',name:'A'},{id:'b',name:'B'}]};
    if(params.workspaceId==='b') throw Error('offline');
    return {agents:[{agent:'claude',sessionId:'s01'}]};
  }};
  const result=await fleet(host);
  assert.equal(result.partial,true);
  assert.equal(result.agents[0].workspace,'A');
});

test('all gallery handoffs open the sending and receiving machines and place finite parcels',()=>{
  let count=0;
  for(const [,,,points,waves] of layouts){
    for(const edges of waves){
      const trips=planWave(edges,points);
      for(const [i,trip] of trips.entries()){
        const outgoing=handoffFrame(trips,points.length,trip.start+.65);
        const incoming=handoffFrame(trips,points.length,trip.arrival+.5);
        assert.ok(outgoing.states[trip.edge.from].open>.99);
        assert.ok(incoming.states[trip.edge.to].open>.99);
        assert.ok(incoming.cargoPos[i].at.every(Number.isFinite));
        count++;
      }
    }
  }
  assert.equal(layouts.length,15);
  assert.equal(count,51);
});

import {detectLayout,floorsFor} from './detect-layout.js';
import {terminalModel,createModelReader} from '../model-observer.mjs';

test('live floors follow task changes and keep every agent within its workspace',()=>{
  const team=Array.from({length:6},(_,i)=>({title:'Agent '+i,workspaceId:'a'}));
  const pages=floorsFor([...team,{title:'Peter',workspaceId:'b'}]);
  assert.deepEqual(pages.map(page=>page.length),[5,1,1]);
  assert.equal(detectLayout(team.slice(0,3)).name,'Assembly line');
  team[0].task={title:'Rework failing test'};
  assert.equal(detectLayout(team.slice(0,3)).name,'Repair loop');
  assert.equal(detectLayout(team.slice(0,5)).name,'Shared work queue');
  assert.equal(detectLayout(pages[1]).index,-1);
  assert.equal(detectLayout(floorsFor([])[0]).name,'Empty floor');
});

test('reads the newest model from a terminal status without picking up prose or task names',()=>{
  assert.equal(terminalModel('codex',['│ model: gpt-5.4 medium /model to change │',' GPT-6.2-Astra high · ~/repo · Review │','Please ask Opus to review']), 'GPT-6.2-Astra');
  assert.equal(terminalModel('claude',['▝▜█████▛▘  Opus 4.6 (1M context) · Claude Max']), 'Opus 4.6');
  assert.equal(terminalModel('claude',['  🤖 Opus 5.5  | Effort high  | 📂~QA-550-chat-query-results']), 'Opus 5.5');
  assert.equal(terminalModel('claude',['  🤖 Fable 5.2  | Effort medium  | 📂~fix-QA-624']), 'Fable 5.2');
  assert.equal(terminalModel('claude',['│ Model: claude-fable-5-2 │']), 'claude-fable-5-2');
  assert.equal(terminalModel('claude',['🤖 Opus 5.5 is available | Effort high | project']), '');
  assert.equal(terminalModel('claude',['Opus and Sonnet are available','Compare Sonnet to Opus']), '');
  assert.equal(terminalModel('codex',['GPT-6.2-Astra is a model', 'model: gpt-5 is my favorite']), '');
  assert.equal(terminalModel('other',['│ Model: org/model-1 │']), 'org/model-1');
});

test('model reads are scoped by session, fall back on failures, and respect host metadata',async()=>{
  const read=createModelReader({call:async(method,{terminalId,maxLines})=>{
    assert.equal(method,'terminal.read');assert.equal(maxLines,terminalId==='active'?400:100);
    if(terminalId==='closed')throw Error('gone');
    return {lines:terminalId==='active'?[' Sonnet 4.5 · Claude Max']:[]};
  }});
  const rows=[{agent:'claude',terminalId:'active',sessionId:'one'},{agent:'codex',terminalId:'closed'},{model:'Hosted model'},{agent:'custom'}];
  assert.deepEqual((await read(rows)).map(r=>r.model),['Sonnet 4.5','','Hosted model',undefined]);
});

import {registerSessionFocus} from '../session-focus.mjs';

test('machine focus targets the exact live session and pane in its workspace',async()=>{
  const focused=[];
  let handle;
  const session={workspaceId:'ws',terminalId:'pane-B',sessionId:'two'};
  const agents=[{...session,terminalId:'pane-A',sessionId:'one'},session];
  registerSessionFocus({panels:{handle:(_,fn)=>{handle=fn;}},host:{call:async(method,args)=>{
    if(method==='workspace.readContext')return {workspaceId:'ws'};
    if(method==='agents.list')return {agents};
    assert.equal(method,'terminal.focus');focused.push(args.terminalId);return {focused:true};
  }}},true);
  assert.equal((await handle(session)).status,'focused');
  for(const changed of [{terminalId:null},{terminalId:'pane-A'},{sessionId:'replaced'},{workspaceId:'other'}]){
    assert.equal((await handle({...session,...changed})).status,'unavailable');
  }
  assert.deepEqual(focused,['pane-B']);
});

import {claudeSubagents,codexReview,waitingForSubagents} from '../claude-subagents.mjs';

const viniLaunch=['⏺ vinicius(Plan QA-550 fix)','  ⎿  Backgrounded agent (↓ to manage · ctrl+o to expand)'];
const viniRunning=['  ⏺ main','  ◯ vinicius  Reading tests     2m 16s · ↓ 106k tokens'];

test('QA-651 completion receipts do not create a Codex machine or hide an open finished session',async()=>{
  const task='Run Codex review gate on diff';
  const finished=`⏺ Background command "${task}" completed (exit code 0)`;
  const parent={agent:'claude',title:'QA-651',terminalId:'t',sessionId:'s',workspaceId:'w',state:'working'};
  const read=createModelReader({call:async()=>({lines:[finished]})});
  const open={agent:'codex',terminalId:null,sessionId:'chat',workspaceId:'w',state:'done'};
  const live=identify(await read([parent,open]));
  assert.deepEqual(live.map(r=>[r.sessionId,r.state]),[['s','working'],['chat','done']]);
  assert.deepEqual(departingStations([],live,()=>true),[]);
  const running=codexReview(['⏺ Bash(cd /repo && python3 ~/.claude/hooks/require-codex-review.py --review --uncommitted)',
    '  ⎿  Running in the background (↓ to manage)']);
  assert.equal(running?.state,'working');
  assert.deepEqual(codexReview([],running),running);
  assert.equal(codexReview([finished],running)?.state,'done');
  assert.equal(codexReview(['⏺ Background command "Run Codex review" failed (exit code 1)'])?.state,'blocked');
  assert.equal(codexReview(['⏺ Codex review is running','⏺ Bash(echo codex review)','  ⎿  Running in the background',
    '⏺ Background command "Read Codex review result" completed (exit code 0)']),undefined);
});

test('the Claude task monitor preserves waiting until the next top-level activity',()=>{
  const lines=[...viniLaunch,'✻ Waiting for 1 background agent to finish',...viniRunning];
  assert.equal(waitingForSubagents(lines),true);
  assert.equal(waitingForSubagents([...lines,'  ● mint  Reviewing changes']),true);
  assert.equal(waitingForSubagents([...lines,'⏺ Bash(ls)']),false);
  assert.equal(waitingForSubagents([...lines,'❯ Continue']),false);
});

test('QA-550 gives nested Claude agents their own station and focuses their parent terminal',async()=>{
  const parent={agent:'claude',model:'Opus 5.5',title:'Claude Code',sessionId:'s',workspaceId:'w',terminalId:'t',state:'working'};
  const lines=[...viniLaunch,'✻ Waiting for 1 background agent to finish',...viniRunning];
  const read=createModelReader({call:async()=>({lines})});
  const rows=identify(await read([parent]));
  assert.equal(rows.length,2);
  const [main,child]=rows;
  assert.notEqual(main.id,child.id);
  assert.equal(main.state,'waiting');
  assert.equal(child.name,'vinicius');
  assert.equal(child.model,undefined);
  assert.equal(child.terminalId,main.terminalId);
  assert.equal(child.sessionId,main.sessionId);
  assert.equal(child.state,'working');
  assert.equal(child.task.title,'Plan QA-550 fix');
  assert.equal(detectLayout(rows).name,'Delegated work');
});

test('Claude task monitor distinguishes launch receipts, activity, and completion from ordinary mentions',()=>{
  const text=['❯ Please ask Mint to help','⏺ I asked Vinicius to plan.','⏺ Bash(ls)','  ⎿  README.md'];
  assert.deepEqual(claudeSubagents(text),[]);
  const active=claudeSubagents([...viniLaunch,...viniRunning]);
  assert.equal(claudeSubagents(viniRunning,active)[0].key,active[0].key);
  assert.equal(claudeSubagents([],active)[0].state,'observed');
  const finished=[...viniLaunch,'› Message from @vinicius (ctrl+o to expand)','⏺ Agent "Plan QA-550 fix" finished · 3m 9s'];
  assert.equal(claudeSubagents(finished,active)[0].state,'done');
  assert.equal(claudeSubagents(finished)[0].state,'done');
});

test('a later completion retires a Claude child even while its old monitor line remains in scrollback',async()=>{
  const lines=[...viniLaunch,...viniRunning,'⏺ Agent "Plan QA-550 fix" completed'];
  const read=createModelReader({call:async()=>({lines})},async()=>undefined);
  const parent={agent:'claude',terminalId:'pane',sessionId:'s',workspaceId:'w',state:'done'};
  assert.deepEqual((await read([parent])).map(r=>r.agent),['claude']);
});

import {newMessageRoutes} from './handoffs.js';
test('working, completing and opening a workspace produce no live parcels; an explicit new message produces one',()=>{
  const parent={id:'p',sessionId:'s',terminalId:'t',workspaceId:'w',state:'working'};
  const child={...parent,id:'c',subagentKey:'k',receivedMessages:0};
  const rows=[parent,child];
  const completed=[parent,{...child,state:'done'}];
  const mail=[parent,{...child,state:'done',receivedMessages:1}];
  assert.deepEqual(newMessageRoutes(rows,completed),[]);
  assert.deepEqual(newMessageRoutes([],mail),[]);
  assert.deepEqual(newMessageRoutes(completed,mail),[{from:'c',to:'p'}]);
  assert.deepEqual(newMessageRoutes(mail,mail),[]);
  const observed=claudeSubagents([...viniLaunch,'› Message from @vinicius (ctrl+o to expand)']);
  assert.equal(observed[0].received,1);
});

import {DatabaseSync} from 'node:sqlite';
import {appendFile,mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readChatModels} from '../chat-sessions.mjs';
import {readClaudeActivity} from '../claude-activity.mjs';

test('a delegated QA-651 review owns the parcel and model through launch and completion',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'factory-review-'));
  try{
    const sessionId='test-session',transcript=join(directory,sessionId+'.jsonl');
    const parent={sessionId,agent:'claude',terminalId:'pane',workspaceId:'qa',state:'working',stateStartedAt:10};
    const hook={transcript,state:'working',mainState:'working',receivedAt:20,model:'Opus'};
    const lookup=async()=>hook;
    const record=data=>JSON.stringify({sessionId,cwd:directory,...data})+'\n';
    const receipt=record({type:'user',origin:{kind:'task-notification'},message:{content:
      '<task-id>b123</task-id><tool-use-id>r1</tool-use-id><status>completed</status>'}});
    await writeFile(transcript,record({type:'assistant',message:{content:[
      {type:'tool_use',name:'Bash',id:'r1',input:{command:'codex review --uncommitted'}}]}}));
    const cache={};
    const read=async()=>identify(await createModelReader({call:async()=>({lines:[]})},
      row=>readClaudeActivity(row,cache,lookup))([parent]));
    const jobs=new Map();
    const initial=await read();
    assert.equal(initial[0].state,'waiting');
    assert.equal(initial[0].parcelDelegated,true);
    syncJobs(jobs,initial);
    assert.deepEqual([...jobs.keys()],[initial[1].id]);
    const tasks=join(directory,sessionId,'tasks'),output=join(tasks,'b123.output');
    await mkdir(tasks,{recursive:true});
    await writeFile(output,'OpenAI Codex v1\n--------\nworkdir: '+directory+'\nmodel: gpt-6.2-sol\n--------\n');
    await appendFile(transcript,record({type:'user',message:{content:[{type:'tool_result',tool_use_id:'r1'}]},
      toolUseResult:{backgroundTaskId:'b123',backgroundOutputPath:output}})+receipt.slice(0,12));
    hook.mainState='done';
    const [main,review]=await read();
    assert.equal(main.state,'done');assert.equal(review.state,'working');
    assert.equal(review.model,'gpt-6.2-sol');
    await appendFile(transcript,receipt.slice(12));
    const complete=await read();
    assert.equal(complete.length,1);
    const leaving=departingStations([main,review],complete,id=>jobs.has(id));
    assert.deepEqual(leaving.map(r=>[r.id,r.state]),[[review.id,'done']]);
    syncJobs(jobs,leaving);
    assert.equal(jobs.get(review.id)[0].doneAt,0);
    assert.deepEqual(departingStations(leaving,await read(),()=>false),[]);
    const reopened=await readClaudeActivity(parent,{},lookup);
    assert.deepEqual(reopened.reviews,[]);
  }finally{await rm(directory,{recursive:true,force:true});}
});

test('chat model lookup follows the selected model for each exact session',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'factory-models-'));
  const db=new DatabaseSync(join(directory,'agent-session-domain.db'));
  try{
    db.exec('CREATE TABLE agent_session_records(session_id TEXT PRIMARY KEY, record_json TEXT, adopted_native_id TEXT)');
    const insert=db.prepare('INSERT INTO agent_session_records VALUES(?,?,?)');
    insert.run('first',JSON.stringify({options:{model:'model-a'}}),'thread-a');
    insert.run('second',JSON.stringify({options:{model:'model-b'}}),'thread-b');
    const models=await readChatModels(['second','first','closed'],directory);
    assert.equal(models.get('first')?.model,'model-a');
    assert.equal(models.get('second')?.model,'model-b');
    assert.equal(models.get('closed'),undefined);
    db.prepare('UPDATE agent_session_records SET record_json=? WHERE session_id=?')
      .run(JSON.stringify({options:{model:'model-c'}}),'first');
    assert.equal((await readChatModels(['first'],directory)).get('first')?.model,'model-c');
  }finally{
    db.close();
    await rm(directory,{recursive:true,force:true});
  }
});

import {liveCycle,syncJobs} from './floor.js';
import {createPlaybackStore} from './playback.js';
test('a remounted panel restores each workspace parcel and a missing roster row can resume',async()=>{
  const values=new Map();
  const storage={get:async key=>values.get(key),set:async(key,value)=>{values.set(key,structuredClone(value));}};
  const first=createPlaybackStore(storage),jobs=new Map();
  await Promise.all(['A','B'].map(first.load));
  syncJobs(jobs,[{id:'review',state:'working'}]);
  jobs.get('review')[0].elapsed=14;
  syncJobs(jobs,[]);
  first.save('A',{workspace:'A',jobs:[...jobs]});
  first.save('B',{workspace:'B',jobs:[]});
  const reopened=createPlaybackStore(storage);
  await Promise.all(['B','A'].map(reopened.load));
  const restored=new Map(reopened.get('A').jobs);
  syncJobs(restored,[{id:'review',state:'done'}]);
  assert.deepEqual(restored.get('review'),[{elapsed:14,doneAt:14}]);
  assert.deepEqual(reopened.get('B').jobs,[]);
});
test('arm travel keeps its original pace and items stay visible on the machine for ten seconds',()=>{
  const deposited=.32*3.2;
  const seated=liveCycle(deposited+.001);
  assert.notDeepEqual(liveCycle(deposited-.2).blank,seated.blank);
  for(const offset of [.1,5,9.99]){
    const cycle=liveCycle(deposited+offset);
    assert.deepEqual(cycle.blank,seated.blank);
    assert.equal(cycle.opacity,1);
  }
  assert.notDeepEqual(liveCycle(deposited+10.1,0,0).blank,seated.blank);

  const points=[[100,100],[300,100]];
  const trips=planWave([{from:0,to:1,via:[]}],points);
  const received=trips[0].arrival+.89;
  const parcelAt=t=>handoffFrame(trips,2,received+t).cargoPos[0];
  assert.deepEqual(parcelAt(.01).at,parcelAt(9.99).at);
  assert.equal(parcelAt(9.99).alpha,1);
  assert.equal(parcelAt(10.5).alpha,0);
});

test('the live gripper stays centered on the parcel while its jaws close and open',()=>{
  const holdExtension=10-(.68-.32)*3.2;
  for(const [phase,afterHold] of [[.10,false],[.22,false],[.34,false],[.66,true],[.78,true],[.91,true]] as const){
    const {hand,blank}=liveCycle(phase*3.2+(afterHold?holdExtension:0),0,0);
    assert.ok(hand.grip>0);
    assert.deepEqual([hand.x,hand.y],[blank.x,blank.y]);
  }
});

import {beltSpeed,conveyorSpan,pointOn} from './svg-art.js';
test('a solo machine releases its visible parcel onto the branch and then the main conveyor',()=>{
  const route=conveyorSpan([[310,68],[310,139],[588,139]],0);
  const released=.32*3.2+10+.25*3.2;
  for(const [distance,position] of [[0,[310,111]],[14,[310,125]],[100,[382,139]]] as const){
    const frame=liveCycle(released+distance/beltSpeed,route.length,0);
    assert.ok(Math.abs(frame.beltDistance-distance)<1e-6);
    assert.equal(frame.opacity,1);
    const at=pointOn(route.points,frame.beltDistance);
    assert.ok(Math.hypot(at[0]-position[0],at[1]-position[1])<1e-6);
  }
});

test('a job keeps one parcel until Done and a later turn gets a new parcel',()=>{
  const jobs=new Map();
  const update=state=>syncJobs(jobs,[{id:'station',state}]);
  update('done');
  assert.equal(jobs.size,0);
  update('working');
  const job=jobs.get('station')[0];
  for(const state of ['working','blocked','waiting','working']){
    update(state);
    assert.deepEqual(jobs.get('station'),[job]);
    assert.equal(job.doneAt,null);
  }
  for(const t of [11,60,3600]){
    const frame=liveCycle(t,250);
    assert.deepEqual(frame.blank,{x:3,y:0});
    assert.equal(frame.opacity,1);
    assert.equal(frame.beltDistance,0);
    assert.equal(frame.finished,false);
    assert.notEqual(frame.turn,liveCycle(t+.25,250).turn);
  }
  job.elapsed=3600;
  update('done');
  assert.equal(job.doneAt,3600);
  update('done');
  assert.equal(liveCycle(3600,250,job.doneAt).beltDistance,0);
  assert.ok(liveCycle(3603,250,job.doneAt).beltDistance>0);
  assert.equal(liveCycle(3610,250,job.doneAt).finished,true);
  update('working');
  update('working');
  assert.equal(jobs.get('station').length,2);
  assert.equal(jobs.get('station')[1].doneAt,null);
});

test('a simulated sender loads its parcel and works through the hold before dispatch',()=>{
  const trips=planWave([{from:0,to:1,via:[]}],[[100,100],[300,100]],true);
  const at=t=>handoffFrame(trips,2,t);
  const first=at(2),later=at(8.25);
  assert.equal(first.states[0].action,'Processing');
  assert.equal(later.states[0].action,'Processing');
  assert.notEqual(first.states[0].stroke,later.states[0].stroke);
  assert.deepEqual(first.cargoPos[0].at,later.cargoPos[0].at);
  assert.equal(at(trips[0].start).cargoPos[0].alpha,1);
  assert.ok(at(trips[0].departure+.4).cargoPos[0].travel>0);
});
