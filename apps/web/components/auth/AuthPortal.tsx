"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowLeft,
  ChefHat,
  HandHeart,
  House,
  Truck,
  Recycle,
  Eye,
  EyeOff,
  MailCheck,
  ShieldCheck,
  KeyRound,
  LoaderCircle,
} from "lucide-react";
import {
  AuthGateway,
  partnerRoles,
  type AuthOutcome,
  type Challenge,
  type AuthSession,
  type Config,
  type Registration,
} from "@/lib/cognito";
import { Logo } from "../shared";

const partnerNames: Record<(typeof partnerRoles)[number], string> = {
  donor: "Food donor",
  kitchen: "Kitchen",
  shelter: "Shelter",
  volunteer: "Volunteer",
  recovery: "Recovery partner",
};
const partnerIcons = {
  donor: HandHeart,
  kitchen: ChefHat,
  shelter: House,
  volunteer: Truck,
  recovery: Recycle,
};
type Step =
  | { kind: "login" }
  | { kind: "register" }
  | { kind: "verify"; id: string; email: string }
  | { kind: "challenge"; data: Omit<Challenge, "response"> };
function Password({
  name = "password",
  label = "Password",
  autoComplete = "current-password",
  min = 1,
}: {
  name?: string;
  label?: string;
  autoComplete?: string;
  min?: number;
}) {
  const [visible, show] = useState(false);
  const id = useId();
  return (
    <div className="auth-label">
      <label htmlFor={id}>{label}</label>
      <span className="auth-password">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={min}
          maxLength={256}
          required
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </span>
    </div>
  );
}
export default function AuthPortal({
  config,
  initialRegistration = false,
  notice = "",
  onAuthenticated,
}: {
  config?: Config;
  initialRegistration?: boolean;
  notice?: string;
  onAuthenticated?: (session: AuthSession) => void;
}) {
  const preview = config?.mode !== "api";
  const [step, setStep] = useState<Step>({
      kind: initialRegistration ? "register" : "login",
    }),
    [error, setError] = useState(notice),
    [busy, setBusy] = useState(false),
    [role, setRole] = useState<Registration["role"]>("donor");
  const locked = useRef(false);
  const mounted = useRef(true);
  // The parent unmounts this portal on routing; never deliver a session after abandonment.
  // Each submission is scoped to this mounted component.
  const version = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const change = (next: Step) => {
    version.current++;
    setError("");
    setStep(next);
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview || locked.current) return;
    const d = new FormData(e.currentTarget),
      v = version.current;
    const str = (name: string) => String(d.get(name) ?? "");
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const api = new AuthGateway(config!);
      let result: AuthOutcome;
      if (step.kind === "register") {
        const email = str("email").trim();
        const password = str("password");
        if (password !== str("confirmPassword"))
          throw Error("Passwords do not match.");
        const registration = await api.register({
          email,
          password,
          role,
          organizationName: str("organizationName").trim(),
        });
        if (mounted.current && v === version.current)
          change({ kind: "verify", id: registration.registrationId, email });
        return;
      }
      if (step.kind === "login")
        result = await api.login(str("username").trim(), str("password"));
      else if (step.kind === "verify")
        result = await api.confirm(step.id, str("code"), str("password"));
      else
        result = await api.challenge({
          ...step.data,
          response: str("response"),
        });
      if (!mounted.current || version.current !== v) {
        if (result.kind === "authenticated") result.session.clear();
        return;
      }
      if (result.kind === "challenge")
        change({ kind: "challenge", data: result.challenge });
      else if (onAuthenticated) onAuthenticated(result.session);
      else result.session.clear();
    } catch (e) {
      if (mounted.current && v === version.current)
        setError(e instanceof Error ? e.message : "Authentication failed.");
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const registration = step.kind === "register",
    verify = step.kind === "verify",
    challenge = step.kind === "challenge";
  const newPassword =
    challenge && step.data.challengeName === "NEW_PASSWORD_REQUIRED";
  const title = registration
    ? "Join the network."
    : verify
      ? "Verify your email."
      : challenge
        ? newPassword
          ? "Set your new password."
          : "Verify your sign-in."
        : "Welcome back.";
  const hint = registration
    ? "Create a partner account to start coordinating food recovery."
    : verify
      ? "Enter the six-digit code sent to your registered email."
      : challenge
        ? newPassword
          ? "Your temporary password must be changed before you enter your workspace."
          : "Enter the code from your configured authenticator."
        : "Sign in with your registered email or invited username.";
  return (
    <main className="auth-page">
      <div className="auth-wrap">
        <aside className="auth-art">
          <Logo />
          <div className="auth-art-copy">
            <div className="auth-icon">
              <HandHeart size={30} />
            </div>
            <h2>
              Good food.
              <br /> Better futures.
            </h2>
            <p>
              Connect kitchens, donors, shelters, volunteers and recovery
              partners in one coordinated network.
            </p>
          </div>
          <div className="auth-art-footer">
            <ShieldCheck size={19} /> Role-scoped partner workspaces
          </div>
        </aside>
        <section className="auth-main" aria-labelledby="auth-title">
          <header className="auth-top">
            <Link href="/" className="auth-home">
              <ArrowLeft size={16} /> Home
            </Link>
            {preview && (
              <Link href="/signin/" className="auth-demo-link">
                Explore demo <ArrowRight size={15} />
              </Link>
            )}
          </header>
          <div className="auth-content">
            {preview && (
              <p className="auth-preview">
                Preview only · Live registration and sign-in require an API
                Endpoint.
              </p>
            )}
            {step.kind === "login" || registration ? (
              <nav className="auth-switch" aria-label="Account access">
                <Link
                  aria-current={registration ? undefined : "page"}
                  href="/partner-access/"
                  onClick={() => change({ kind: "login" })}
                >
                  Sign in
                </Link>
                <Link
                  aria-current={registration ? "page" : undefined}
                  href="/register/"
                  onClick={() => change({ kind: "register" })}
                >
                  Create account
                </Link>
              </nav>
            ) : (
              <div className="auth-step-icon">
                {verify ? <MailCheck size={26} /> : <KeyRound size={26} />}
              </div>
            )}
            <h1 id="auth-title">{title}</h1>
            <p className="auth-hint">{hint}</p>
            {verify && <p className="auth-recipient">{step.email}</p>}
            <form
              key={step.kind + (challenge ? step.data.challengeName : "")}
              onSubmit={submit}
              className="auth-form"
            >
              <fieldset disabled={busy}>
                {step.kind === "login" && (
                  <>
                    <label className="auth-label">
                      Username or email
                      <input
                        name="username"
                        autoComplete="username"
                        maxLength={254}
                        placeholder="you@example.org"
                        required
                      />
                    </label>
                    <Password />
                  </>
                )}
                {registration && (
                  <>
                    <label className="auth-label">
                      Organization name
                      <input
                        name="organizationName"
                        autoComplete="organization"
                        maxLength={120}
                        required
                        placeholder="Your organization"
                      />
                    </label>
                    <label className="auth-label">
                      Email address
                      <input
                        type="email"
                        name="email"
                        autoComplete="email"
                        maxLength={254}
                        required
                        placeholder="you@example.org"
                      />
                    </label>
                    <fieldset className="auth-roles">
                      <legend>Partner role</legend>
                      <div>
                        {partnerRoles.map((r) => {
                          const Icon = partnerIcons[r];
                          return (
                            <label
                              className={role === r ? "selected" : ""}
                              key={r}
                            >
                              <input
                                type="radio"
                                name="role"
                                value={r}
                                checked={role === r}
                                onChange={() => setRole(r)}
                              />
                              <Icon size={19} />
                              <span>{partnerNames[r]}</span>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                    <Password autoComplete="new-password" min={14} />
                    <small className="auth-help">
                      Use at least 14 characters and meet the organization’s
                      password requirements.
                    </small>
                    <Password
                      name="confirmPassword"
                      label="Confirm password"
                      autoComplete="new-password"
                      min={14}
                    />
                    <p className="auth-help">
                      Email verification creates an unverified partner
                      organization. An operator may still need to verify your
                      organization and configure its service locations or
                      capacity.
                    </p>
                  </>
                )}
                {verify && (
                  <>
                    <label className="auth-label">
                      Verification code
                      <input
                        name="code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        minLength={6}
                        placeholder="000000"
                        className="auth-code"
                        required
                      />
                    </label>
                    <Password label="Registration password" />
                    <p className="auth-help">
                      Use the password chosen during registration. If the code
                      expires, contact your Nourvia operator; this API has no
                      resend endpoint.
                    </p>
                  </>
                )}
                {challenge &&
                  (newPassword ? (
                    <Password
                      name="response"
                      label="New password"
                      autoComplete="new-password"
                    />
                  ) : (
                    <label className="auth-label">
                      Authenticator code
                      <input
                        name="response"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        minLength={6}
                        maxLength={6}
                        placeholder="000000"
                        className="auth-code"
                        required
                      />
                    </label>
                  ))}
              </fieldset>
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="auth-submit"
                type="submit"
                disabled={busy || preview}
              >
                {busy ? (
                  <>
                    <LoaderCircle size={19} className="auth-spin" /> Working…
                  </>
                ) : (
                  <>
                    {registration
                      ? "Send verification code"
                      : verify
                        ? "Verify and sign in"
                        : challenge
                          ? "Continue securely"
                          : "Sign in"}{" "}
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
              {(verify || challenge) && (
                <button
                  className="auth-back"
                  type="button"
                  disabled={busy}
                  onClick={() => change({ kind: "login" })}
                >
                  Back to sign in
                </button>
              )}
            </form>
            <footer className="auth-footer">
              <ShieldCheck size={16} />{" "}
              {preview
                ? "Demo data is separate from real accounts."
                : "Your workspace is assigned by your authenticated membership."}
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}
