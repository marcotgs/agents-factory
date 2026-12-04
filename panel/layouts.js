export const examples=[
 {name:'Mint',provider:'Codex',model:'Astra',color:'#e6ba67'},
 {name:'Vini',provider:'Claude Code',model:'Opus',color:'#e7a58a'},
 {name:'Atlas',provider:'Claude Code',model:'Sonnet',color:'#aba9dc'},
 {name:'Peter',provider:'Gemini',model:'Gemini Pro',color:'#8abfc1'},
 {name:'Nova',provider:'Claude Code',model:'Haiku',color:'#a6c88e'}
];
// Each handoff has a sender, recipient, payload, and optional belt corners.
const e=(from,to,payload,...via)=>({from,to,payload,via});
export const layouts=[
 ['Review bench','Optical comparator','Mint places a patch on the inspection belt. Vini checks the change against the brief.',[[140,125],[480,125]],[[e(0,1,'Patch for review')]]],
 ['Assembly line','Three-jaw spindle','A specification becomes a patch, then a test report. Each station receives the previous result.',[[90,112],[310,112],[530,112]],[[e(0,1,'Specification')],[e(1,2,'Patch to test')]]],
 ['U-shaped cell','Elbow transfer arm','A folded line keeps the test and release stations on the same compact floor.',[[100,65],[500,65],[500,192],[100,192]],[[e(0,1,'Build brief')],[e(1,2,'Build artifact')],[e(2,3,'Test report')]]],
 ['Parallel fork','Twin-outlet splitter','Mint sends the same change to Vini for correctness and Atlas for performance.',[[105,122],[494,60],[494,194]],[[e(0,1,'Correctness review',[279,122],[279,60]),e(0,2,'Performance review',[279,122],[279,194])]]],
 ['Evidence merge','Dual-feed hopper','Mint and Vini deliver independent measurements to Atlas for one diagnosis.',[[113,61],[113,193],[492,126]],[[e(0,2,'Trace',[331,61],[331,126]),e(1,2,'Benchmark',[331,193],[331,126])]]],
 ['Candidate arena','Indexing turret','Vini and Atlas implement the same brief. Peter compares both candidates when they arrive.',[[73,126],[308,57],[308,194],[544,126]],[[e(0,1,'Candidate A',[165,126],[165,57]),e(0,2,'Candidate B',[165,126],[165,194])],[e(1,3,'Build A',[444,57],[444,126]),e(2,3,'Build B',[444,194],[444,126])]]],
 ['Repair loop','Rework press','Atlas returns a failed test on a dedicated belt. Vini repairs the patch and resubmits it.',[[86,80],[302,80],[526,80]],[[e(0,1,'Bug report')],[e(1,2,'First patch')],[e(2,1,'Failing test',[526,205],[302,205])],[e(1,2,'Revised patch')]]],
 ['Two-way exchange','Reversing drive','Separate outbound and return belts carry a question and its answer between two agents.',[[145,125],[475,125]],[[e(0,1,'Design question',[145,65],[475,65])],[e(1,0,'Design answer',[475,205],[145,205])]]],
 ['Independent lanes','Twin-spindle mill','Two pairs work at the same time. Their artifacts never enter the other pair’s lane.',[[108,67],[512,67],[108,194],[512,194]],[[e(0,1,'API patch'),e(2,3,'UI patch')]]],
 ['Fast-path bypass','Diverter gate','Routine edits take the upper bypass to Peter. Risky edits travel through both reviewers first.',[[74,138],[230,138],[391,138],[546,138]],[[e(0,3,'Routine edit',[74,55],[546,55])],[e(0,1,'Risky edit')],[e(1,2,'Risk assessment')],[e(2,3,'Verified change')]]],
 ['Dispatch hub','Rotary distributor','Mint sends paired investigations to four agents, then collects their findings at the center.',[[310,126],[105,60],[510,60],[105,197],[510,197]],[[e(0,1,'Trace',[105,126]),e(0,2,'Profile',[510,126])],[e(0,3,'Verify',[105,126]),e(0,4,'Measure',[510,126])],[e(1,0,'Trace result',[105,126]),e(2,0,'Profile result',[510,126])],[e(3,0,'Verification',[105,126]),e(4,0,'Measurement',[510,126])]]],
 ['Inspection ring','Inspection carousel','A release candidate circulates through build, review and verification before returning to Mint.',[[107,66],[505,66],[505,193],[107,193]],[[e(0,1,'Build')],[e(1,2,'Review')],[e(2,3,'Verify')],[e(3,0,'Release candidate')]]],
 ['Delegation tree','Branch manifold','Mint delegates to two leads. Vini splits the implementation work again between Peter and Nova.',[[75,127],[289,67],[289,198],[537,55],[537,196]],[[e(0,1,'Implementation',[170,127],[170,67]),e(0,2,'Research',[170,127],[170,198])],[e(1,3,'API task',[406,67],[406,55]),e(1,4,'Client task',[406,67],[406,196])]]],
 ['Shared work queue','Magazine feeder','Two producers feed a shared queue. Atlas dispatches each queued job to the next available worker.',[[85,59],[85,196],[310,126],[535,59],[535,196]],[[e(0,2,'Job A',[204,59],[204,126])],[e(1,2,'Job B',[204,196],[204,126])],[e(2,3,'Dispatch A',[415,126],[415,59])],[e(2,4,'Dispatch B',[415,126],[415,196])]]],
 ['Release gate','Interlock station','After Vini builds the candidate, Atlas and Peter check it independently. Nova collects both verdicts before release.',[[65,128],[202,128],[367,60],[367,195],[550,128]],[[e(0,1,'Release brief')],[e(1,2,'Test suite',[273,128],[273,60]),e(1,3,'Security review',[273,128],[273,195])],[e(2,4,'Tests passed',[463,60],[463,128]),e(3,4,'Review passed',[463,195],[463,128])]]]
];
