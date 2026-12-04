// Each workspace has its own key so a departing panel can finish saving after
// another workspace opens. Reads happen before the first roster is rendered.
export function createPlaybackStore(storage){
  const records=new Map();
  async function load(id){
    if(records.has(id))return records.get(id).ready;
    const record={value:null};
    records.set(id,record);
    record.ready=(async()=>{
      // Storage keys have a length limit. Workspace IDs can contain full paths.
      let hash=14695981039346656037n;
      for(const byte of new TextEncoder().encode(id))hash=BigInt.asUintN(64,(hash^BigInt(byte))*1099511628211n);
      record.key='floor-'+hash.toString(16);
      const saved=await storage.get(record.key);
      if(saved?.workspace===id)record.value=saved;
    })().catch(()=>{});
    return record.ready;
  }
  function save(id,value){
    const record=records.get(id);
    if(!record)return;
    record.value=value;
    record.pending=value;
    if(record.writing || !record.key)return;
    record.writing=true;
    (async()=>{
      try{
        while(record.pending){
          const next=record.pending;
          record.pending=null;
          await storage.set(record.key,next);
        }
      }catch{/* The open panel still has its in-memory checkpoint. */}
      finally{record.writing=false;}
    })();
  }
  return {load,save,get:id=>records.get(id)?.value};
}
