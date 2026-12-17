import { api } from "./http.ts";
import { SqliteRepository } from "./db/sqlite.ts";
import { dynamoFromEnvironment } from "./db/dynamo.ts";

const driver=process.env.NOURVIA_STORE??"sqlite";
if (driver!=="sqlite" && driver!=="dynamodb") throw new Error("NOURVIA_STORE must be sqlite or dynamodb.");
const repository=driver==="dynamodb" ? await dynamoFromEnvironment() :
  new SqliteRepository(process.env.NOURVIA_DEMO_DB??"nourvia-demo-ts.sqlite3");
const port=Number(process.env.PORT??"8000");
if (!Number.isInteger(port) || port<1 || port>65535) throw new Error("PORT must be a valid TCP port.");
const server=api(repository);
server.listen(port,"127.0.0.1",()=>console.log(`Nourvia demo API on http://127.0.0.1:${port} using ${driver}`));
for (const signal of ["SIGINT","SIGTERM"] as const) process.on(signal,()=>server.close(()=>repository.close?.()));
