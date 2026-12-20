import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type {
  ActionFunction,
  LoaderFunction,
  V2_MetaFunction,
} from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import {
  Form,
  useActionData,
  useNavigation,
  useSearchParams,
} from "@remix-run/react";
import { FiAlertCircle, FiEye, FiEyeOff, FiLoader } from "react-icons/fi";
import { getUserSession } from "@app/session-storage";
import {
  getApiForRequest,
  getSetCookieFromApi,
} from "@app/lib/regista-session.server";
import { workspaceHome } from "@app/lib/workspace-home";
import { isWorkspaceApiError } from "@shared/contracts";

export const meta: V2_MetaFunction = () => [{ title: "Regista · Sign in" }];

type FieldErrors = {
  email?: string;
  password?: string;
  name?: string;
};

type ActionData = {
  error?: string;
  fieldErrors?: FieldErrors;
  values?: {
    email?: string;
    name?: string;
  };
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeRedirect(
  raw: string | null,
  fallback = workspaceHome()
): string {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.includes("\\") ||
    raw.startsWith("/sign-in") ||
    raw.startsWith("/login")
  ) {
    return fallback;
  }
  return raw;
}

export const loader: LoaderFunction = async ({ request }) => {
  const { api } = await getApiForRequest(request);
  const session = await api.getSession();
  if (session) {
    const url = new URL(request.url);
    const fallback = workspaceHome(session.workspace.key);
    return redirect(sanitizeRedirect(url.searchParams.get("redirectTo"), fallback));
  }
  return json({});
};

export const action: ActionFunction = async ({ request }) => {
  const formData = await request.formData();
  const intent = String(formData.get("_intent") || "signIn");
  const rawRedirect = formData.get("redirectTo");
  const redirectParam = typeof rawRedirect === "string" ? rawRedirect : null;

  if (intent === "acceptInvite") {
    const url = new URL(request.url);
    const token = String(formData.get("token") || "").trim();
    const name = String(formData.get("name") || "").trim();
    const password = String(formData.get("password") || "");

    const fieldErrors: FieldErrors = {};
    if (!name) {
      fieldErrors.name = "Enter your full name.";
    }
    if (password.length < 8) {
      fieldErrors.password = "Password must be at least 8 characters.";
    }
    if (Object.keys(fieldErrors).length > 0) {
      return json<ActionData>(
        { fieldErrors, values: { name } },
        { status: 400 }
      );
    }

    const cookie = request.headers.get("Cookie");
    const res = await fetch(`${url.origin}/api/v1/auth/accept-invite`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify({ token, name, password }),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      return json<ActionData>(
        {
          error:
            payload?.error?.message ||
            "Unable to accept this invitation. Please verify the link and try again.",
          values: { name },
        },
        { status: res.status }
      );
    }
    const workspaceKey = payload?.data?.workspace?.key;
    const fallback = workspaceHome(workspaceKey);
    const setCookie = res.headers.get("set-cookie");
    return redirect(sanitizeRedirect(redirectParam, fallback), {
      ...(setCookie ? { headers: { "Set-Cookie": setCookie } } : {}),
    });
  }

  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  const fieldErrors: FieldErrors = {};
  if (!email) {
    fieldErrors.email = "Enter your work email.";
  } else if (!EMAIL_PATTERN.test(email)) {
    fieldErrors.email = "Enter a valid email address.";
  }
  if (!password) {
    fieldErrors.password = "Enter your password.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return json<ActionData>(
      { fieldErrors, values: { email } },
      { status: 400 }
    );
  }

  const { api, mode } = await getApiForRequest(request);
  try {
    const session = await api.signIn({ email, password });
    const fallback = workspaceHome(session.workspace.key);
    const target = sanitizeRedirect(redirectParam, fallback);

    if (mode === "http") {
      const setCookie = getSetCookieFromApi(api);
      return redirect(target, {
        ...(setCookie ? { headers: { "Set-Cookie": setCookie } } : {}),
      });
    }
    const userSession = await getUserSession(request);
    userSession.setUser(session.user.id);
    return redirect(target, {
      headers: { "Set-Cookie": await userSession.commit() },
    });
  } catch (err) {
    const status = isWorkspaceApiError(err) ? err.status : 401;
    const message = isWorkspaceApiError(err)
      ? err.message
      : "Unable to sign in. Please check your credentials and try again.";
    return json<ActionData>(
      { error: message, values: { email } },
      { status }
    );
  }
};

function BrandGeometryPattern() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 800 900"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern
          id="regista-auth-grid"
          width="64"
          height="64"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 64 0 L 0 0 0 64"
            stroke="rgba(148, 163, 184, 0.06)"
            strokeWidth="1"
          />
        </pattern>
        <linearGradient id="regista-auth-line" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(148, 163, 184, 0)" />
          <stop offset="48%" stopColor="rgba(129, 140, 248, 0.24)" />
          <stop offset="100%" stopColor="rgba(148, 163, 184, 0)" />
        </linearGradient>
      </defs>

      <rect width="800" height="900" fill="url(#regista-auth-grid)" />

      {/* Subtle architectural diamonds inspired by Regista's geometric mark */}
      <g stroke="rgba(129, 140, 248, 0.14)" strokeWidth="1">
        <rect
          x="520"
          y="-40"
          width="260"
          height="260"
          rx="12"
          transform="rotate(45 650 90)"
        />
        <rect
          x="560"
          y="0"
          width="180"
          height="180"
          rx="10"
          transform="rotate(45 650 90)"
          stroke="rgba(148, 163, 184, 0.08)"
        />
        <rect
          x="-90"
          y="610"
          width="280"
          height="280"
          rx="14"
          transform="rotate(45 50 750)"
          stroke="rgba(99, 102, 241, 0.12)"
        />
      </g>

      {/* Interconnected planning workflow paths */}
      <g stroke="url(#regista-auth-line)" strokeWidth="1.25">
        <path d="M 88 210 H 250 L 310 270 H 490 L 550 210 H 710" />
        <path d="M 310 270 V 450 L 370 510 H 610" />
        <path d="M 150 560 H 310 L 370 510" />
        <path d="M 490 210 V 350 L 550 410 H 740" />
        <path d="M 220 710 H 420 L 480 650 H 720" />
      </g>

      {/* Subtle workflow milestone nodes */}
      <g>
        <circle cx="250" cy="210" r="3" fill="rgba(148, 163, 184, 0.25)" />
        <circle cx="310" cy="270" r="4" fill="#0F172A" stroke="rgba(129, 140, 248, 0.42)" strokeWidth="1.5" />
        <circle cx="490" cy="210" r="4" fill="#0F172A" stroke="rgba(129, 140, 248, 0.36)" strokeWidth="1.5" />
        <circle cx="550" cy="410" r="3.5" fill="#1E1B4B" stroke="rgba(148, 163, 184, 0.32)" strokeWidth="1.25" />
        <circle cx="370" cy="510" r="4" fill="#16183A" stroke="rgba(129, 140, 248, 0.38)" strokeWidth="1.5" />
        <circle cx="480" cy="650" r="3" fill="rgba(129, 140, 248, 0.28)" />
        <rect x="606" y="506" width="8" height="8" rx="1.5" transform="rotate(45 610 510)" fill="#1E1B4B" stroke="rgba(129, 140, 248, 0.35)" strokeWidth="1.25" />
      </g>
    </svg>
  );
}

function PasswordInput({
  id,
  name,
  autoComplete,
  placeholder,
  disabled,
  invalid,
  describedBy,
  onChange,
}: {
  id: string;
  name: string;
  autoComplete: string;
  placeholder: string;
  disabled: boolean;
  invalid: boolean;
  describedBy?: string;
  onChange?: () => void;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative mt-2">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        disabled={disabled}
        onChange={onChange}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={describedBy}
        className="regista-auth-input block h-11 w-full rounded-lg border px-3.5 pr-11 text-body disabled:cursor-not-allowed disabled:opacity-60"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        disabled={disabled}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="regista-auth-icon-btn absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md disabled:cursor-not-allowed disabled:opacity-50"
      >
        {visible ? (
          <FiEyeOff size={16} aria-hidden="true" />
        ) : (
          <FiEye size={16} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export default function SignInRoute() {
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const redirectTo = sanitizeRedirect(searchParams.get("redirectTo"));
  const inviteToken = searchParams.get("inviteToken") || "";
  const isSubmitting = navigation.state !== "idle";

  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const submittingRef = useRef(false);

  useEffect(() => {
    if (navigation.state === "idle") {
      submittingRef.current = false;
    }
  }, [navigation.state]);

  useEffect(() => {
    if (actionData?.fieldErrors || actionData?.error) {
      setClientErrors({});
    }
  }, [actionData]);

  const fieldErrors: FieldErrors = {
    ...(actionData?.fieldErrors || {}),
    ...clientErrors,
  };

  const handleSignInSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (submittingRef.current || isSubmitting) {
      event.preventDefault();
      return;
    }
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") || "").trim();
    const password = String(formData.get("password") || "");
    const nextErrors: FieldErrors = {};

    if (!email) {
      nextErrors.email = "Enter your work email.";
    } else if (!EMAIL_PATTERN.test(email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!password) {
      nextErrors.password = "Enter your password.";
    }

    if (Object.keys(nextErrors).length > 0) {
      event.preventDefault();
      setClientErrors(nextErrors);
      const firstFieldId = nextErrors.email ? "signin-email" : "signin-password";
      document.getElementById(firstFieldId)?.focus();
      return;
    }

    setClientErrors({});
    submittingRef.current = true;
  };

  const handleInviteSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (submittingRef.current || isSubmitting) {
      event.preventDefault();
      return;
    }
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") || "").trim();
    const password = String(formData.get("password") || "");
    const nextErrors: FieldErrors = {};

    if (!name) {
      nextErrors.name = "Enter your full name.";
    }
    if (password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }

    if (Object.keys(nextErrors).length > 0) {
      event.preventDefault();
      setClientErrors(nextErrors);
      const firstFieldId = nextErrors.name ? "invite-name" : "invite-password";
      document.getElementById(firstFieldId)?.focus();
      return;
    }

    setClientErrors({});
    submittingRef.current = true;
  };

  const clearFieldError = (field: keyof FieldErrors) => {
    if (clientErrors[field]) {
      setClientErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="regista-auth-shell flex min-h-screen w-full flex-col overflow-x-hidden lg:grid lg:grid-cols-2">
      {/* Left Panel — Branding */}
      <aside className="regista-auth-brand-panel relative flex flex-col justify-between overflow-hidden border-b px-6 py-8 sm:px-10 sm:py-10 lg:border-b-0 lg:border-r lg:px-14 lg:py-12 xl:px-20">
        <BrandGeometryPattern />

        <div className="relative z-10 flex items-center gap-2.5 lg:gap-3">
          <img
            src="/images/regista.svg"
            width={52}
            height={52}
            alt="Regista logo"
            className="-ml-1.5 h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11 lg:-ml-2 lg:h-[52px] lg:w-[52px]"
          />
          <span className="regista-auth-text-fg text-[1.625rem] font-bold leading-none tracking-[-0.02em] sm:text-[1.75rem] lg:text-[2rem]">
            Regista
          </span>
        </div>

        <div className="relative z-10 flex flex-1 items-center py-8 sm:py-10 lg:py-0">
          <h1 className="regista-auth-text-fg text-[clamp(2rem,3.6vw,3.75rem)] font-bold leading-[1.12] tracking-[-0.03em]">
            <span className="block">Plan with clarity.</span>
            <span className="block">Execute with control.</span>
          </h1>
        </div>

        <footer className="regista-auth-divider regista-auth-text-subtle relative z-10 hidden border-t pt-5 text-meta lg:block">
          © {currentYear} Regista. All rights reserved.
        </footer>
      </aside>

      {/* Right Panel — Authentication */}
      <main className="regista-auth-form-panel flex flex-1 flex-col justify-center px-6 py-12 sm:px-10 lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-[400px]">
          {inviteToken ? (
            <>
              <header className="mb-8">
                <h2 className="regista-auth-text-fg text-[1.75rem] font-semibold leading-[1.25] tracking-[-0.02em]">
                  Accept your invitation
                </h2>
                <p className="regista-auth-text-muted mt-2 text-body">
                  Set your name and password to activate your Regista workspace
                  account.
                </p>
              </header>

              {actionData?.error ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="regista-auth-error mb-6 flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-body"
                >
                  <FiAlertCircle
                    size={16}
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{actionData.error}</span>
                </div>
              ) : null}

              <Form
                method="post"
                noValidate
                onSubmit={handleInviteSubmit}
                className="space-y-5"
              >
                <input type="hidden" name="_intent" value="acceptInvite" />
                <input type="hidden" name="token" value={inviteToken} />
                <input type="hidden" name="redirectTo" value={redirectTo} />

                <div>
                  <label
                    htmlFor="invite-name"
                    className="regista-auth-text-fg block text-body font-medium"
                  >
                    Full name
                  </label>
                  <input
                    id="invite-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Alex Rivera"
                    required
                    disabled={isSubmitting}
                    defaultValue={actionData?.values?.name || ""}
                    onChange={() => clearFieldError("name")}
                    aria-invalid={fieldErrors.name ? "true" : undefined}
                    aria-describedby={
                      fieldErrors.name ? "invite-name-error" : undefined
                    }
                    className="regista-auth-input mt-2 block h-11 w-full rounded-lg border px-3.5 text-body disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  {fieldErrors.name ? (
                    <p
                      id="invite-name-error"
                      role="alert"
                      className="regista-auth-text-danger mt-1.5 text-meta"
                    >
                      {fieldErrors.name}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="invite-password"
                    className="regista-auth-text-fg block text-body font-medium"
                  >
                    Password
                  </label>
                  <PasswordInput
                    id="invite-password"
                    name="password"
                    autoComplete="new-password"
                    placeholder="Minimum 8 characters"
                    disabled={isSubmitting}
                    invalid={Boolean(fieldErrors.password)}
                    onChange={() => clearFieldError("password")}
                    describedBy={
                      fieldErrors.password
                        ? "invite-password-error"
                        : "invite-password-hint"
                    }
                  />
                  {fieldErrors.password ? (
                    <p
                      id="invite-password-error"
                      role="alert"
                      className="regista-auth-text-danger mt-1.5 text-meta"
                    >
                      {fieldErrors.password}
                    </p>
                  ) : (
                    <p
                      id="invite-password-hint"
                      className="regista-auth-text-subtle mt-1.5 text-meta"
                    >
                      Use at least 8 characters.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="regista-auth-btn flex h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-body font-semibold disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {isSubmitting ? (
                    <>
                      <FiLoader
                        size={16}
                        className="animate-spin motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      <span>Activating account...</span>
                    </>
                  ) : (
                    "Activate account"
                  )}
                </button>
              </Form>

              <p className="regista-auth-text-subtle mt-7 text-center text-meta">
                Need access? Contact your workspace administrator.
              </p>
            </>
          ) : (
            <>
              <header className="mb-8">
                <h2 className="regista-auth-text-fg text-[1.75rem] font-semibold leading-[1.25] tracking-[-0.02em]">
                  Welcome back
                </h2>
                <p className="regista-auth-text-muted mt-2 text-body">
                  Sign in to your Regista workspace.
                </p>
              </header>

              {actionData?.error ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="regista-auth-error mb-6 flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-body"
                >
                  <FiAlertCircle
                    size={16}
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{actionData.error}</span>
                </div>
              ) : null}

              <Form
                method="post"
                noValidate
                onSubmit={handleSignInSubmit}
                className="space-y-5"
              >
                <input type="hidden" name="redirectTo" value={redirectTo} />

                <div>
                  <label
                    htmlFor="signin-email"
                    className="regista-auth-text-fg block text-body font-medium"
                  >
                    Work email
                  </label>
                  <input
                    id="signin-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@company.com"
                    required
                    disabled={isSubmitting}
                    defaultValue={actionData?.values?.email || ""}
                    onChange={() => clearFieldError("email")}
                    aria-invalid={fieldErrors.email ? "true" : undefined}
                    aria-describedby={
                      fieldErrors.email ? "signin-email-error" : undefined
                    }
                    className="regista-auth-input mt-2 block h-11 w-full rounded-lg border px-3.5 text-body disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  {fieldErrors.email ? (
                    <p
                      id="signin-email-error"
                      role="alert"
                      className="regista-auth-text-danger mt-1.5 text-meta"
                    >
                      {fieldErrors.email}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="signin-password"
                    className="regista-auth-text-fg block text-body font-medium"
                  >
                    Password
                  </label>
                  <PasswordInput
                    id="signin-password"
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    disabled={isSubmitting}
                    invalid={Boolean(fieldErrors.password)}
                    onChange={() => clearFieldError("password")}
                    describedBy={
                      fieldErrors.password ? "signin-password-error" : undefined
                    }
                  />
                  {fieldErrors.password ? (
                    <p
                      id="signin-password-error"
                      role="alert"
                      className="regista-auth-text-danger mt-1.5 text-meta"
                    >
                      {fieldErrors.password}
                    </p>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="regista-auth-btn mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-body font-semibold disabled:cursor-not-allowed disabled:opacity-65"
                >
                  {isSubmitting ? (
                    <>
                      <FiLoader
                        size={16}
                        className="animate-spin motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    "Sign in"
                  )}
                </button>
              </Form>

              <p className="regista-auth-text-subtle mt-7 text-center text-meta">
                Need access? Contact your workspace administrator.
              </p>
            </>
          )}
        </div>

        <footer className="regista-auth-text-subtle mt-12 text-center text-meta lg:hidden">
          © {currentYear} Regista. All rights reserved.
        </footer>
      </main>
    </div>
  );
}
