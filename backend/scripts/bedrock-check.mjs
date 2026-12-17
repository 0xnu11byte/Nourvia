// Explicit, billable connectivity check. Uses your standard AWS SDK credential chain.
import {readFile} from "node:fs/promises";
import {inference} from "../src/ai/provider.ts";
import {sanitizeImage,cleanObservation} from "../src/ai/screening.ts";
import {specialistPrompts} from "../src/ai/prompts.ts";
if(process.env.NOURVIA_AI_MODE!=="bedrock"||process.env.NOURVIA_BEDROCK_CHECK!=="yes")throw Error("Set NOURVIA_AI_MODE=bedrock and NOURVIA_BEDROCK_CHECK=yes to opt into a paid request.");
const path=process.argv[2];
const result=path?cleanObservation(await inference(specialistPrompts.screening,{task:"Describe visible features only."},sanitizeImage(await readFile(path)))):await inference('Return JSON only: {"connected":true}',{test:"NOVA connectivity"});
console.log(JSON.stringify(result,null,2));
