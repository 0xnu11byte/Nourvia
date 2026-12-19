import { androidFetch } from "./androidFetch";
// The public authentication API is the only browser sign-in transport.
// Tokens stay in a revocable in-memory closure. Authorization is enforced
// by API Gateway and the backend membership check, not browser JWT decoding.
import { z } from "zod";
import { Client, ApiError } from "./transport";

export type Config = {
  mode: "api" | "mock";
  apiUrl: string;
  userPoolId?: string;
  userPoolClientId?: string;
  region?: string;
  novaEnabled?: boolean;
  zoneClaim?: string;
  orgClaim?: string;
};

export const partnerRoles = [
  "donor",
  "kitchen",
  "shelter",
  "volunteer",
  "recovery",
] as const;
const allRoles = ["admin", ...partnerRoles] as const;
const text = (max: number) => z.string().min(1).max(max);
const registrationId = z
  .string()
  .regex(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
export const loginInput = z.strictObject({
  username: text(254),
  password: text(256),
});
export const registerInput = z.strictObject({
  email: text(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
  password: z.string().min(14).max(256),
  role: z.enum(partnerRoles),
  organizationName: text(120).regex(/\S/),
});
export const confirmationInput = z.strictObject({
  registrationId,
  code: z.string().regex(/^[0-9]{6}$/),
  password: text(256),
});
export const challengeInput = z.strictObject({
  username: text(128),
  session: text(2048),
  challengeName: z.enum(["NEW_PASSWORD_REQUIRED", "SOFTWARE_TOKEN_MFA"]),
  response: text(256),
});
const registrationResponse = z.strictObject({
  registrationId,
  status: z.literal("confirmation_required"),
});
export const loginResponse = z.strictObject({
  accessToken: text(16384).optional(),
  idToken: text(16384).optional(),
  refreshToken: text(16384).optional(),
  expiresIn: z.number().int().min(0).optional(),
  tokenType: text(32).optional(),
  challengeName: text(64).optional(),
  session: text(2048).optional(),
  username: text(128).optional(),
  role: z.enum(allRoles).optional(),
  organization: text(80).optional(),
  zone: text(80).optional(),
});
export type Challenge = z.infer<typeof challengeInput>;
export type Registration = z.infer<typeof registerInput>;
export type AuthSession = {
  client: Client;
  expiresAt: number;
  clear: () => void;
};
export type AuthOutcome =
  | { kind: "authenticated"; session: AuthSession }
  | { kind: "challenge"; challenge: Omit<Challenge, "response"> };

const endpoint = (config: Config) => {
  if (config.mode !== "api" || !config.apiUrl)
    throw new ApiError(
      0,
      "CONFIGURATION",
      "A live API Endpoint is required. Demo mode never creates accounts.",
    );
  const u = new URL(config.apiUrl);
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash)
    throw new ApiError(
      0,
      "CONFIGURATION",
      "Use the HTTPS API Endpoint, including its stage.",
    );
  return u.href.replace(/\/+$/, "");
};
function parseClaims(token: string): Record<string, unknown> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) throw Error();
    const base = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(
      new TextDecoder().decode(
        Uint8Array.from(atob(base), (c) => c.charCodeAt(0)),
      ),
    );
    if (!decoded || typeof decoded !== "object" || Array.isArray(decoded))
      throw Error();
    return decoded;
  } catch {
    throw new ApiError(
      401,
      "TOKEN_FORMAT",
      "Authentication did not return a Cognito access token.",
    );
  }
}
export class AuthGateway {
  private base: string;
  constructor(
    private config: Config,
    private http: typeof fetch = androidFetch,
  ) {
    this.base = endpoint(config);
  }
  private async request<I, O>(
    path: string,
    status: number,
    inputSchema: z.ZodType<I>,
    outputSchema: z.ZodType<O>,
    input: unknown,
  ): Promise<O> {
    const data = inputSchema.safeParse(input);
    if (!data.success)
      throw new ApiError(
        400,
        "AUTH_INPUT",
        "Check the required authentication fields.",
      );
    let res: Response;
    try {
      res = await this.http(this.base + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data.data),
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new ApiError(
        0,
        "UNREACHABLE",
        "Unable to reach partner authentication. Check your connection and try again.",
      );
    }
    const body: unknown = await res.json().catch(() => null);
    if (res.status !== status) {
      const x =
        body && typeof body === "object"
          ? (body as Record<string, unknown>)
          : {};
      throw new ApiError(
        res.status,
        typeof x.code === "string" ? x.code : "AUTH_REQUEST",
        typeof x.message === "string"
          ? x.message
          : "Authentication request could not be completed.",
        typeof x.requestId === "string" ? x.requestId : "",
      );
    }
    const parsed = outputSchema.safeParse(body);
    if (!parsed.success)
      throw new ApiError(
        502,
        "AUTH_RESPONSE",
        "The authentication service returned an unexpected response.",
      );
    return parsed.data;
  }
  async login(username: string, password: string) {
    return this.complete(
      await this.request("/auth/login", 200, loginInput, loginResponse, {
        username,
        password,
      }),
    );
  }
  async register(data: Registration) {
    return this.request(
      "/auth/register",
      201,
      registerInput,
      registrationResponse,
      data,
    );
  }
  async confirm(id: string, code: string, password: string) {
    return this.complete(
      await this.request(
        "/auth/register/confirm",
        200,
        confirmationInput,
        loginResponse,
        { registrationId: id, code, password },
      ),
    );
  }
  async challenge(data: Challenge) {
    return this.complete(
      await this.request(
        "/auth/challenge",
        200,
        challengeInput,
        loginResponse,
        data,
      ),
    );
  }
  private async complete(
    result: z.infer<typeof loginResponse>,
  ): Promise<AuthOutcome> {
    if (result.challengeName) {
      const next = challengeInput
        .omit({ response: true })
        .safeParse({
          username: result.username,
          session: result.session,
          challengeName: result.challengeName,
        });
      if (!next.success || result.accessToken)
        throw new ApiError(
          401,
          "AUTH_CHALLENGE",
          "This authentication challenge is unsupported or incomplete. Sign in again.",
        );
      return { kind: "challenge", challenge: next.data };
    }
    const { accessToken, role, organization, zone } = result;
    if (!accessToken || !role || !organization || !zone)
      throw new ApiError(
        403,
        "MEMBERSHIP",
        "The authentication service did not return an active partner membership.",
      );
    if (result.tokenType && result.tokenType.toLowerCase() !== "bearer")
      throw new ApiError(
        401,
        "TOKEN_TYPE",
        "A bearer access token is required.",
      );
    const claims = parseClaims(accessToken);
    const group = Array.isArray(claims["cognito:groups"])
      ? claims["cognito:groups"]
      : [];
    if (
      claims.token_use !== "access" ||
      typeof claims.sub !== "string" ||
      !claims.sub ||
      !group.includes(role)
    )
      throw new ApiError(
        403,
        "MEMBERSHIP",
        "The access token does not match the assigned role.",
      );
    if (this.config.zoneClaim && claims[this.config.zoneClaim] !== zone)
      throw new ApiError(
        403,
        "MEMBERSHIP",
        "The service area does not match the assigned membership.",
      );
    if (this.config.orgClaim && claims[this.config.orgClaim] !== organization)
      throw new ApiError(
        403,
        "MEMBERSHIP",
        "The organization does not match the assigned membership.",
      );
    if (typeof claims.exp !== "number" || !Number.isFinite(claims.exp))
      throw new ApiError(
        401,
        "TOKEN_EXPIRY",
        "The access token has no valid expiry.",
      );
    const expiresAt = Math.min(
      claims.exp * 1000,
      result.expiresIn === undefined
        ? Infinity
        : Date.now() + result.expiresIn * 1000,
    );
    if (expiresAt <= Date.now())
      throw new ApiError(401, "TOKEN_EXPIRED", "Sign in again.");
    let token: string | undefined = accessToken;
    const clear = () => {
      token = undefined;
    };
    const client = new Client(
      this.base,
      {
        role,
        sub: claims.sub,
        zone,
        org: organization,
        async accessToken() {
          if (!token || Date.now() >= expiresAt) {
            clear();
            throw new ApiError(
              401,
              "SESSION_EXPIRED",
              "Your session expired. Sign in again.",
            );
          }
          return token;
        },
      },
      this.http,
    );
    try {
      const health = await client.call("health", undefined);
      if (!health.authenticated)
        throw new ApiError(
          401,
          "UNVERIFIED_SESSION",
          "Unable to verify your authenticated session.",
        );
      return { kind: "authenticated", session: { client, expiresAt, clear } };
    } catch (e) {
      clear();
      throw e;
    }
  }
}
