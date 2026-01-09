'use client';
import React, { useMemo, useRef, useEffect, useState } from 'react';
import WavesurferPlayer, { type WaveSurferInstance } from '@wavesurfer/react';
import Spectrogram from 'wavesurfer.js/dist/plugins/spectrogram.esm.js';
import Regions, { type Region } from 'wavesurfer.js/dist/plugins/regions.esm.js';

type Detection = {
  startTime: number;
  endTime: number;
  label: string;
};

type ForensicPlayerProps = {
  audioUrl?: string;
  detections: Detection[];
};

const ForensicPlayer = ({ audioUrl, detections }: ForensicPlayerProps) => {
  const [wavesurfer, setWavesurfer] = useState<WaveSurferInstance | null>(null);
  const spectrogramContainerRef = useRef<HTMLDivElement>(null);

  // 1. Memoize plugins to prevent re-renders
  const plugins = useMemo(() => {
    return [
        Regions.create(),
        Spectrogram.create({
            labels: true,
            height: 150,
        }),
    ];
  }, []);

  const onReady = (ws: WaveSurferInstance) => {
    setWavesurfer(ws);
    
    if (spectrogramContainerRef.current) {
        ws.plugins.spectrogram.setOptions({
            container: spectrogramContainerRef.current,
        });
    }

    // 2. Automatically highlight "Suspect Regions" from your backend
    if (detections && ws.plugins.regions) {
      detections.forEach((item) => {
        ws.plugins.regions.addRegion({
          start: item.startTime,
          end: item.endTime,
          color: 'rgba(255, 0, 0, 0.2)', // Red for AI artifacts
          drag: false,
          resize: false,
          content: item.label,
        });
      });
    }
  };

  useEffect(() => {
    // This is a fallback to initialize spectrogram if the container is ready later
    if (spectrogramContainerRef.current && wavesurfer && !wavesurfer.plugins.spectrogram.container) {
        wavesurfer.plugins.spectrogram.setOptions({
            container: spectrogramContainerRef.current,
        });
    }
  }, [wavesurfer]);

  if (!audioUrl) {
    return (
        <div className="bg-muted/30 p-4 rounded-xl text-center">
            <p className="text-sm text-muted-foreground">Audio playback is not available for this entry.</p>
        </div>
    );
  }

  return (
    <div className="bg-muted/30 p-4 rounded-xl">
      <WavesurferPlayer
        height={100}
        waveColor="hsl(var(--primary) / 0.5)"
        progressColor="hsl(var(--primary))"
        url={audioUrl}
        plugins={plugins}
        onReady={onReady}
      />
      {/* This div is where the spectrogram will be rendered */}
      <div ref={spectrogramContainerRef} className="mt-2 rounded border border-border overflow-hidden" />

      <div className="flex flex-wrap gap-4 mt-4 text-xs font-mono">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-red-500/50"></span> Phase Discontinuity
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-sm bg-yellow-500/50"></span> Unnatural Pitch
        </div>
      </div>
    </div>
  );
};

export default ForensicPlayer;
