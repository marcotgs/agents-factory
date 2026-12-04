// The workspace-only installer substitutes a frame-only source with the existing grants.
export const scopeLabel='All Orca workspaces';
export const canSaveNames=true;
export const pollModels=true;
export const canFocusSession=true;
export const playbackStorage=orca.storage;
export const snapshot=()=>orca.plugin.request('factory.fleet',{});
