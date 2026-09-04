"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { provisionOrganization } from "./actions";

// Matches Supabase Auth's default minimum password length. Supabase itself
// remains the source of truth: any stricter project-level policy (leaked
// password protection, custom minimum, etc.) is enforced by the signUp call
// below and surfaced via its error message.
const MIN_PASSWORD_LENGTH = 6;

type SignupStatus = "idle" | "submitting" | "confirmationRequired";

export default function SignupPage() {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<SignupStatus>("idle");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedOrganizationName = organizationName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedOrganizationName || !trimmedEmail || !password) {
      setError("Organization name, email, and password are all required.");
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
      return;
    }

    setStatus("submitting");

    const supabase = createClient();
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
    });

    if (signUpError) {
      setStatus("idle");
      setError(signUpError.message);
      return;
    }

    if (!data.user) {
      setStatus("idle");
      setError("Signup did not return a user. Please try again.");
      return;
    }

    if (!data.session) {
      // Email confirmation is enabled on this Supabase project: signUp
      // succeeded but there is no authenticated session yet. Do not pretend
      // the user is logged in, and do not redirect to the dashboard.
      setStatus("confirmationRequired");
      return;
    }

    const result = await provisionOrganization({
      organizationName: trimmedOrganizationName,
      userId: data.user.id,
      email: data.user.email ?? trimmedEmail,
    });

    if (!result.success) {
      setStatus("idle");
      setError(result.error);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  const inputClassName =
    "mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500 focus:outline-none";

  if (status === "confirmationRequired") {
    return (
      <div className="mx-auto mt-24 max-w-sm px-4">
        <p className="text-center text-sm font-semibold tracking-wide text-gray-500 uppercase">
          CML Tracker
        </p>
        <div className="mt-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold text-gray-900">Check your email</h1>
          <p className="mt-2 text-sm text-gray-600">
            We sent a confirmation link to {email}. Confirm your email, then log in to finish
            setting up your organization.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-24 max-w-sm px-4">
      <p className="text-center text-sm font-semibold tracking-wide text-gray-500 uppercase">
        CML Tracker
      </p>
      <div className="mt-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-gray-900">Sign up</h1>
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <div>
            <label htmlFor="organizationName" className="block text-sm font-medium text-gray-700">
              Organization Name
            </label>
            <input
              id="organizationName"
              name="organizationName"
              type="text"
              required
              value={organizationName}
              onChange={(event) => setOrganizationName(event.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClassName}
            />
          </div>
          {error && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={status === "submitting"}
            className="rounded-md bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {status === "submitting" ? "Signing up…" : "Sign up"}
          </button>
        </form>
      </div>
    </div>
  );
}
