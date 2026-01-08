"use client";

import { useEffect, useState } from "react";

type TrustMeterProps = {
  score: number;
};

export function TrustMeter({ score }: TrustMeterProps) {
  const [displayScore, setDisplayScore] = useState(score);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setDisplayScore(score));
    return () => cancelAnimationFrame(frame);
  }, [score]);

  const getScoreColor = (s: number) => {
    if (s < 20) return "hsl(var(--destructive))";
    if (s < 50) return "hsl(38, 92%, 50%)"; // Orange
    if (s < 80) return "hsl(48, 93%, 55%)"; // Yellow
    return "hsl(142, 71%, 45%)"; // Green
  };

  const color = getScoreColor(displayScore);
  const radius = 80;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (displayScore / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center w-52 h-52">
      <svg className="w-full h-full" viewBox="0 0 200 200">
        <circle
          cx="100"
          cy="100"
          r={radius}
          fill="none"
          stroke="hsl(var(--muted))"
          strokeWidth="20"
        />
        <circle
          cx="100"
          cy="100"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="20"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          transform="rotate(-90 100 100)"
          style={{ transition: "stroke-dashoffset 0.5s ease-out, stroke 0.5s ease-out" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-5xl font-bold" style={{ color, transition: 'color 0.5s ease-out' }}>
          {Math.round(displayScore)}
        </span>
        <span className="text-sm font-medium text-muted-foreground">Trust Score</span>
      </div>
    </div>
  );
}
