"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createEquipment } from "@/app/(dashboard)/equipment/actions";

const EQUIPMENT_TYPES = ["PRESSURE_VESSEL", "PIPING", "TANK", "OTHER"] as const;

export function NewEquipmentForm({ facilityId }: { facilityId: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [tag, setTag] = useState("");
  const [description, setDescription] = useState("");
  const [equipmentType, setEquipmentType] = useState<(typeof EQUIPMENT_TYPES)[number]>(
    EQUIPMENT_TYPES[0],
  );
  const [material, setMaterial] = useState("");
  const [installDate, setInstallDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!tag.trim()) {
      setError("Equipment tag is required.");
      return;
    }

    setSubmitting(true);

    const result = await createEquipment({
      facilityId,
      tag,
      description,
      equipmentType,
      material,
      installDate,
    });

    if (!result.success) {
      setSubmitting(false);
      setError(result.error);
      return;
    }

    setTag("");
    setDescription("");
    setEquipmentType(EQUIPMENT_TYPES[0]);
    setMaterial("");
    setInstallDate("");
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
        + Add Equipment
      </button>
    );
  }

  return (
    <div className="max-w-sm rounded border p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">New Equipment</h2>
        <button type="button" onClick={() => setIsOpen(false)} className="text-sm underline">
          Close
        </button>
      </div>
      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="tag" className="block text-sm font-medium">
            Tag
          </label>
          <input
            id="tag"
            name="tag"
            type="text"
            required
            value={tag}
            onChange={(event) => setTag(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="description" className="block text-sm font-medium">
            Description
          </label>
          <input
            id="description"
            name="description"
            type="text"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="equipmentType" className="block text-sm font-medium">
            Equipment Type
          </label>
          <select
            id="equipmentType"
            name="equipmentType"
            value={equipmentType}
            onChange={(event) =>
              setEquipmentType(event.target.value as (typeof EQUIPMENT_TYPES)[number])
            }
            className="mt-1 w-full rounded border px-3 py-2"
          >
            {EQUIPMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="material" className="block text-sm font-medium">
            Material
          </label>
          <input
            id="material"
            name="material"
            type="text"
            value={material}
            onChange={(event) => setMaterial(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        <div>
          <label htmlFor="installDate" className="block text-sm font-medium">
            Install Date
          </label>
          <input
            id="installDate"
            name="installDate"
            type="date"
            value={installDate}
            onChange={(event) => setInstallDate(event.target.value)}
            className="mt-1 w-full rounded border px-3 py-2"
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {submitting ? "Creating…" : "Create Equipment"}
        </button>
      </form>
    </div>
  );
}
