import {addChatSessions} from './chat-sessions.mjs';
// This entry point is copied to the root of the focused model-detection edition.
import {focusedRoster} from './panel/focused.js';
import {registerSessionFocus} from './session-focus.mjs';
import {createModelReader} from './model-observer.mjs';

export default function activate(orca){
  registerSessionFocus(orca,true);
  const readModels=createModelReader(orca.host);
  orca.panels.handle('factory.focused',async()=>{
    const result=await focusedRoster(orca.host,addChatSessions);
    return {...result,agents:await readModels(result.agents)};
  });
}
