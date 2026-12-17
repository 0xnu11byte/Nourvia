import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { estimateDemand } from "@/lib/api";
import type { Features } from "@/lib/types";
import { useReducedMotion } from "motion/react";
export default function Chart({
  view,
  planned,
}: {
  view: Features & {
    estimate: number;
    registered: number;
    low: number;
    high: number;
  };
  planned: number;
}) {
  const reduced = useReducedMotion();
  const data = [0.6, 0.8, 1, 1.2, 1.4].map((x) => {
    const registrations = Math.round(x * view.registered),
      estimate = estimateDemand({ ...view, registered: registrations });
    return {
      registrations,
      range: [
        Math.max(0, estimate - 10),
        Math.min(registrations, estimate + 10),
      ],
      estimate,
    };
  });
  return (
    <>
      <div style={{ height: 240 }}>
        <ResponsiveContainer minWidth={0}>
          <AreaChart
            data={data}
            margin={{ top: 16, right: 20, left: -14, bottom: 8 }}
          >
            <CartesianGrid vertical={false} stroke="#dbe8df" />
            <XAxis dataKey="registrations" />
            <YAxis />
            <Tooltip />
            <Area
              dataKey="range"
              fill="#a9edab"
              stroke="none"
              fillOpacity={0.66}
              isAnimationActive={!reduced}
            />
            <Area
              dataKey="estimate"
              stroke="#126443"
              fill="none"
              strokeWidth={3}
              dot
              isAnimationActive={!reduced}
            />
            <ReferenceLine
              x={view.registered}
              stroke="#126443"
              strokeDasharray="4 5"
            />
            <ReferenceLine
              y={planned}
              stroke="#ab6012"
              strokeDasharray="4 5"
              ifOverflow="extendDomain"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p>
        Registrations vs. diners · Shading shows the forecast range. Amber marks
        the plan. Surrounding values illustrate sensitivity to registrations.
      </p>
    </>
  );
}
