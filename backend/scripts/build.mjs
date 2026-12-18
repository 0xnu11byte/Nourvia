import { stripTypeScriptTypes } from "node:module";
import { cp,mkdir,readdir,readFile,writeFile,copyFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const dest=join(root,"dist-lambda");
async function build(from,to) {
  await mkdir(to,{recursive:true});
  for (const e of await readdir(from,{withFileTypes:true})) {
    if (e.isDirectory()) await build(join(from,e.name),join(to,e.name));
    else if (e.name.endsWith(".ts")) {
      const text=stripTypeScriptTypes(await readFile(join(from,e.name),"utf8"),{mode:"strip"})
        .replace(/(from\s+["'])(\.{1,2}\/[^"']+)\.ts(["'])/g,"$1$2.mjs$3");
      await writeFile(join(to,e.name.replace(/\.ts$/,".mjs")),text);
    }
  }
}
await build(join(root,"src"),join(dest,"src"));
for(const name of ["model.json","model.sha256"]) await copyFile(join(root,"src","ml",name),join(dest,"src","ml",name));
await copyFile(join(root,"openapi.json"),join(dest,"openapi.json"));
await writeFile(join(dest,"index.mjs"),'export { handler } from "./src/lambda.mjs";\n');
if (process.argv.includes("--dependencies")) await cp(join(root,"node_modules"),join(dest,"node_modules"),{recursive:true});
console.log("Wrote dist-lambda with index.handler.");
