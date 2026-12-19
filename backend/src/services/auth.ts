import type { Ledger } from "../db/ledger.ts";
import { current, DomainError, hash, requireState as check, uid } from "../models/model.ts";
import type { Row } from "../models/model.ts";

type Challenge = "NEW_PASSWORD_REQUIRED" | "SOFTWARE_TOKEN_MFA";
export type LoginResponse = {
  accessToken?: string;
  idToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  tokenType?: string;
  challengeName?: string;
  session?: string;
  username?: string;
  role?: string;
  organization?: string;
  zone?: string;
};
export interface AuthProvider {
  login(username: string, password: string): Promise<LoginResponse>;
  challenge(username: string, session: string, name: Challenge, answer: string): Promise<LoginResponse>;
  signUp(username: string, email: string, password: string): Promise<string>;
  confirm(username: string, code: string): Promise<void>;
  user(accessToken: string): Promise<{ sub?: string; email?: string; emailVerified: boolean }>;
  assignGroup(username: string, role: string): Promise<void>;
}

const partnerRoles = ["donor", "kitchen", "shelter", "volunteer", "recovery"];

const registrationKey = (id: string) => `SIGNUP#${id}`;
const emailKey = (email: string) => `SIGNUP_EMAIL#${hash(email)}`;

export async function register(ledger: Ledger, auth: AuthProvider, zone: string, input: {
  email: string; password: string; role: string; organizationName: string;
}) {
  check(partnerRoles.includes(input.role), "Choose a partner role.", 400, "validation_error");
  const email = input.email.toLowerCase();
  check(!(await ledger.get(emailKey(email))), "An account is already registered for this email.");
  const id = uid();
  const username = `nv-${id}`;
  const sub = await auth.signUp(username, email, input.password);
  const now = current();
  const purgeAt = Math.floor(Date.parse(now) / 1000) + 86400;
  await ledger.commit([{ row: { PK: registrationKey(id), SK: "META", entity: "Signup", version: 1,
    sub, username, email, zone, role: input.role, organizationName: input.organizationName.trim(), createdAt: now, purgeAt } }]);
  return { registrationId: id, status: "confirmation_required" };
}

export async function signIn(ledger: Ledger, auth: AuthProvider, username: string, password: string) {
  const account = username.includes("@") ? await ledger.get(emailKey(username.toLowerCase())) : undefined;
  const tokens = await auth.login(account?.username ?? username, password);
  return sessionWithMembership(ledger, auth, tokens);
}

const noMembership = () =>
  new DomainError(403, "forbidden", "This account has no active Nourvia membership.");

export async function sessionWithMembership(ledger: Ledger, auth: AuthProvider, tokens: LoginResponse) {
  if (!tokens.accessToken) return tokens;
  const user = await auth.user(tokens.accessToken);
  const membership = user.sub ? await ledger.get(`USER#${user.sub}`, "MEMBERSHIP") : undefined;
  if (!membership?.active) throw noMembership();
  const org = await ledger.get(`ORG#${membership.org}`);
  if (!(org?.active && org.zone === membership.zone)) throw noMembership();
  return { ...tokens, role: membership.role, organization: membership.org, zone: membership.zone };
}

export async function confirmRegistration(ledger: Ledger, auth: AuthProvider, id: string, code: string, password: string) {
  const pending = await ledger.get(registrationKey(id));
  check(pending && (pending.completed || pending.purgeAt > Date.now() / 1000),
    "This registration is unavailable or has expired.", 404, "not_found");
  // Reject a bad role before any organization, membership or email records are written.
  check(partnerRoles.includes(pending.role), "This registration has an invalid partner role.", 403, "forbidden");

  if (!pending.completed) {
    await auth.confirm(pending.username, code);
    const initial = await auth.login(pending.username, password);
    check(initial.accessToken, "Finish this account’s Cognito challenge before completing registration.", 401, "unauthorized");
    const user = await auth.user(initial.accessToken);
    check(user.emailVerified && user.sub === pending.sub && user.email?.toLowerCase() === pending.email,
      "The verified Cognito account does not match this registration.", 403, "forbidden");

    const org = `partner-${id}`;
    const now = current();
    const base = { SK: "META", version: 1, org, zone: pending.zone, createdAt: now, updatedAt: now };
    const organization: Row = { ...base, PK: `ORG#${org}`, entity: "Organization", id: org,
      name: pending.organizationName, kind: pending.role, active: true, verified: false,
      G1PK: `ZONE#${pending.zone}#Organization`, G1SK: `${now}#${org}` };
    const membership: Row = { ...base, PK: `USER#${pending.sub}`, SK: "MEMBERSHIP",
      entity: "Membership", sub: pending.sub, role: pending.role, active: true };
    const account: Row = { ...base, PK: emailKey(pending.email), entity: "SignupEmail", username: pending.username };
    try {
      await ledger.commit([
        { row: organization }, { row: membership }, { row: account },
        { row: { ...pending, version: pending.version + 1, completed: true, email: undefined, purgeAt: undefined, updatedAt: now }, expect: pending.version },
      ]);
    } catch (error) {
      if (!(error instanceof DomainError && error.status === 409)) throw error;
      const completed = await ledger.get(registrationKey(id));
      check(completed?.completed, "An account is already registered for this email.");
    }
  } else {
    // A completed registration can be retried only with the account password.
    const retry = await auth.login(pending.username, password);
    if (!retry.accessToken) return retry;
  }

  await auth.assignGroup(pending.username, pending.role);
  // Issue fresh tokens so the Cognito group is present on the first authenticated request.
  return sessionWithMembership(ledger, auth, await auth.login(pending.username, password));
}

export async function awsAuth(pool: string, clientId: string): Promise<AuthProvider> {
  const sdk = await import("@aws-sdk/client-cognito-identity-provider");
  const client = new sdk.CognitoIdentityProviderClient({});
  const UserPoolId = pool;
  const ClientId = clientId;

  async function authenticate(call: () => Promise<{
    AuthenticationResult?: { AccessToken?: string; IdToken?: string; RefreshToken?: string; ExpiresIn?: number; TokenType?: string };
    ChallengeName?: string;
    ChallengeParameters?: Record<string, string>;
    Session?: string;
  }>, username: string): Promise<LoginResponse> {
    try {
      const result = await call();
      const tokens = result.AuthenticationResult;
      if (tokens?.AccessToken) {
        return { accessToken: tokens.AccessToken,
          ...(tokens.IdToken ? { idToken: tokens.IdToken } : {}),
          ...(tokens.RefreshToken ? { refreshToken: tokens.RefreshToken } : {}),
          ...(tokens.ExpiresIn !== undefined ? { expiresIn: tokens.ExpiresIn } : {}),
          ...(tokens.TokenType ? { tokenType: tokens.TokenType } : {}) };
      }
      if (result.ChallengeName && result.Session) {
        return { challengeName: result.ChallengeName, session: result.Session,
          username: result.ChallengeParameters?.USER_ID_FOR_SRP ?? username };
      }
      throw new Error("Cognito did not return an authentication result or challenge.");
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      if (["NotAuthorizedException", "UserNotFoundException", "UserNotConfirmedException", "PasswordResetRequiredException"].includes(name)) {
        throw new DomainError(401, "unauthorized", "Sign-in could not be completed.");
      }
      if (["InvalidPasswordException", "InvalidParameterException", "CodeMismatchException", "ExpiredCodeException", "PasswordHistoryPolicyViolationException"].includes(name)) {
        throw new DomainError(400, "validation_error", "Cognito did not accept the sign-in response.");
      }
      if (["TooManyRequestsException", "LimitExceededException"].includes(name)) {
        throw new DomainError(429, "rate_limited", "Too many sign-in attempts. Try again later.");
      }
      throw error;
    }
  }

  return {
    login(username, password) {
      return authenticate(() => client.send(new sdk.InitiateAuthCommand({ ClientId, AuthFlow: "USER_PASSWORD_AUTH",
        AuthParameters: { USERNAME: username, PASSWORD: password } })), username);
    },
    challenge(username, Session, ChallengeName, answer) {
      const key = ChallengeName === "NEW_PASSWORD_REQUIRED" ? "NEW_PASSWORD" : "SOFTWARE_TOKEN_MFA_CODE";
      return authenticate(() => client.send(new sdk.RespondToAuthChallengeCommand({ ClientId, ChallengeName, Session,
        ChallengeResponses: { USERNAME: username, [key]: answer } })), username);
    },
    async signUp(Username, email, Password) {
      try {
        const response = await client.send(new sdk.SignUpCommand({ ClientId, Username, Password,
          UserAttributes: [{ Name: "email", Value: email }] }));
        if (!response.UserSub) throw new Error("Cognito did not return a user identifier.");
        return response.UserSub;
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        if (["InvalidPasswordException", "InvalidParameterException"].includes(name)) {
          throw new DomainError(400, "validation_error", "Cognito did not accept the email or password.");
        }
        if (["TooManyRequestsException", "LimitExceededException"].includes(name)) {
          throw new DomainError(429, "rate_limited", "Too many registration attempts. Try again later.");
        }
        throw error;
      }
    },
    async confirm(Username, ConfirmationCode) {
      try {
        await client.send(new sdk.ConfirmSignUpCommand({ ClientId, Username, ConfirmationCode }));
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        // Cognito rejects confirmation of an already confirmed account. A retry still has to
        // authenticate and match the reserved subject and verified email before granting access.
        if (name === "NotAuthorizedException") return;
        if (["CodeMismatchException", "ExpiredCodeException", "InvalidParameterException"].includes(name)) {
          throw new DomainError(400, "validation_error", "The email confirmation code is invalid or has expired.");
        }
        if (["TooManyRequestsException", "LimitExceededException"].includes(name)) {
          throw new DomainError(429, "rate_limited", "Too many confirmation attempts. Try again later.");
        }
        throw error;
      }
    },
    async user(AccessToken) {
      const result = await client.send(new sdk.GetUserCommand({ AccessToken }));
      const attributes = Object.fromEntries((result.UserAttributes ?? []).map(({ Name, Value }) => [Name, Value]));
      return { sub: attributes.sub, email: attributes.email, emailVerified: attributes.email_verified === "true" };
    },
    async assignGroup(Username, GroupName) {
      await client.send(new sdk.AdminAddUserToGroupCommand({ UserPoolId, Username, GroupName }));
    },
  };
}
