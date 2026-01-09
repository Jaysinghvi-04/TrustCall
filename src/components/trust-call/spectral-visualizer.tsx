
"use client";

import { cn } from "@/lib/utils";
import React, { useState, useEffect } from 'react';

type SpectralVisualizerProps = {
  isAnalyzing: boolean;
};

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
  const [bars, setBars] = useState<number[]>([]);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;

    const generateBars = () => {
        return Array.from({ length: 50 }, (_, i) => {
            const mid = 25;
            const dist = Math.abs(i - mid);
            const baseHeight = 100 - (dist * 3);
            return Math.max(10, baseHeight - Math.random() * 20);
        });
    };
    
    // Set initial state of bars when component mounts
    if (bars.length === 0) {
      setBars(generateBars());
    }

    let intervalId: NodeJS.Timeout | null = null;
    if (isAnalyzing) {
      intervalId = setInterval(() => {
        setBars(generateBars());
      }, 500);
    } else {
      // Clear interval if not analyzing
      if (intervalId) {
        clearInterval(intervalId);
      }
    }

    return () => {
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [isAnalyzing, isMounted]);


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
          "flex items-end justify-center h-40 w-full max-w-lg gap-1 transition-opacity duration-500",
          isAnalyzing ? "opacity-100" : "opacity-20"
        )}
      >
        {isAnalyzing && isMounted ? (
           bars.map((height, index) => <Bar key={index} height={height} index={index} />)
        ) : (
           bars.map((height, index) => (
             <div key={index} style={{height: `${height}%`}} className="w-1 rounded-full bg-muted-foreground/30 transition-all" />
          ))
        )}
      </div>
    </>
  );
}
