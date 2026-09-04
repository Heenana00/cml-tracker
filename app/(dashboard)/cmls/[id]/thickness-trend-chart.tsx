"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ThicknessTrendPoint {
  readingDate: string; // ISO yyyy-mm-dd, ascending
  thickness: number;
}

interface ThicknessTrendChartProps {
  readings: ThicknessTrendPoint[];
  nominalThickness: number;
  minimumRequiredThickness: number;
}

// Single trend line: a neutral accent, distinct from the red safety threshold.
const TREND_COLOR = "#2563eb"; // Tailwind blue-600, 5.17:1 on white
// The safety-relevant threshold: reserved red, never reused elsewhere on this
// chart, so crossing it reads as the one alarming color present.
const MINIMUM_COLOR = "#dc2626"; // Tailwind red-600, 4.83:1 on white
// Informational baseline only, deliberately muted/dashed so it never competes
// with the minimum-required line for attention.
const NOMINAL_COLOR = "#6b7280"; // Tailwind gray-500, 4.83:1 on white
const GRID_COLOR = "#e5e7eb"; // Tailwind gray-200
const AXIS_TEXT_COLOR = "#4b5563"; // Tailwind gray-600

export function ThicknessTrendChart({
  readings,
  nominalThickness,
  minimumRequiredThickness,
}: ThicknessTrendChartProps) {
  if (readings.length < 2) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-gray-200 bg-white text-sm text-gray-500">
        Add at least 2 readings to see a trend.
      </div>
    );
  }

  // The Y-axis must always show both threshold lines, not just the readings —
  // otherwise a reference line outside the readings' own range (e.g. a
  // minimum well below every recent reading) silently disappears off-chart.
  const allValues = [
    ...readings.map((reading) => reading.thickness),
    nominalThickness,
    minimumRequiredThickness,
  ];
  const dataMin = Math.min(...allValues);
  const dataMax = Math.max(...allValues);
  const range = dataMax - dataMin;
  const padding = range > 0 ? range * 0.1 : Math.max(dataMax * 0.1, 1);
  const yDomain: [number, number] = [Math.max(0, dataMin - padding), dataMax + padding];

  return (
    <div className="h-80 w-full rounded-lg border border-gray-200 bg-white p-4">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={readings} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="0" stroke={GRID_COLOR} vertical={false} />
          <XAxis
            dataKey="readingDate"
            tick={{ fontSize: 12, fill: AXIS_TEXT_COLOR }}
            tickLine={false}
            axisLine={{ stroke: GRID_COLOR }}
          />
          <YAxis
            tick={{ fontSize: 12, fill: AXIS_TEXT_COLOR }}
            tickLine={false}
            axisLine={{ stroke: GRID_COLOR }}
            width={70}
            label={{
              value: "Thickness (mm)",
              angle: -90,
              position: "insideLeft",
              fill: AXIS_TEXT_COLOR,
              fontSize: 12,
            }}
            domain={yDomain}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload || payload.length === 0) {
                return null;
              }

              const value = payload[0]?.value;

              return (
                <div className="rounded border border-gray-200 bg-white p-2 text-xs shadow">
                  <p className="font-medium text-gray-900">{label}</p>
                  {typeof value === "number" && (
                    <p className="font-semibold text-gray-900">{value.toFixed(3)} mm</p>
                  )}
                </div>
              );
            }}
          />
          <ReferenceLine
            y={minimumRequiredThickness}
            stroke={MINIMUM_COLOR}
            strokeWidth={2}
            label={{
              value: `Minimum Required: ${minimumRequiredThickness.toFixed(1)}mm`,
              position: "insideBottomRight",
              fill: MINIMUM_COLOR,
              fontSize: 12,
            }}
          />
          <ReferenceLine
            y={nominalThickness}
            stroke={NOMINAL_COLOR}
            strokeWidth={1.5}
            strokeDasharray="6 4"
            label={{
              value: `Nominal: ${nominalThickness.toFixed(1)}mm`,
              position: "insideTopRight",
              fill: NOMINAL_COLOR,
              fontSize: 12,
            }}
          />
          <Line
            type="monotone"
            dataKey="thickness"
            stroke={TREND_COLOR}
            strokeWidth={2}
            dot={{ r: 4, fill: TREND_COLOR }}
            activeDot={{ r: 6 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
