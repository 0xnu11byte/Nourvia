import { Amplify } from "aws-amplify";
import { signIn, signOut, fetchAuthSession } from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { sharedInMemoryStorage } from "aws-amplify/utils";
import { Client, ApiError } from "./transport";
import { roles } from "./fixtures";
export type Config = {
  mode: "api" | "mock";
  apiUrl: string;
  userPoolId: string;
  userPoolClientId: string;
  region: string;
  novaEnabled?:boolean;
  zoneClaim?: string;
  orgClaim?: string;
};
export async function connect(
  config: Config,
  username: string,
  password: string,
) {
  const { userPoolId, userPoolClientId, apiUrl } = config;
  if (config.mode !== "api" || !userPoolId || !userPoolClientId || !apiUrl)
    throw Error("Configure the public Cognito pool, app client and Endpoint.");
  if (config.region && !userPoolId.startsWith(config.region + "_"))
    throw Error("Pool and region do not match.");
  Amplify.configure({ Auth: { Cognito: { userPoolId, userPoolClientId } } });
  cognitoUserPoolsTokenProvider.setKeyValueStorage(sharedInMemoryStorage);
  if ((await fetchAuthSession()).tokens) await signOut();
  const result = await signIn({ username, password });
  if (!result.isSignedIn)
    throw Error(
      "Additional Cognito step required: " + result.nextStep.signInStep,
    );
  try {
    const payload = (await fetchAuthSession()).tokens?.accessToken.payload;
    const groups = payload?.["cognito:groups"],
      sub = payload?.sub;
    const memberships = roles.filter(
      (r) => Array.isArray(groups) && groups.includes(r),
    );
    if (!sub || memberships.length !== 1)
      throw new ApiError(
        403,
        "MEMBERSHIP",
        "An unambiguous Nourvia group is required.",
      );
    const role = memberships[0];
    const claim = (name?: string) =>
      name && typeof payload[name] === "string"
        ? String(payload[name])
        : undefined;
    const zone = claim(config.zoneClaim),
      org = claim(config.orgClaim);
    if (config.zoneClaim && !zone) throw new ApiError(403, "MISSING_AREA");
    const client = new Client(apiUrl, {
      role,
      sub,
      zone,
      org,
      async accessToken() {
        const token = (await fetchAuthSession()).tokens?.accessToken;
        if (
          !token ||
          token.payload.token_use !== "access" ||
          token.payload.sub !== sub ||
          (config.zoneClaim && token.payload[config.zoneClaim] !== zone) ||
          (config.orgClaim && token.payload[config.orgClaim] !== org) ||
          roles.filter(
            (r) =>
              Array.isArray(token.payload["cognito:groups"]) &&
              token.payload["cognito:groups"].includes(r),
          ).length !== 1 ||
          !Array.isArray(token.payload["cognito:groups"]) ||
          !token.payload["cognito:groups"].includes(role)
        )
          throw new ApiError(401);
        return token.toString();
      },
    });
    if (!(await client.call("health", undefined)).authenticated)
      throw new ApiError(401);
    return client;
  } catch (e) {
    await signOut();
    throw e;
  }
}
export { signOut };
