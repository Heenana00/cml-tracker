"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createFacility } from "./actions";

export function NewFacilityForm() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Facility name is required.");
      return;
    }

    setSubmitting(true);

    const result = await createFacility({ name, location });

    if (!result.success) {
      setSubmitting(false);
      setError(result.error);
      return;
    }

    setName("");
    setLocation("");
    setSubmitting(false);
    router.refresh();
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="rounded bg-black px-4 py-2 text-sm text-white"
      >
        + Add Facility
      </button>
    );
  }

  return (
    <div className="max-w-sm rounded border p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">New Facility</h2>
        <button type="button" onClick={() => setIsOpen(false)} className="text-sm underline">
          Close
        </button>
      </div>
      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="name" className="block text-sm font-medium">
            Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="location" className="block text-sm font-medium">
            Location
          </label>
          <input
            id="location"
            name="location"
            type="text"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {submitting ? "Creating…" : "Create Facility"}
        </button>
      </form>
    </div>
  );
}
