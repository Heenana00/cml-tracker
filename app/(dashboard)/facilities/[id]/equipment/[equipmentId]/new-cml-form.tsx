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
        className="rounded bg-black px-4 py-2 text-sm text-white"
      >
        + Add CML
      </button>
    );
  }

  return (
    <div className="max-w-sm rounded border p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">New CML</h2>
        <button type="button" onClick={() => setIsOpen(false)} className="text-sm underline">
          Close
        </button>
      </div>
      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="label" className="block text-sm font-medium">
            Label
          </label>
          <input
            id="label"
            name="label"
            type="text"
            required
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="nominalThickness" className="block text-sm font-medium">
            Nominal Thickness (mm)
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
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="minimumRequiredThickness" className="block text-sm font-medium">
            Minimum Required Thickness (mm)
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
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="inspectionCode" className="block text-sm font-medium">
            Inspection Code
          </label>
          <select
            id="inspectionCode"
            name="inspectionCode"
            value={inspectionCode}
            onChange={(event) =>
              setInspectionCode(event.target.value as (typeof INSPECTION_CODES)[number])
            }
            className="mt-1 w-full rounded border px-3 py-2"
          >
            {INSPECTION_CODES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {submitting ? "Creating…" : "Create CML"}
        </button>
      </form>
    </div>
  );
}
