"use client";

import Papa from "papaparse";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import {
  validateReadingRows,
  type ExistingReadingKey,
  type RowValidationError,
  type ValidateReadingRowsResult,
} from "@/lib/csv-import/validate-reading-rows";

interface ColumnMapping {
  readingDate: string;
  thickness: string;
  inspectorName: string;
  notes: string;
}

type ImportResponse =
  | { success: true; imported: number; skippedDuplicates: number }
  | { success: false; error: string; rejectedRows?: RowValidationError[] };

type Stage = "upload" | "mapping" | "review" | "submitting" | "done";

const EMPTY_MAPPING: ColumnMapping = {
  readingDate: "",
  thickness: "",
  inspectorName: "",
  notes: "",
};

export function ImportCsv({
  cmlId,
  existingReadings,
}: {
  cmlId: string;
  existingReadings: ExistingReadingKey[];
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("upload");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_MAPPING);
  const [validation, setValidation] = useState<ValidateReadingRowsResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<string | null>(null);

  function resetAll() {
    setStage("upload");
    setHeaders([]);
    setRows([]);
    setMapping(EMPTY_MAPPING);
    setValidation(null);
    setParseError(null);
    setSubmitError(null);
    setSubmitResult(null);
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

    const detectedHeaders = result.meta.fields ?? [];

    if (detectedHeaders.length === 0 || result.data.length === 0) {
      setParseError("Could not detect any columns or rows in this file.");
      return;
    }

    setHeaders(detectedHeaders);
    setRows(result.data);
    setMapping(EMPTY_MAPPING);
    setValidation(null);
    setStage("mapping");
  }

  function handleValidate() {
    const rawRows = rows.map((row) => ({
      readingDate: mapping.readingDate ? (row[mapping.readingDate] ?? "") : "",
      thickness: mapping.thickness ? (row[mapping.thickness] ?? "") : "",
      inspectorName: mapping.inspectorName ? (row[mapping.inspectorName] ?? "") : "",
      notes: mapping.notes ? (row[mapping.notes] ?? "") : "",
    }));

    setValidation(validateReadingRows(rawRows, existingReadings));
    setSubmitError(null);
    setStage("review");
  }

  async function handleConfirmImport() {
    if (!validation || validation.validRows.length === 0) return;

    setStage("submitting");
    setSubmitError(null);

    try {
      const response = await fetch("/api/import-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cmlId,
          rows: validation.validRows.map((valid) => valid.row),
        }),
      });

      const data = (await response.json()) as ImportResponse;

      if (!data.success) {
        setStage("review");
        setSubmitError(
          data.rejectedRows
            ? `${data.error} (${data.rejectedRows.length} row(s) failed server-side validation.)`
            : data.error,
        );
        return;
      }

      setSubmitResult(
        `${data.imported} imported, ${data.skippedDuplicates} skipped as duplicate${data.skippedDuplicates === 1 ? "" : "s"}.`,
      );
      setStage("done");
      router.refresh();
    } catch (error) {
      console.error("[import-csv] Request failed.", error);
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
        Import CSV
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-gray-900">Import Readings from CSV</h2>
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

      {stage === "upload" && (
        <div className="mt-3">
          <input type="file" accept=".csv" onChange={handleFileChange} className="text-sm" />
          {parseError && (
            <p className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {parseError}
            </p>
          )}
        </div>
      )}

      {stage === "mapping" && (
        <div className="mt-3 flex flex-col gap-4">
          <div>
            <p className="text-sm font-medium text-gray-700">Preview (first 10 rows)</p>
            <div className="mt-2 max-w-full overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                  <tr>
                    {headers.map((header) => (
                      <th key={header} className="p-2 font-medium">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-900">
                  {rows.slice(0, 10).map((row, index) => (
                    <tr key={index}>
                      {headers.map((header) => (
                        <td key={header} className="p-2">
                          {row[header]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid max-w-md grid-cols-2 gap-3">
            <MappingSelect
              label="Reading Date *"
              headers={headers}
              value={mapping.readingDate}
              onChange={(value) => setMapping((prev) => ({ ...prev, readingDate: value }))}
              required
            />
            <MappingSelect
              label="Thickness *"
              headers={headers}
              value={mapping.thickness}
              onChange={(value) => setMapping((prev) => ({ ...prev, thickness: value }))}
              required
            />
            <MappingSelect
              label="Inspector Name"
              headers={headers}
              value={mapping.inspectorName}
              onChange={(value) => setMapping((prev) => ({ ...prev, inspectorName: value }))}
            />
            <MappingSelect
              label="Notes"
              headers={headers}
              value={mapping.notes}
              onChange={(value) => setMapping((prev) => ({ ...prev, notes: value }))}
            />
          </div>

          <button
            type="button"
            onClick={handleValidate}
            disabled={!mapping.readingDate || !mapping.thickness}
            className="w-fit rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Validate {rows.length} row{rows.length === 1 ? "" : "s"}
          </button>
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
              onClick={() => setStage("mapping")}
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

      {stage === "done" && submitResult && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
            {submitResult}
          </p>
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

function MappingSelect({
  label,
  headers,
  value,
  onChange,
  required,
}: {
  label: string;
  headers: string[];
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 focus:border-slate-500 focus:ring-1 focus:ring-slate-500 focus:outline-none"
      >
        <option value="">{required ? "-- select column --" : "-- none --"}</option>
        {headers.map((header) => (
          <option key={header} value={header}>
            {header}
          </option>
        ))}
      </select>
    </div>
  );
}
