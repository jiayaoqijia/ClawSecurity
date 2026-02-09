"use client";

import { ResponsiveRadar } from "@nivo/radar";

interface OWASPRadarProps {
  data: { category: string; score: number }[];
}

const defaultData: OWASPRadarProps["data"] = [
  { category: "Injection", score: 85 },
  { category: "Broken Auth", score: 70 },
  { category: "Sensitive Data", score: 60 },
  { category: "XXE", score: 90 },
  { category: "Broken Access", score: 55 },
  { category: "Misconfig", score: 45 },
  { category: "XSS", score: 75 },
  { category: "Insecure Deser.", score: 80 },
  { category: "Known Vulns", score: 65 },
  { category: "Insuff. Logging", score: 40 },
];

export function OWASPRadar({ data = defaultData }: Partial<OWASPRadarProps>) {
  return (
    <div style={{ height: 400 }}>
      <ResponsiveRadar
        data={data}
        keys={["score"]}
        indexBy="category"
        maxValue={100}
        margin={{ top: 40, right: 80, bottom: 40, left: 80 }}
        borderColor={{ from: "color" }}
        gridLabelOffset={16}
        gridShape="circular"
        gridLevels={5}
        dotSize={8}
        dotColor={{ theme: "background" }}
        dotBorderWidth={2}
        dotBorderColor={{ from: "color" }}
        colors={["#4ade80"]}
        fillOpacity={0.2}
        blendMode="normal"
        animate
        theme={{
          text: {
            fill: "#a1a1aa",
            fontSize: 11,
          },
          grid: {
            line: {
              stroke: "#27272a",
              strokeWidth: 1,
            },
          },
          tooltip: {
            container: {
              background: "#18181b",
              color: "#e4e4e7",
              fontSize: 12,
              borderRadius: "6px",
              border: "1px solid #27272a",
            },
          },
        }}
      />
    </div>
  );
}
