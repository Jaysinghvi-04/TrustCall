"use client";

import { useState, useEffect, useRef, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PhoneIncoming, PhoneOff } from 'lucide-react';
import { TrustMeter } from './trust-meter';
import { SpectralVisualizer } from './spectral-visualizer';
import { calculateRealTimeTrustScore } from '@/ai/flows/calculate-real-time-trust-score';
import { CriticalAlert } from './critical-alert';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

const CRITICAL_THRESHOLD = 20;

type ScoreHistory = {
  time: number;
  score: number;
};

export function LiveCallPanel() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [trustScore, setTrustScore] = useState(100);
  const [showCriticalAlert, setShowCriticalAlert] = useState(false);
  const [scoreHistory, setScoreHistory] = useState<ScoreHistory[]>([]);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeRef = useRef(0);

  const startAnalysis = () => {
    setIsAnalyzing(true);
    setTrustScore(100);
    setScoreHistory([]);
    timeRef.current = 0;

    intervalRef.current = setInterval(async () => {
      let deepfakeProbability = Math.random() * 0.1;
      let roboticArtifactScore = Math.random() * 0.05;

      // Occasionally simulate a potential threat
      if (Math.random() > 0.85) {
        deepfakeProbability = Math.random() * 0.5 + 0.2; // 0.2 to 0.7
        roboticArtifactScore = Math.random() * 0.4 + 0.1; // 0.1 to 0.5
      }
      
      // Occasionally simulate a critical threat
      if (Math.random() > 0.95) {
        deepfakeProbability = Math.random() * 0.4 + 0.6; // 0.6 to 1.0
        roboticArtifactScore = Math.random() * 0.5 + 0.5; // 0.5 to 1.0
      }

      try {
        const result = await calculateRealTimeTrustScore({
          deepfakeProbability,
          roboticArtifactScore,
        });

        const newScore = result.trustScore;
        setTrustScore(newScore);

        setScoreHistory(prev => {
          const newHistory = [...prev, { time: timeRef.current, score: newScore }];
          // Keep only last 30 data points
          return newHistory.length > 30 ? newHistory.slice(newHistory.length - 30) : newHistory;
        });

        if (newScore < CRITICAL_THRESHOLD) {
          setShowCriticalAlert(true);
        }

        timeRef.current += 1;

      } catch (error) {
        console.error("Error calculating trust score:", error);
        // In case of error, stop analysis
        stopAnalysis();
      }
    }, 1000); // Analyze every second
  };

  const stopAnalysis = () => {
    setIsAnalyzing(false);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Live Call Analysis</CardTitle>
        <CardDescription>
          {isAnalyzing ? "Actively monitoring call for deepfake signatures." : "Start analysis to monitor a call."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-8 pt-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
            <div className="flex flex-col items-center justify-center gap-4">
                <TrustMeter score={trustScore} />
                <Button
                  onClick={isAnalyzing ? stopAnalysis : startAnalysis}
                  size="lg"
                  variant={isAnalyzing ? 'destructive' : 'default'}
                  className="w-48"
                >
                  {isAnalyzing ? (
                    <>
                      <PhoneOff className="mr-2 h-5 w-5" />
                      Stop Analysis
                    </>
                  ) : (
                    <>
                      <PhoneIncoming className="mr-2 h-5 w-5" />
                      Start Analysis
                    </>
                  )}
                </Button>
            </div>
            <div className="flex flex-col items-center justify-center gap-4 min-h-[250px] md:min-h-0">
                <p className="text-sm text-muted-foreground">Spectral Activity</p>
                <SpectralVisualizer isAnalyzing={isAnalyzing} />
            </div>
        </div>

        {scoreHistory.length > 1 && (
          <div className="w-full h-64 mt-8">
            <h3 className="text-lg font-semibold mb-4 text-center">Trust Score Over Time</h3>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreHistory}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="time" unit="s" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{fill: 'hsl(var(--muted))'}}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "var(--radius)"
                  }}
                />
                <Bar dataKey="score" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

      </CardContent>
      <CriticalAlert
        open={showCriticalAlert}
        onOpenChange={setShowCriticalAlert}
        score={trustScore}
      />
    </Card>
  );
}
