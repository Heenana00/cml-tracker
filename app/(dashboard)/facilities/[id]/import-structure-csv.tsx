"use client";

import Papa from "papaparse";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import {
  STRUCTURE_CSV_HEADERS,
  validateStructureRows,
  type RawStructureRow,
  type RowValidationError,
  type ValidateStructureRowsResult,
} from "@/lib/csv-import/validate-structure-rows";

// Hardcoded rather than imported from the generated Prisma client: this is a
// client component, and the allowed values are already duplicated the same
// way in new-cml-form.tsx.
const INSPECTION_CODES = new Set(["API_510", "API_570", "API_653", "OTHER"]);

function isInspectionCode(value: string): boolean {
  return INSPECTION_CODES.has(value);
}

type Stage = "upload" | "review" | "submitting" | "done";

interface ImportSummary {
  equipmentCreated: number;
  equipmentExisting: number;
  cmlCreated: number;
  cmlExisting: number;
  rowsProcessed: number;
  rejectedRows: RowValidationError[];
}

type ImportResponse = ({ success: true } & ImportSummary) | { success: false; error: string };

export function ImportStructureCsv({
  facilityId,
  facilityName,
}: {
  facilityId: string;
  facilityName: string;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("upload");
  const [validation, setValidation] = useState<ValidateStructureRowsResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  function resetAll() {
    setStage("upload");
    setValidation(null);
    setParseError(null);
    setSubmitError(null);
    setSummary(null);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setParseError(null);

    const text = await file.text();
    const result = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
    });

    if (result.errors.length > 0) {
      setParseError(result.errors[0].message);
      return;
    }

    const detectedHeaders = new Set(result.meta.fields ?? []);
    const missingHeaders = STRUCTURE_CSV_HEADERS.filter((header) => !detectedHeaders.has(header));

    if (missingHeaders.length > 0) {
      setParseError(
        `Missing required column(s): ${missingHeaders.join(", ")}. Download the template for the exact expected format.`,
      );
      return;
    }

    if (result.data.length === 0) {
      setParseError("No rows found in this file.");
      return;
    }

    const rawRows: RawStructureRow[] = result.data.map((row) => ({
      facility: row.facility ?? "",
      equipmentTag: row.equipmentTag ?? "",
      cmlLabel: row.cmlLabel ?? "",
      nominalThickness: row.nominalThickness ?? "",
      minimumThickness: row.minimumThickness ?? "",
      inspectionCode: row.inspectionCode ?? "",
    }));

    setValidation(validateStructureRows(rawRows, facilityName, isInspectionCode));
    setStage("review");
  }

  async function handleConfirmImport() {
    if (!validation || validation.validRows.length === 0) return;

    setStage("submitting");
    setSubmitError(null);

    try {
      const response = await fetch("/api/import-structure-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          facilityId,
          rows: validation.validRows.map((valid) => valid.row),
        }),
      });

      const data = (await response.json()) as ImportResponse;

      if (!data.success) {
        setStage("review");
        setSubmitError(data.error);
        return;
      }

      setSummary(data);
      setStage("done");
      router.refresh();
    } catch (error) {
      console.error("[import-structure-csv] Request failed.", error);
      setStage("review");
      setSubmitError("Failed to reach the server. Please try again.");
    }
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        Bulk Import Equipment &amp; CMLs
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-gray-900">Bulk Import Equipment &amp; CMLs from CSV</h2>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            resetAll();
          }}
          className="text-sm text-gray-500 hover:text-gray-900 hover:underline"
        >
          Close
        </button>
      </div>

      <p className="mt-2 text-sm text-gray-600">
        Creates or reuses Equipment and CML structure for <strong>{facilityName}</strong> from a
        CSV file. This does not import thickness readings.
      </p>

      {stage === "upload" && (
        <div className="mt-3 flex flex-col gap-3">
          <a
            href="/templates/equipment-cml-import-template.csv"
            download
            className="w-fit text-sm text-slate-700 underline hover:text-slate-900"
          >
            Download CSV template
          </a>
          <input type="file" accept=".csv" onChange={handleFileChange} className="text-sm" />
          {parseError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {parseError}
            </p>
          )}
        </div>
      )}

      {stage === "review" && validation && (
        <div className="mt-3 flex flex-col gap-4">
          <p className="text-sm text-gray-700">
            <span className="font-medium text-emerald-700">
              {validation.validRows.length} valid row
              {validation.validRows.length === 1 ? "" : "s"}
            </span>{" "}
            will be imported.{" "}
            {validation.invalidRows.length > 0 && (
              <span className="font-medium text-red-700">
                {validation.invalidRows.length} row
                {validation.invalidRows.length === 1 ? "" : "s"} will be skipped.
              </span>
            )}
          </p>

          {validation.invalidRows.length > 0 && (
            <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                  <tr>
                    <th className="p-2 font-medium">Row</th>
                    <th className="p-2 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {validation.invalidRows.map((invalid) => (
                    <tr key={invalid.rowNumber}>
                      <td className="p-2 text-gray-900">{invalid.rowNumber}</td>
                      <td className="p-2 text-red-700">{invalid.errors.join(" ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {submitError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {submitError}
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStage("upload")}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={validation.validRows.length === 0}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Import {validation.validRows.length} valid row
              {validation.validRows.length === 1 ? "" : "s"}
            </button>
          </div>
        </div>
      )}

      {stage === "submitting" && <p className="mt-3 text-sm text-gray-500">Importing…</p>}

      {stage === "done" && summary && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <ul className="list-disc pl-5">
              <li>{summary.equipmentCreated} Equipment created</li>
              <li>{summary.equipmentExisting} Equipment already existing (reused)</li>
              <li>{summary.cmlCreated} CMLs created</li>
              <li>{summary.cmlExisting} CMLs already existing (reused)</li>
              <li>{summary.rejectedRows.length} row(s) skipped/rejected</li>
            </ul>
          </div>

          {summary.rejectedRows.length > 0 && (
            <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                  <tr>
                    <th className="p-2 font-medium">Row</th>
                    <th className="p-2 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {summary.rejectedRows.map((invalid) => (
                    <tr key={invalid.rowNumber}>
                      <td className="p-2 text-gray-900">{invalid.rowNumber}</td>
                      <td className="p-2 text-red-700">{invalid.errors.join(" ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              resetAll();
            }}
            className="w-fit rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}
