import type {Role} from "@/lib/types";
import type {RecordData} from "@/lib/ai/types";
type Draft={name:string,data:RecordData,params?:RecordData};
const forecast={serviceDate:"",slot:"dinner",registered:200,menu:[]};
const batch={source:"external",dish:"",qty:1,unit:"meal",diet:"unspecified",allergens:[],locationRef:""};
const request={requested:1,diet:"unspecified",allergenExclusions:[],urgency:"normal",receiveFrom:"",closeAt:"",locationRef:""};
const trip={name:"changeTrip",data:{version:1,reason:""},params:{id:"",action:"cancel"}};
const recovery={name:"changeRecovery",data:{version:1,grams:1},params:{id:"",action:"collect"}};
export const drafts:Record<Role,Draft[]>={
 kitchen:[{name:"forecast",data:forecast},{name:"recordService",data:{input:forecast,actuals:{cooked:0,served:0,unmet:0,leftover:0}}},{name:"createBatch",data:{...batch,source:"kitchen"}},{name:"addEvidence",data:{version:1,locationRef:""},params:{id:""}}],
 donor:[{name:"createBatch",data:batch},{name:"addEvidence",data:{version:1,locationRef:""},params:{id:""}}],
 admin:[trip,{name:"requestRecovery",data:{batchId:"",material:"prepared_food",estimatedGrams:1000}},recovery],
 volunteer:[trip,{name:"updateAvailability",data:{available:true,capacity:1}}],
 shelter:[{name:"createRequest",data:request},{name:"updateRequest",data:{version:1,requested:1},params:{id:""}},{name:"confirmReceipt",data:{allocationId:"",acceptedQty:0}}],
 recovery:[recovery]
};
