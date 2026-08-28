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

  if (status === "confirmationRequired") {
    return (
      <div className="mx-auto mt-16 max-w-sm">
        <h1 className="text-xl font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-gray-600">
          We sent a confirmation link to {email}. Confirm your email, then log in to finish
          setting up your organization.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-16 max-w-sm">
      <h1 className="text-xl font-semibold">Sign up</h1>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <div>
          <label htmlFor="organizationName" className="block text-sm font-medium">
            Organization Name
          </label>
          <input
            id="organizationName"
            name="organizationName"
            type="text"
            required
            value={organizationName}
            onChange={(event) => setOrganizationName(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="email" className="block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={status === "submitting"}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {status === "submitting" ? "Signing up…" : "Sign up"}
        </button>
      </form>
    </div>
  );
}
