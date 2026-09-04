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
        className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        + Add Reading
      </button>
    );
  }

  const inputClassName =
    "mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500 focus:outline-none";

  return (
    <div className="max-w-sm rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-gray-900">New Reading</h2>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="text-sm text-gray-500 hover:text-gray-900 hover:underline"
        >
          Close
        </button>
      </div>
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
        <div>
          <label htmlFor="readingDate" className="block text-sm font-medium text-gray-700">
            Reading Date <span className="text-red-600">*</span>
          </label>
          <input
            id="readingDate"
            name="readingDate"
            type="date"
            required
            value={readingDate}
            onChange={(event) => setReadingDate(event.target.value)}
            className={inputClassName}
          />
        </div>
        <div>
          <label htmlFor="thickness" className="block text-sm font-medium text-gray-700">
            Thickness (mm) <span className="text-red-600">*</span>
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
            className={inputClassName}
          />
        </div>
        <div>
          <label htmlFor="inspectorName" className="block text-sm font-medium text-gray-700">
            Inspector Name
          </label>
          <input
            id="inspectorName"
            name="inspectorName"
            type="text"
            value={inspectorName}
            onChange={(event) => setInspectorName(event.target.value)}
            className={inputClassName}
          />
        </div>
        <div>
          <label htmlFor="notes" className="block text-sm font-medium text-gray-700">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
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
          disabled={submitting}
          className="rounded-md bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? "Saving…" : "Add Reading"}
        </button>
      </form>
    </div>
  );
}
