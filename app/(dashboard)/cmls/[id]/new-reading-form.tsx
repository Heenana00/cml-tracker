"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createReading } from "@/app/(dashboard)/cmls/actions";

export function NewReadingForm({ cmlId }: { cmlId: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [readingDate, setReadingDate] = useState("");
  const [thickness, setThickness] = useState("");
  const [inspectorName, setInspectorName] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!readingDate) {
      setError("Reading date is required.");
      return;
    }

    if (!thickness.trim()) {
      setError("Thickness is required.");
      return;
    }

    setSubmitting(true);

    const result = await createReading({
      cmlId,
      readingDate,
      thickness,
      inspectorName,
      notes,
    });

    if (!result.success) {
      setSubmitting(false);
      setError(result.error);
      return;
    }

    setReadingDate("");
    setThickness("");
    setInspectorName("");
    setNotes("");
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
        + Add Reading
      </button>
    );
  }

  return (
    <div className="max-w-sm rounded border p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">New Reading</h2>
        <button type="button" onClick={() => setIsOpen(false)} className="text-sm underline">
          Close
        </button>
      </div>
      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="readingDate" className="block text-sm font-medium">
            Reading Date
          </label>
          <input
            id="readingDate"
            name="readingDate"
            type="date"
            required
            value={readingDate}
            onChange={(event) => setReadingDate(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="thickness" className="block text-sm font-medium">
            Thickness (mm)
          </label>
          <input
            id="thickness"
            name="thickness"
            type="number"
            step="0.001"
            min="0"
            required
            value={thickness}
            onChange={(event) => setThickness(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="inspectorName" className="block text-sm font-medium">
            Inspector Name
          </label>
          <input
            id="inspectorName"
            name="inspectorName"
            type="text"
            value={inspectorName}
            onChange={(event) => setInspectorName(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="notes" className="block text-sm font-medium">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {submitting ? "Saving…" : "Add Reading"}
        </button>
      </form>
    </div>
  );
}
