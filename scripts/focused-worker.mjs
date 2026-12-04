import {addChatSessions} from './chat-sessions.mjs';
// This entry point is copied to the root of the focused model-detection edition.
import {focusedRoster} from './panel/focused.js';
import {registerSessionFocus} from './session-focus.mjs';
import {createModelReader} from './model-observer.mjs';

export default function activate(orca){
  // The focused panel can be remounted on navigation. Its worker stays alive.
  const playback=new Map();
  orca.panels.handle('factory.playback.get',({key})=>playback.get(key) || null);
  orca.panels.handle('factory.playback.set',({key,value})=>{
    playback.delete(key);
    playback.set(key,value);
    if(playback.size>256)playback.delete(playback.keys().next().value);
    return {ok:true};
  });
  registerSessionFocus(orca,true);
  const readModels=createModelReader(orca.host);
  orca.panels.handle('factory.focused',async()=>{
    const result=await focusedRoster(orca.host,addChatSessions);
    return {...result,agents:await readModels(result.agents)};
  });
}
