import {z} from "zod";
export type RecordData=Record<string,unknown>;
const record=z.record(z.string(),z.unknown());
const proposal=z.object({id:z.string(),operation:z.string(),data:record,params:record,expiresAt:z.string()});
export const replySchema=z.object({intent:z.string(),message:z.string(),source:z.enum(["backend","backend_planner","model_observation","mock_provider","demo"]),selectedId:z.string().optional(),id:z.string().optional(),card:z.object({kind:z.string(),data:record}).optional(),proposal:proposal.optional()});
export type Reply=z.infer<typeof replySchema>;
export type Chat={message:string;selectedId?:string;priorIntent?:string;operation?:string;draft?:RecordData;params?:RecordData;reason?:string;serviceDate?:string};
export type Agent={chat:(input:Chat)=>Promise<Reply>;confirm:(id:string)=>Promise<Reply>;screen?:(file:File)=>Promise<Reply>;screenBatch?:(id:string)=>Promise<Reply>;applyDish?:(dish:string)=>void};
