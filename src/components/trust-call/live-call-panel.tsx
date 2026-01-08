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
} from "@/components/ui/chart"
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, Line } from "recharts"
import { AlertTriangle } from 'lucide-react';


const CRITICAL_THRESHOLD = 40;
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

    reset() {
        this.smoothedScore = null;
    }
}


const ForensicView = ({ identityScore, livenessScore, artifacts }: { identityScore: number, livenessScore: number, artifacts: string[] }) => {
    const isVetoActive = livenessScore < CRITICAL_THRESHOLD;
  
    return (
        <div className="w-full">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Left Side: Voice Match (The "Identity" score) */}
                <div className="bg-card/50 p-6 rounded-2xl border border-border">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-medium text-foreground">Voice Identity Match</h3>
                        <span className={`font-bold text-xl ${isVetoActive ? 'text-muted-foreground' : 'text-green-400'}`}>{Math.round(identityScore)}%</span>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">Frequency & Timbre match with User Profile.</p>
                    <div className="w-full bg-muted h-3 rounded-full overflow-hidden">
                        <div className={`${isVetoActive ? 'bg-muted-foreground' : 'bg-green-500'} h-full transition-all duration-300`} style={{ width: `${identityScore}%` }}></div>
                    </div>
                    <p className="mt-4 text-xs text-muted-foreground font-mono italic">
                        {isVetoActive ? 'Result: Overridden by Liveness Veto.' : 'Result: AI mimicry is highly convincing.'}
                    </p>
                </div>

                {/* Right Side: Liveness Detection (The real truth) */}
                <div className={`bg-card/50 p-6 rounded-2xl border ${isVetoActive ? 'border-2 border-destructive' : 'border-border'} relative overflow-hidden`}>
                    {isVetoActive && (
                        <div className="absolute top-0 right-0 bg-destructive text-destructive-foreground px-3 py-1 text-xs font-bold uppercase tracking-widest">
                            Danger Detected
                        </div>
                    )}
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-medium text-foreground">Biological Liveness</h3>
                        <span className={`font-bold text-xl ${isVetoActive ? 'text-destructive' : 'text-green-400'}`}>{Math.round(livenessScore)}%</span>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4">Microscopic Phase & Breath-gap analysis.</p>
                    <div className="w-full bg-muted h-3 rounded-full overflow-hidden">
                        <div className={`${isVetoActive ? 'bg-destructive' : 'bg-green-500'} h-full transition-all duration-300`} style={{ width: `${livenessScore}%` }}></div>
                    </div>
                    {isVetoActive && artifacts.length > 0 && (
                        <ul className="mt-6 space-y-2">
                            {artifacts.map((a, i) => (
                                <li key={i} className="flex items-center gap-2 text-sm text-destructive">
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
  score: {
    label: "Raw Score",
    color: "hsl(var(--primary) / 0.5)",
  },
  smoothedScore: {
    label: "Smoothed Score",
    color: "hsl(var(--primary))",
  },
}

export function LiveCallPanel() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [trustScore, setTrustScore] = useState(100);
  const [acousticScore, setAcousticScore] = useState(100);
  const [livenessScore, setLivenessScore] = useState(100);
  const [showCriticalAlert, setShowCriticalAlert] = useState(false);
  const [scoreHistory, setScoreHistory] = useState<{ time: number; score: number, smoothedScore: number }[]>([]);
  const [anomalyLog, setAnomalyLog] = useState<AnomalyLog[]>([]);
  const [hasMicPermission, setHasMicPermission] = useState(false);
  
  const analysisIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // Refs for score stabilizers
  const trustScoreStabilizer = useRef(new ScoreStabilizer(0.2)).current;
  const acousticScoreStabilizer = useRef(new ScoreStabilizer(0.2)).current;
  const livenessScoreStabilizer = useRef(new ScoreStabilizer(0.2)).current;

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
            
            let heavyResult;
            try {
              heavyResult = await calculateRealTimeTrustScore({
                  deepfakeProbability: 1 - localAnalysis.overallTrustScore,
                  roboticArtifactScore: 0.9, 
              });
            } catch (e) {
                console.error("Heavy analysis failed, using fallback.", e);
                heavyResult = { trustScore: 40 }; // Fallback score
            }

            finalLivenessScore = Math.min(finalLivenessScore, heavyResult.trustScore);
        }
        
        const finalScore = (finalAcousticScore * 0.4) + (finalLivenessScore * 0.6);
        
        // Update raw scores and smoothed scores
        const smoothedTrust = trustScoreStabilizer.update(finalScore);
        const smoothedAcoustic = acousticScoreStabilizer.update(finalAcousticScore);
        const smoothedLiveness = livenessScoreStabilizer.update(finalLivenessScore);

        setTrustScore(smoothedTrust);
        setAcousticScore(smoothedAcoustic);
        setLivenessScore(smoothedLiveness);

        setScoreHistory(prev => {
          const newHistory = [...prev, { time: timeRef.current, score: finalScore, smoothedScore: smoothedTrust }];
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
  
    const avgScore = Math.round(scoreHistory.reduce((sum, item) => sum + item.smoothedScore, 0) / scoreHistory.length);
    let verdict: "Trusted" | "Suspicious" | "Compromised" = "Trusted";
    if (avgScore < 80) verdict = "Suspicious";
    if (avgScore < 50) verdict = "Compromised";
  
    const artifactCounts = anomalyLog.reduce((acc, log) => {
      acc[log.artifactType] = (acc[log.artifactType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  
    const topArtifact = Object.keys(artifactCounts).reduce((a, b) => artifactCounts[a] > artifactCounts[b] ? a : b, 'none');

    const detections = anomalyLog.map(log => ({
      startTime: log.timestamp - 0.5,
      endTime: log.timestamp + 0.5,
      label: log.artifactType.replace(/_/g, ' ')
    }));
  
    const recordingsRef = collection(firestore, 'users', user.uid, 'recordings');
    addDocumentNonBlocking(recordingsRef, {
      userId: user.uid,
      caller: "Unknown Caller",
      timestamp: serverTimestamp(),
      avgScore,
      verdict,
      audioUrl, // This will be a temporary blob URL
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
              <AreaChart data={scoreHistory} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" unit="s" tick={{ fill: 'hsl(var(--muted-foreground))' }} tickLine={{ stroke: 'hsl(var(--muted-foreground))' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fill: 'hsl(var(--muted-foreground))' }} tickLine={{ stroke: 'hsl(var(--muted-foreground))' }} />
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent indicator="dot" />}
                />
                <Area type="monotone" dataKey="score" stroke={chartConfig.score.color} fill={chartConfig.score.color} fillOpacity={0.2} name="Raw Score" />
                <Line type="monotone" dataKey="smoothedScore" stroke={chartConfig.smoothedScore.color} strokeWidth={3} name="Smoothed Score" dot={false} />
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

    