// Build the focused panel, optionally including the terminal model reader.
import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const models=process.argv.includes('--models');
const target=new URL(models?'.orca/workspace-models/':'.orca/workspace-edition/',root);
await mkdir(target,{recursive:true});
await cp(new URL('panel/',root),new URL('panel/',target),{recursive:true,filter:path=>!path.endsWith('.test.ts')});
const manifest=JSON.parse(await readFile(new URL('orca-plugin.json',root),'utf8'));
manifest.version=models?'0.1.22':'0.1.15';
manifest.execution=models?'trusted-worker':'sandboxed-ui';
manifest.description='A named factory machine for each agent in the focused workspace.';
manifest.capabilities=manifest.capabilities.filter(c=>c.kind!=='storage:own' && (models || !['terminal:read','workspace:write'].includes(c.kind)));
if(!models) delete manifest.main;
await writeFile(new URL('orca-plugin.json',target),JSON.stringify(manifest,null,2)+'\n');

if(models){
  await cp(new URL('chat-sessions.mjs',root),new URL('chat-sessions.mjs',target));
  await cp(new URL('session-focus.mjs',root),new URL('session-focus.mjs',target));
  await cp(new URL('claude-subagents.mjs',root),new URL('claude-subagents.mjs',target));
  await cp(new URL('model-observer.mjs',root),new URL('model-observer.mjs',target));
  await cp(new URL('scripts/focused-worker.mjs',root),new URL('worker.mjs',target));
}
const source=models
  ? "export const snapshot=()=>orca.plugin.request('factory.focused',{});"
  : "import {focusedRoster} from './focused.js';\nexport const snapshot=()=>focusedRoster(orca.host);";
await writeFile(new URL('panel/source.js',target),`export const scopeLabel='Focused workspace';
export const canSaveNames=false;
export const pollModels=${models};
export const canFocusSession=${models};
${source}
`);
