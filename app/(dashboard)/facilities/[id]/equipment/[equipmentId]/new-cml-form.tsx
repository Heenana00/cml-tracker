"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createCml } from "@/app/(dashboard)/cmls/actions";

const INSPECTION_CODES = ["API_510", "API_570", "API_653", "OTHER"] as const;

export function NewCmlForm({ equipmentId }: { equipmentId: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [nominalThickness, setNominalThickness] = useState("");
  const [minimumRequiredThickness, setMinimumRequiredThickness] = useState("");
  const [inspectionCode, setInspectionCode] = useState<(typeof INSPECTION_CODES)[number]>(
    INSPECTION_CODES[0],
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!label.trim()) {
      setError("CML label is required.");
      return;
    }

    setSubmitting(true);

    const result = await createCml({
      equipmentId,
      label,
      nominalThickness,
      minimumRequiredThickness,
      inspectionCode,
    });

    if (!result.success) {
      setSubmitting(false);
      setError(result.error);
      return;
    }

    setLabel("");
    setNominalThickness("");
    setMinimumRequiredThickness("");
    setInspectionCode(INSPECTION_CODES[0]);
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
        + Add CML
      </button>
    );
  }

  const inputClassName =
    "mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500 focus:outline-none";

  return (
    <div className="max-w-sm rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-gray-900">New CML</h2>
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
          <label htmlFor="label" className="block text-sm font-medium text-gray-700">
            Label <span className="text-red-600">*</span>
          </label>
          <input
            id="label"
            name="label"
            type="text"
            required
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            className={inputClassName}
          />
        </div>
        <div>
          <label htmlFor="nominalThickness" className="block text-sm font-medium text-gray-700">
            Nominal Thickness (mm) <span className="text-red-600">*</span>
          </label>
          <input
            id="nominalThickness"
            name="nominalThickness"
            type="number"
            step="0.001"
            min="0"
            required
            value={nominalThickness}
            onChange={(event) => setNominalThickness(event.target.value)}
            className={inputClassName}
          />
        </div>
        <div>
          <label
            htmlFor="minimumRequiredThickness"
            className="block text-sm font-medium text-gray-700"
          >
            Minimum Required Thickness (mm) <span className="text-red-600">*</span>
          </label>
          <input
            id="minimumRequiredThickness"
            name="minimumRequiredThickness"
            type="number"
            step="0.001"
            min="0"
            required
            value={minimumRequiredThickness}
            onChange={(event) => setMinimumRequiredThickness(event.target.value)}
            className={inputClassName}
          />
        </div>
        <div>
          <label htmlFor="inspectionCode" className="block text-sm font-medium text-gray-700">
            Inspection Code
          </label>
          <select
            id="inspectionCode"
            name="inspectionCode"
            value={inspectionCode}
            onChange={(event) =>
              setInspectionCode(event.target.value as (typeof INSPECTION_CODES)[number])
            }
            className={inputClassName}
          >
            {INSPECTION_CODES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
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
          {submitting ? "Creating…" : "Create CML"}
        </button>
      </form>
    </div>
  );
}
