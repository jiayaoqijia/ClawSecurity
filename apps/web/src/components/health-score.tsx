"use client";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Label,
} from "recharts";

interface HealthScoreProps {
  score: number;
}

export function HealthScore({ score }: HealthScoreProps) {
  const data = [
    { name: "score", value: score },
    { name: "remaining", value: 100 - score },
  ];

  const color =
    score >= 80
      ? "hsl(142, 76%, 36%)"
      : score >= 60
        ? "hsl(45, 93%, 47%)"
        : "hsl(0, 84%, 60%)";

  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          startAngle={180}
          endAngle={0}
          innerRadius={60}
          outerRadius={80}
          paddingAngle={0}
          dataKey="value"
          stroke="none"
        >
          <Cell fill={color} />
          <Cell fill="hsl(0, 0%, 20%)" />
          <Label
            value={score}
            position="center"
            className="fill-foreground text-3xl font-bold"
          />
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
}
