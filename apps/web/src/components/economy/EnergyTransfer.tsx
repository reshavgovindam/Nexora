"use client";

import { useId } from "react";
import { formatEther } from "viem";

interface Point {
  x: number;
  y: number;
}

interface Props {
  from: Point;
  to: Point;
  amount: bigint;
  color: string;
}

export default function EnergyTransfer({
  from,
  to,
  amount,
  color,
}: Props) {
  const glowId = useId();

  const controlX = (from.x + to.x) / 2
    + (to.y - from.y) * 0.35;

  const controlY = (from.y + to.y) / 2
    - (to.x - from.x) * 0.35;

  const path = `
    M ${from.x} ${from.y}
    Q ${controlX} ${controlY}
      ${to.x} ${to.y}
  `;

  return (
    <g
      pointerEvents="none"
      aria-hidden="true"
      className="motion-reduce:hidden"
    >
      <defs>
        <filter id={glowId}>
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>

      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeDasharray="5 7"
        opacity="0.65"
      >
        <animate
          attributeName="opacity"
          values="0;0.8;0.8;0"
          dur="4s"
          fill="freeze"
        />
      </path>

      {Array.from({ length: 18 }, (_, index) => (
        <g key={index} opacity="0">
          <circle
            r={index === 0 ? 12 : 5}
            fill={color}
            opacity="0.45"
            filter={`url(#${glowId})`}
          />

          <circle
            r={index === 0 ? 4 : 2}
            fill={color}
          />

          <animateMotion
            path={path}
            dur="2.2s"
            begin={`${index * 0.065}s`}
            fill="freeze"
          />

          <animate
            attributeName="opacity"
            values="0;1;1;0"
            dur="2.2s"
            begin={`${index * 0.065}s`}
            fill="freeze"
          />
        </g>
      ))}

      <text
        x={controlX}
        y={controlY - 20}
        fill={color}
        textAnchor="middle"
        fontSize="12"
        letterSpacing="2"
        opacity="0"
      >
        {formatEther(amount)} ETH

        <animate
          attributeName="opacity"
          values="0;1;1;0"
          dur="4s"
          fill="freeze"
        />
      </text>

      <circle
        cx={to.x}
        cy={to.y}
        r="10"
        fill="none"
        stroke={color}
        opacity="0"
      >
        <animate
          attributeName="r"
          values="10;100"
          begin="2.2s"
          dur="1.4s"
          fill="freeze"
        />

        <animate
          attributeName="opacity"
          values="0;0.8;0"
          begin="2.2s"
          dur="1.4s"
          fill="freeze"
        />
      </circle>
    </g>
  );
}
