"use client";

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PhoneIncoming, PhoneOff, Mic } from 'lucide-react';
import { TrustMeter } from './trust-meter';
import { SpectralVisualizer } from './spectral-visualizer';
import { calculateRealTimeTrustScore } from '@/ai/flows/calculate-real-time-trust-score';
import { CriticalAlert } from './critical-alert';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';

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
  const [hasMicPermission, setHasMicPermission] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const { toast } = useToast();

  const getMicPermission = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setHasMicPermission(true);
      return stream;
    } catch (error) {
      console.error('Error accessing microphone:', error);
      setHasMicPermission(false);
      toast({
        variant: 'destructive',
        title: 'Microphone Access Denied',
        description: 'Please enable microphone permissions in your browser settings.',
      });
      return null;
    }
  };

  const startAnalysis = async () => {
    let stream = streamRef.current;
    if (!stream) {
      stream = await getMicPermission();
    }
    
    if (!stream) {
        return;
    }

    setIsAnalyzing(true);
    setTrustScore(100);
    setScoreHistory([]);
    timeRef.current = 0;

    mediaRecorderRef.current = new MediaRecorder(stream);
    mediaRecorderRef.current.start();

    mediaRecorderRef.current.ondataavailable = async (event) => {
      // For this simulation, we'll continue using the random score generation
      // but in a real scenario, you would send event.data to the backend.
    };

    // Keep the simulation for now
    intervalRef.current = setInterval(async () => {
      let deepfakeProbability = Math.random() * 0.1;
      let roboticArtifactScore = Math.random() * 0.05;

      if (Math.random() > 0.85) {
        deepfakeProbability = Math.random() * 0.5 + 0.2;
        roboticArtifactScore = Math.random() * 0.4 + 0.1;
      }
      
      if (Math.random() > 0.95) {
        deepfakeProbability = Math.random() * 0.4 + 0.6;
        roboticArtifactScore = Math.random() * 0.5 + 0.5;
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
          return newHistory.length > 30 ? newHistory.slice(newHistory.length - 30) : newHistory;
        });

        if (newScore < CRITICAL_THRESHOLD) {
          setShowCriticalAlert(true);
        }

        timeRef.current += 1;

      } catch (error) {
        console.error("Error calculating trust score:", error);
        stopAnalysis();
      }
    }, 1000);
  };

  const stopAnalysis = () => {
    setIsAnalyzing(false);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }
    setHasMicPermission(false);
  };
  
  useEffect(() => {
    return () => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
        }
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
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

        {!isAnalyzing && !hasMicPermission && (
            <Alert variant="default" className="w-full max-w-md">
                <Mic className="h-4 w-4" />
                <AlertTitle>Microphone Access</AlertTitle>
                <AlertDescription>
                Click "Start Analysis" to enable your microphone for real-time deepfake detection.
                </AlertDescription>
            </Alert>
        )}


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
