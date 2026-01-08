
'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PhoneIncoming, PhoneOff, Mic } from 'lucide-react';
import { SpectralVisualizer } from './spectral-visualizer';
import { calculateRealTimeTrustScore } from '@/ai/flows/calculate-real-time-trust-score';
import { CriticalAlert } from './critical-alert';
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { analyzeAudioForDeepfake } from '@/ai/flows/analyze-audio-for-deepfake';
import { useFirebase } from '@/firebase';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { collection, serverTimestamp } from 'firebase/firestore';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
} from "@/components/ui/chart"
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Legend, Line } from "recharts"
import { AlertTriangle } from 'lucide-react';


const CRITICAL_THRESHOLD = 50; // Raised threshold to be more sensitive
const ANALYSIS_INTERVAL_MS = 250; // Process audio in 250ms chunks

type AnomalyLog = {
    artifactType: string;
    timestamp: number;
};

// Exponential Moving Average (EMA) implementation for smoothing scores
class ScoreStabilizer {
    private smoothedScore: number | null = null;
    private alpha: number;

    constructor(alpha = 0.3) {
        this.alpha = alpha; // Smoothing factor
    }

    update(newScore: number): number {
        if (this.smoothedScore === null) {
            this.smoothedScore = newScore;
        } else {
            this.smoothedScore = (this.alpha * newScore) + ((1 - this.alpha) * this.smoothedScore);
        }
        return this.smoothedScore;
    }
    
    get(): number {
        return this.smoothedScore === null ? 100 : this.smoothedScore;
    }

    reset() {
        this.smoothedScore = null;
    }
}


const ForensicView = ({ identityScore, livenessScore, artifacts }: { identityScore: number, livenessScore: number, artifacts: string[] }) => {
    const isVetoActive = livenessScore < 50; // Liveness check has strong veto power
  
    return (
        <div className="w-full">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Left Side: Voice Match (The "Identity" score) */}
                <div className="bg-card/50 p-6 rounded-2xl border border-border">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-medium text-foreground">Voice Identity Match</h3>
                        <span className={`font-bold text-xl ${isVetoActive ? 'text-muted-foreground/50' : 'text-green-400'}`}>{Math.round(identityScore)}%</span>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">Frequency & Timbre match analysis.</p>
                    <div className="w-full bg-muted h-3 rounded-full overflow-hidden">
                        <div className={`${isVetoActive ? 'bg-muted-foreground/50' : 'bg-green-500'} h-full transition-all duration-300`} style={{ width: `${identityScore}%` }}></div>
                    </div>
                    <p className="mt-4 text-xs text-muted-foreground font-mono italic">
                        {isVetoActive ? 'Result: Overridden by Liveness Veto.' : 'Result: Voice sounds authentic.'}
                    </p>
                </div>

                {/* Right Side: Liveness Detection (The real truth) */}
                <div className={`bg-card/50 p-6 rounded-2xl border ${isVetoActive ? 'border-2 border-destructive' : 'border-border'} relative overflow-hidden transition-all`}>
                    {isVetoActive && (
                        <div className="absolute top-0 right-0 bg-destructive text-destructive-foreground px-3 py-1 text-xs font-bold uppercase tracking-widest animate-pulse">
                            Veto Active
                        </div>
                    )}
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-medium text-foreground">Biological Liveness</h3>
                        <span className={`font-bold text-xl ${isVetoActive ? 'text-destructive' : 'text-green-400'}`}>{Math.round(livenessScore)}%</span>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">Jitter, Shimmer & Phase analysis.</p>
                    <div className="w-full bg-muted h-3 rounded-full overflow-hidden">
                        <div className={`${isVetoActive ? 'bg-destructive' : 'bg-green-500'} h-full transition-all duration-300`} style={{ width: `${livenessScore}%` }}></div>
                    </div>
                    {isVetoActive && artifacts.length > 0 && (
                        <ul className="mt-6 space-y-2">
                            {artifacts.map((a, i) => (
                                <li key={i} className="flex items-center gap-2 text-sm text-destructive capitalize">
                                    <AlertTriangle size={14} /> {a.replace(/_/g, ' ')}
                               </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
};

const chartConfig = {
  acoustic: {
    label: "Acoustic",
    color: "hsl(var(--chart-2))",
  },
  liveness: {
    label: "Liveness",
    color: "hsl(var(--chart-1))",
  },
  final: {
    label: "Trust Score",
    color: "hsl(var(--primary))",
  }
}

export function LiveCallPanel() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [trustScore, setTrustScore] = useState(100);
  const [acousticScore, setAcousticScore] = useState(100);
  const [livenessScore, setLivenessScore] = useState(100);
  const [showCriticalAlert, setShowCriticalAlert] = useState(false);
  const [scoreHistory, setScoreHistory] = useState<{ time: number; acoustic: number; liveness: number; final: number; }[]>([]);
  const [anomalyLog, setAnomalyLog] = useState<AnomalyLog[]>([]);
  const [hasMicPermission, setHasMicPermission] = useState(false);
  
  const analysisIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // Refs for score stabilizers
  const trustScoreStabilizer = useRef(new ScoreStabilizer(0.2)).current;
  const acousticScoreStabilizer = useRef(new ScoreStabilizer(0.3)).current;
  const livenessScoreStabilizer = useRef(new ScoreStabilizer(0.3)).current;

  const { toast } = useToast();
  const { firestore, user } = useFirebase();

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

  const processAudioChunk = async (audioBlob: Blob) => {
    audioChunksRef.current.push(audioBlob);
    const reader = new FileReader();
    reader.readAsDataURL(audioBlob);
    reader.onloadend = async () => {
      const audioDataUri = reader.result as string;

      try {
        const localAnalysis = await analyzeAudioForDeepfake({ audioDataUri });
        
        let finalAcousticScore = localAnalysis.acousticScore;
        let finalLivenessScore = localAnalysis.livenessScore;
        
        if (localAnalysis.artifactType !== 'none') {
            setAnomalyLog(prev => [...prev, { artifactType: localAnalysis.artifactType, timestamp: timeRef.current }]);
        }
        
        // This is the core "Veto" logic.
        // The final score is a weighted average, but the Liveness check has a much heavier impact.
        // A low liveness score will tank the final score, regardless of how good the voice match is.
        const finalScore = (finalAcousticScore * 0.3) + (finalLivenessScore * 0.7);
        
        // Update raw scores and smoothed scores
        const smoothedAcoustic = acousticScoreStabilizer.update(finalAcousticScore);
        const smoothedLiveness = livenessScoreStabilizer.update(finalLivenessScore);
        const smoothedTrust = trustScoreStabilizer.update(finalScore);

        setTrustScore(smoothedTrust);
        setAcousticScore(smoothedAcoustic);
        setLivenessScore(smoothedLiveness);

        setScoreHistory(prev => {
          const newHistory = [...prev, { time: timeRef.current, acoustic: smoothedAcoustic, liveness: smoothedLiveness, final: smoothedTrust }];
          timeRef.current += ANALYSIS_INTERVAL_MS / 1000;
          const maxHistoryLength = 50;
          return newHistory.length > maxHistoryLength ? newHistory.slice(newHistory.length - maxHistoryLength) : newHistory;
        });

        if (smoothedTrust < CRITICAL_THRESHOLD && !showCriticalAlert) {
          setShowCriticalAlert(true);
        }

      } catch (error) {
        console.error("Error processing audio chunk:", error);
      }
    };
  };

  const startAnalysis = async () => {
    let stream = streamRef.current;
    if (!hasMicPermission || !stream) {
      stream = await getMicPermission();
    }
    
    if (!stream) return;

    setIsAnalyzing(true);
    
    // Reset stabilizers and scores
    trustScoreStabilizer.reset();
    acousticScoreStabilizer.reset();
    livenessScoreStabilizer.reset();
    setTrustScore(100);
    setAcousticScore(100);
    setLivenessScore(100);

    setScoreHistory([]);
    setAnomalyLog([]);
    audioChunksRef.current = [];
    timeRef.current = 0;

    mediaRecorderRef.current = new MediaRecorder(stream);
    
    mediaRecorderRef.current.ondataavailable = (event) => {
      if (event.data.size > 0) processAudioChunk(event.data);
    };
    
    mediaRecorderRef.current.start(ANALYSIS_INTERVAL_MS);
  };

  const stopAnalysis = () => {
    setIsAnalyzing(false);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.onstop = saveRecordingToHistory;
      mediaRecorderRef.current.stop();
    } else {
        saveRecordingToHistory();
    }
  };
  
  const saveRecordingToHistory = () => {
    if (!firestore || !user || scoreHistory.length === 0) return;
  
    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
    const audioUrl = audioBlob.size > 0 ? URL.createObjectURL(audioBlob) : undefined;
  
    const avgScore = Math.round(trustScoreStabilizer.get());
    let verdict: "Trusted" | "Suspicious" | "Compromised" = "Trusted";
    if (avgScore < 80) verdict = "Suspicious";
    if (avgScore < 50) verdict = "Compromised";
  
    const artifactCounts = anomalyLog.reduce((acc, log) => {
      acc[log.artifactType] = (acc[log.artifactType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  
    const topArtifact = Object.keys(artifactCounts).reduce((a, b) => artifactCounts[a] > artifactCounts[b] ? a : b, 'none');

    const detections = anomalyLog.map(log => ({
      startTime: Math.max(0, log.timestamp - 0.25),
      endTime: log.timestamp + 0.25,
      label: log.artifactType.replace(/_/g, ' ')
    }));
  
    const recordingsRef = collection(firestore, 'users', user.uid, 'recordings');
    addDocumentNonBlocking(recordingsRef, {
      userId: user.uid,
      caller: "Unknown Caller",
      timestamp: serverTimestamp(),
      avgScore,
      verdict,
      audioUrl,
      topArtifact: topArtifact === 'none' ? undefined : topArtifact,
      detections,
    });
  
    toast({
      title: "Call Saved",
      description: `The call analysis has been saved to your history with an average score of ${avgScore}.`,
    });
  };

  useEffect(() => {
    getMicPermission();
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
      if (analysisIntervalRef.current) clearInterval(analysisIntervalRef.current);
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
        
        <ForensicView 
            identityScore={acousticScore} 
            livenessScore={livenessScore}
            artifacts={[...new Set(anomalyLog.map(log => log.artifactType))]} // Pass unique artifacts
        />

        <div className="w-full h-64">
           <ChartContainer config={chartConfig} className="w-full h-full">
              <AreaChart data={scoreHistory} margin={{ top: 5, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" unit="s" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={{ stroke: 'hsl(var(--muted-foreground))' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={{ stroke: 'hsl(var(--muted-foreground))' }} />
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent indicator="dot" />}
                />
                <Area type="monotone" dataKey="acoustic" stroke={chartConfig.acoustic.color} fill={chartConfig.acoustic.color} fillOpacity={0.1} name="Acoustic" stackId="1" />
                <Area type="monotone" dataKey="liveness" stroke={chartConfig.liveness.color} fill={chartConfig.liveness.color} fillOpacity={0.2} name="Liveness" stackId="1" />
                <Line type="monotone" dataKey="final" stroke={chartConfig.final.color} strokeWidth={3} name="Trust Score" dot={false} />
                <Legend />
              </AreaChart>
            </ChartContainer>
        </div>
        
        <div className="flex flex-col items-center justify-center gap-4 w-full">
            <p className="text-sm text-muted-foreground -mb-2">Real-time Spectral Activity</p>
            <SpectralVisualizer isAnalyzing={isAnalyzing} />
             <Button
              onClick={isAnalyzing ? stopAnalysis : startAnalysis}
              size="lg"
              variant={isAnalyzing ? 'destructive' : 'default'}
              className="w-full max-w-sm mt-4"
              disabled={!hasMicPermission}
            >
              {isAnalyzing ? <PhoneOff className="mr-2 h-5 w-5" /> : <PhoneIncoming className="mr-2 h-5 w-5" />}
              {isAnalyzing ? 'Stop Analysis' : 'Start Analysis'}
            </Button>
        </div>

        {!isAnalyzing && !hasMicPermission && (
            <Alert variant="default" className="w-full">
                <Mic className="h-4 w-4" />
                <AlertTitle>Microphone Access Required</AlertTitle>
                <AlertDescription>
                Please grant microphone permission to enable real-time deepfake detection.
                </AlertDescription>
            </Alert>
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
