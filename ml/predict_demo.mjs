import {predictDemo} from "../backend/src/ml/predict.ts";
const input={serviceDate:process.argv[2]||"2026-02-01",slot:"dinner",registered:Number(process.argv[3]||200),menu:["rice","dal"],weather:process.argv[4]||"clear"};
const history=[170,172,168].map(served=>({input:{registered:200},actuals:{served,unmet:0}}));
console.log(JSON.stringify(predictDemo(input,history),null,2));
