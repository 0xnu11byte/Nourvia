import { androidFetch } from "./androidFetch";
import type { Role } from "./types";
import {
  routes,
  type Operation,
  type Result,
  type Input,
  type Path,
  checkWeight,
} from "./contracts";
import { photoLimit, validatePhoto } from "./units";
export type Session = {
  role: Role;
  sub: string;
  zone?: string;
  org?: string;
  accessToken: () => Promise<string>;
};
const messages: Record<number, string> = {
  400: "Check required fields and request headers.",
  401: "Sign in again.",
  403: "Access denied for this membership.",
  404: "Record or route unavailable.",
  409: "Conflict. Reload the latest record before a new action.",
  413: "The JSON body exceeds 64,000 bytes.",
  500: "The server could not complete this request.",
};
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code = "",
    message = "",
    readonly requestId = "",
  ) {
    super(
      [
        status || "Network",
        code,
        message || messages[status] || "Request failed.",
        requestId && "Request " + requestId,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
}
async function failure(r: Response) {
  const raw = await r.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(raw) || {};
  } catch {}
  const read = (key: string) =>
    typeof data[key] === "string" ? (data[key] as string) : "";
  return new ApiError(
    r.status,
    read("code"),
    read("message"),
    read("requestId") ||
      r.headers.get("x-amzn-requestid") ||
      r.headers.get("x-amz-request-id") ||
      "",
  );
}
type Attempt = { body: string; url: string; key: string };
export class Client {
  private pending = new Map<string, Promise<unknown>>();
  private retry = new Map<string, Attempt>();
  private uploaded = new WeakMap<File, string>();
  private confirmed = new Set<string>();
  private endpoint: string;
  constructor(
    base: string,
    readonly identity: Session,
    private http: typeof fetch = androidFetch,
  ) {
    const u = new URL(base);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.search ||
      u.hash
    )
      throw Error("Use the HTTPS CloudFormation Endpoint including its stage.");
    this.endpoint = u.href.replace(/\/+$/, "");
  }
  async call<K extends Operation>(
    op: K,
    input: Input<K>,
    path: Path = {},
    collected?: number | null,
  ): Promise<Result<K>> {
    const r = routes[op],
      { role, zone } = this.identity;
    if (!r.roles.includes(role)) throw new ApiError(403, "ROLE");
    if (
      r.path.includes("{id}") &&
      (!path.id?.match(/^[A-Za-z0-9_-]{1,100}$/) ||
        [".", ".."].includes(path.id))
    )
      throw new ApiError(400, "MISSING_ID");
    const parsed = r.input.safeParse(input);
    if (!parsed.success)
      throw new ApiError(
        400,
        "INPUT",
        parsed.error.issues
          .map((x) => x.path.join(".") + " " + x.message)
          .join(" · "),
      );
    const payload = parsed.data as Record<string, unknown> | undefined;
    if (op === "upload" && Number(payload?.sizeBytes) > photoLimit)
      throw new ApiError(400, "PHOTO_LIMIT", "Choose a photo up to 5 MB.");
    const a = path.action;
    if (
      op === "review" &&
      payload?.decision === "APPROVED" &&
      !(
        Date.now() < Date.parse(String(payload.cutoffAt)) &&
        Date.parse(String(payload.cutoffAt)) < Date.parse(String(payload.useBy))
      )
    )
      throw new ApiError(
        400,
        "DEADLINE",
        "Use future UTC deadlines with cutoff before use-by.",
      );
    if (r.path.includes("{action}")) {
      const choices =
        op === "tripAction"
          ? role === "admin"
            ? ["cancel", "delay"]
            : ["accept", "decline", "pickup", "cancel", "delay"]
          : ["accept", "decline", "collect", "process"];
      if (!a || !choices.includes(a)) throw new ApiError(403, "ACTION");
      if (
        (a === "cancel" ||
          a === "delay" ||
          (a === "decline" && op === "recoveryAction")) &&
        !String(payload?.reason ?? "").trim()
      )
        throw new ApiError(400, "REASON", "A reason is required.");
      if (op === "recoveryAction")
        checkWeight(a, payload?.grams as number, collected);
    }
    const allocation = op === "receipt" ? String(payload?.allocationId) : "";
    if (allocation && this.confirmed.has(allocation))
      throw new ApiError(
        409,
        "ALREADY_CONFIRMED",
        "Receipt already confirmed.",
      );
    const url = new URL(
      this.endpoint +
        r.path
          .replace("{id}", () => encodeURIComponent(path.id || ""))
          .replace("{action}", a || ""),
    );
    if (r.zone && zone) url.searchParams.set("zone", zone);
    const write = r.method !== "GET",
      body = write ? JSON.stringify(parsed.data) : "";
    if (new TextEncoder().encode(body).length > 64000) throw new ApiError(413);
    const fingerprint = JSON.stringify([r.method, url.href, body]);
    const prior = this.pending.get(fingerprint);
    if (prior) return prior as Promise<Result<K>>;
    const attempt = this.retry.get(fingerprint) ?? {
      body,
      url: url.href,
      key: write ? crypto.randomUUID() : "",
    };
    const send = async () => {
      const token = await this.identity.accessToken();
      if (!token) throw new ApiError(401);
      const headers: Record<string, string> = {
        Authorization: "Bearer " + token,
      };
      if (write) {
        headers["Content-Type"] = "application/json";
        headers["Idempotency-Key"] = attempt.key;
        this.retry.set(fingerprint, attempt);
      }
      let res: Response;
      try {
        res = await this.http(attempt.url, {
          method: r.method,
          headers,
          body: write ? attempt.body : undefined,
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(30000),
        });
      } catch {
        throw new ApiError(
          0,
          "UNREACHABLE",
          "Check your connection. Resubmit unchanged to reuse this operation key.",
        );
      }
      if (res.status !== r.status) {
        if (
          res.status >= 400 &&
          res.status < 500 &&
          ![408, 429].includes(res.status)
        )
          this.retry.delete(fingerprint);
        throw await failure(res);
      }
      const response = r.output.safeParse(await res.json().catch(() => null));
      if (!response.success)
        throw new ApiError(
          res.status,
          "RESPONSE_SCHEMA",
          "Unexpected " + op + " response. Refresh records before continuing.",
          res.headers.get("x-amzn-requestid") || "",
        );
      if (allocation) {
        if ((response.data as Result<"receipt">).allocationId !== allocation)
          throw new ApiError(409, "RECEIPT_MISMATCH");
        this.confirmed.add(allocation);
      }
      this.retry.delete(fingerprint);
      return response.data as Result<K>;
    };
    const promise = send();
    this.pending.set(fingerprint, promise);
    try {
      return await promise;
    } finally {
      this.pending.delete(fingerprint);
    }
  }
  async nova(path: "/ai/chat"|"/ai/screen"|"/ai/proposals/confirm",input: Record<string,unknown>,id?:string){
    const {replySchema}=await import("./ai/types");
    if(id&&!/^[A-Za-z0-9_-]{1,100}$/.test(id))throw new ApiError(400,"INVALID_ID");
    const url=this.endpoint+(path==="/ai/proposals/confirm"?"/ai/proposals/"+id+"/confirm":path);
    const body=JSON.stringify(input);
    if(new TextEncoder().encode(body).length>64000)throw new ApiError(413);
    const fingerprint=JSON.stringify(["POST",url,body]);
    const prior=this.pending.get(fingerprint);
    if(prior)return replySchema.parse(await prior);
    const attempt=this.retry.get(fingerprint)??{body,url,key:crypto.randomUUID()};
    const send=async()=>{
      const token=await this.identity.accessToken();
      if(!token)throw new ApiError(401);
      this.retry.set(fingerprint,attempt);
      let res:Response;
      try{res=await this.http(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json","Idempotency-Key":attempt.key},body,credentials:"omit",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(30000)})}
      catch{throw new ApiError(0,"UNREACHABLE","NOVA request interrupted. Retry unchanged or use the manual dashboard.")}
      if(res.status!==200){if(res.status>=400&&res.status<500&&![408,429].includes(res.status))this.retry.delete(fingerprint);throw await failure(res)}
      const reply=replySchema.safeParse(await res.json().catch(()=>null));
      if(!reply.success)throw new ApiError(500,"AI_RESPONSE_SCHEMA","Unexpected NOVA response.");
      this.retry.delete(fingerprint);return reply.data;
    }
    const p=send();this.pending.set(fingerprint,p);
    try{return await p}finally{this.pending.delete(fingerprint)}
  }
  async photo(file: File) {
    validatePhoto(file);
    const existing = this.uploaded.get(file);
    if (existing) return existing;
    const { id, putUrl, expiresAt } = await this.call("upload", {
      mime: file.type as Input<"upload">["mime"],
      sizeBytes: file.size,
    });
    if (
      Date.parse(expiresAt) <= Date.now() ||
      new URL(putUrl).protocol !== "https:"
    )
      throw Error("Upload link expired or invalid. Select the photo again.");
    let response: Response;
    try {
      response = await this.http(putUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(60000),
      });
    } catch {
      throw Error("Photo upload interrupted. Retry to request a fresh link.");
    }
    if (!response.ok) {
      const err = await failure(response);
      throw new ApiError(
        response.status,
        "UPLOAD",
        "Photo upload failed or expired. Retry to request a new link.",
        err.requestId,
      );
    }
    this.uploaded.set(file, id);
    return id;
  }
}
