"use client";

import { cn } from "@/lib/utils";
import React from 'react';

const Bar = ({ height, index }: { height: number, index: number }) => (
  <div
    className="w-1 rounded-full bg-primary/50"
    style={{
      height: `${height}%`,
      animation: `wave 1.5s ease-in-out ${index * 0.1}s infinite`,
    }}
  />
);

export function SpectralVisualizer({ isAnalyzing }: SpectralVisualizerProps) {
  const bars = Array.from({ length: 40 }, (_, i) => {
    const mid = 20;
    const dist = Math.abs(i - mid);
    const baseHeight = 100 - (dist * 3.5);
    return Math.max(10, baseHeight - Math.random() * 20);
  });

  return (
    <>
      <style>
        {`
          @keyframes wave {
            0%, 100% { transform: scaleY(1); }
            50% { transform: scaleY(0.3); }
          }
        `}
      </style>
      <div
        className={cn(
          "flex items-end justify-center h-40 w-full max-w-sm gap-1 transition-opacity duration-500",
          isAnalyzing ? "opacity-100" : "opacity-20"
        )}
      >
        {isAnalyzing ? (
           bars.map((height, index) => <Bar key={index} height={height} index={index} />)
        ) : (
           bars.map((_, index) => (
             <div key={index} style={{height: `${bars[index]}%`}} className="w-1 rounded-full bg-muted-foreground/30 transition-all" />
          ))
        )}
      </div>
    </>
  );
}
