const monitorHeader=/^[⏺●]\s+main$/u;
const monitorItem=/^[◯○⏺●]\s+([\w.:-]+)\s{2,}\S/u;

// Claude runs the Codex review gate as a shell job in the parent pane.
// A completion receipt can be the first evidence visible to a newly opened panel.
const reviewLaunch=/^[⏺●]\s+Bash\((?:cd\s+[^;&|()]+\s*&&\s*)?(?:codex\s+review\b|python3\s+[^\s()]*require-codex-review\.py\s+--review\b)/u;
const reviewReceipt=/^[⏺●]\s+Background command ["“]((?:Run\s+)?Codex review(?:\s+[^"”]+)?)["”]\s+(completed|failed)(?:\s+\(exit code (\d+)\))?\s*$/iu;

export function codexReview(lines,previous){
  let review=previous;
  let launch=false;
  for(const text of lines){
    const line=text.trim();
    if(/^[⏺●❯]/u.test(line))launch=reviewLaunch.test(line);
    const receipt=line.match(reviewReceipt);
    if(receipt){
      const failed=receipt[2].toLowerCase()==='failed' || Number(receipt[3] || 0)!==0;
      review={task:receipt[1],state:failed?'blocked':'done'};
    }else if(launch && /^⎿\s*(?:Running in (?:the )?background|Command running in background)\b/iu.test(line)){
      review={task:'Codex review',state:'working'};
      launch=false;
    }
  }
  return review;
}

// Claude's in-process agents share the parent's terminal. Tool receipts and the
// task monitor identify them even when several children have the same agent type.
export function claudeSubagents(lines,previous=[]){
  const children=new Map(previous.map(c=>[c.key,{...c,state:c.state==='working'?'observed':c.state}]));
  const launches=new Map(),completions=new Set(),monitorNames=[],mail=new Map();
  let monitor=false;
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim();
    const envelope=line.match(/^›\s+Message from @([\w.:-]+)\s+\(ctrl\+o to expand\)$/i);
    if(envelope)mail.set(envelope[1],(mail.get(envelope[1]) || 0)+1);
    const launch=line.match(/^[⏺●]\s+([\w.:-]+)\((.{1,300})\)$/u);
    const receipt=lines[i+1]?.trim() || '';
    if(launch && /^⎿\s*Backgrounded agent\b/u.test(receipt)){
      const [,name,task]=launch;
      const identity=JSON.stringify([name,task]);
      const ordinal=launches.get(identity) || 0;
      launches.set(identity,ordinal+1);
      const key=JSON.stringify([name,task,ordinal]);
      if(!children.has(key))children.set(key,{key,name,task,state:'observed'});
    }
    const finished=line.match(/^[⏺●]\s+Agent ["“](.+?)["”] (?:completed|finished)\b/i);
    if(finished){
      const child=[...children.values()].find(c=>c.task===finished[1] && !completions.has(c.key));
      if(child){
        child.state='done';completions.add(child.key);
        const index=monitorNames.indexOf(child.name);
        if(index>=0)monitorNames.splice(index,1);
      }
    }
    if(monitorHeader.test(line)){
      monitor=true;
      monitorNames.length=0;
      continue;
    }
    if(!monitor)continue;
    const item=line.match(monitorItem);
    if(!item){monitor=false;continue;}
    monitorNames.push(item[1]);
  }
  const footerCounts=new Map();
  for(const name of monitorNames){
    const candidates=[...children.values()].filter(c=>c.name===name && c.task && c.state==='observed');
    if(candidates.length){candidates[0].state='working';continue;}
    const ordinal=footerCounts.get(name) || 0;
    footerCounts.set(name,ordinal+1);
    const key=JSON.stringify([name,null,ordinal]);
    children.set(key,{key,name,task:'',state:'working'});
  }
  for(const [name,count] of mail){
    const matches=[...children.values()].filter(child=>child.name===name);
    if(matches.length===1)matches[0].received=Math.max(matches[0].received || 0,count);
  }
  // Footer-only entries have no launch identity once the task monitor closes.
  return [...children.values()].filter(c=>c.task || c.state==='working').slice(-60);
}

export function waitingForSubagents(lines){
  let waiting=false,monitor=false;
  for(const text of lines){
    const line=text.trim();
    if(monitorHeader.test(line)){
      monitor=true;
      continue;
    }
    if(monitor && monitorItem.test(line))continue;
    monitor=false;
    if(/^[✻✢✽✶✳✷]\s+Waiting for \d+ background agents? to finish$/u.test(line))waiting=true;
    else if(/^[⏺●❯]\s+\S/u.test(line))waiting=false;
  }
  return waiting;
}
