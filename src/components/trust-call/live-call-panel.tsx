

"use client";

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PhoneIncoming, PhoneOff, Mic, Shield, Zap } from 'lucide-react';
import { TrustMeter } from './trust-meter';
import { SpectralVisualizer } from './spectral-visualizer';
import { calculateRealTimeTrustScore } from '@/ai/flows/calculate-real-time-trust-score';
import { CriticalAlert } from './critical-alert';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { analyzeAudioForDeepfake, type AnalyzeAudioForDeepfakeOutput } from '@/ai/flows/analyze-audio-for-deepfake';
import { useFirebase } from '@/firebase';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { collection, serverTimestamp } from 'firebase/firestore';

const CRITICAL_THRESHOLD = 40;
const ANOMALY_THRESHOLD = 0.8; // Stricter threshold to trigger heavy analysis more often
const ANALYSIS_INTERVAL_MS = 250; // Process audio in 250ms chunks

// As per the 2026 Scoring Weights Table (Stricter weights)
// Re-balanced to more heavily penalize anomalies as per expert feedback.
const WEIGHTS = {
    // Phase Coherence / Spectral Integrity is given more weight
    SPECTRAL: 0.65, 
    // Physiological Liveness
    LIVENESS: 0.35,
};

type ScoreHistory = {
  time: number;
  score: number;
  acoustic: number;
  liveness: number;
};

type AnomalyLog = {
    artifactType: string;
    timestamp: number;
};

const ScoreCard = ({ title, score, icon: Icon }: { title: string, score: number, icon: React.ElementType }) => (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-muted p-4">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Icon className="h-4 w-4" />
        <span>{title}</span>
      </div>
      <p className="text-4xl font-bold text-foreground">{Math.round(score)}</p>
    </div>
  );

export function LiveCallPanel() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [trustScore, setTrustScore] = useState(100);
  const [acousticScore, setAcousticScore] = useState(100);
  const [livenessScore, setLivenessScore] = useState(100);
  const [showCriticalAlert, setShowCriticalAlert] = useState(false);
  const [scoreHistory, setScoreHistory] = useState<ScoreHistory[]>([]);
  const [anomalyLog, setAnomalyLog] = useState<AnomalyLog[]>([]);
  const [hasMicPermission, setHasMicPermission] = useState(false);
  
  const analysisIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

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
        const analysisResult = await analyzeAudioForDeepfake({ audioDataUri });
        
        const newAcousticScore = analysisResult.acousticScore;
        const newLivenessScore = analysisResult.livenessScore;

        // Compute the local weighted trust score
        let finalScore = (newAcousticScore * WEIGHTS.SPECTRAL) + (newLivenessScore * WEIGHTS.LIVENESS);

        // If a significant anomaly is detected, run the "heavy" forensic analysis (Pindrop simulation)
        // and apply pessimistic logic: take the *minimum* of the two scores.
        if (analysisResult.overallTrustScore < ANOMALY_THRESHOLD) {
            setAnomalyLog(prev => [...prev, { artifactType: analysisResult.artifactType, timestamp: timeRef.current }]);
            
            const heavyResult = await calculateRealTimeTrustScore({
                deepfakeProbability: 1 - analysisResult.overallTrustScore,
                roboticArtifactScore: analysisResult.artifactType !== 'none' ? 0.85 : 0.1,
            });
            // Pessimistic blending: take the lower of the two scores.
            finalScore = Math.min(finalScore, heavyResult.trustScore);
        }

        setTrustScore(finalScore);
        setAcousticScore(newAcousticScore);
        setLivenessScore(newLivenessScore);

        setScoreHistory(prev => {
          const newHistory = [...prev, { time: timeRef.current, score: finalScore, acoustic: newAcousticScore, liveness: newLivenessScore }];
          timeRef.current += ANALYSIS_INTERVAL_MS / 1000;
          return newHistory.length > 50 ? newHistory.slice(newHistory.length - 50) : newHistory;
        });

        if (finalScore < CRITICAL_THRESHOLD) {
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
    
    if (!stream) {
      return;
    }

    setIsAnalyzing(true);
    setTrustScore(100);
    setAcousticScore(100);
    setLivenessScore(100);
    setScoreHistory([]);
    setAnomalyLog([]);
    audioChunksRef.current = [];
    timeRef.current = 0;

    mediaRecorderRef.current = new MediaRecorder(stream);
    
    mediaRecorderRef.current.ondataavailable = (event) => {
      if (event.data.size > 0) {
        processAudioChunk(event.data);
      }
    };
    
    mediaRecorderRef.current.start(ANALYSIS_INTERVAL_MS);
  };

  const stopAnalysis = () => {
    setIsAnalyzing(false);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
      // onstop will trigger saveRecordingToHistory
    } else {
        saveRecordingToHistory();
    }
  };

  useEffect(() => {
    if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = saveRecordingToHistory;
    }
  }, [firestore, user, scoreHistory, anomalyLog]); // Add anomalyLog to dependencies
  
  const saveRecordingToHistory = () => {
    if (!firestore || !user || scoreHistory.length === 0) {
      return;
    }

    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
    const audioUrl = URL.createObjectURL(audioBlob);

    const avgScore = Math.round(scoreHistory.reduce((sum, item) => sum + item.score, 0) / scoreHistory.length);

    let verdict: "Trusted" | "Suspicious" | "Compromised";
    if (avgScore >= 80) {
        verdict = "Trusted";
    } else if (avgScore >= 50) {
        verdict = "Suspicious";
    } else {
        verdict = "Compromised";
    }
    
    // Find the most common artifact detected during the call
    const artifactCounts = anomalyLog.reduce((acc, log) => {
        acc[log.artifactType] = (acc[log.artifactType] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    const topArtifact = Object.keys(artifactCounts).reduce((a, b) => artifactCounts[a] > artifactCounts[b] ? a : b, 'none');

    const recordingsRef = collection(firestore, 'users', user.uid, 'recordings');
    addDocumentNonBlocking(recordingsRef, {
      userId: user.uid,
      caller: "Unknown Caller",
      timestamp: serverTimestamp(),
      avgScore: avgScore,
      verdict: verdict,
      audioUrl: audioUrl, // In a real app, this would be an S3/GCS URL after upload
      topArtifact: topArtifact,
    });

    toast({
        title: "Call Saved",
        description: `The call analysis has been saved to your history with an average score of ${avgScore}.`,
    });
  };

  useEffect(() => {
    getMicPermission();
    
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (analysisIntervalRef.current) {
        clearInterval(analysisIntervalRef.current);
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
            <div className="flex flex-col items-center justify-center gap-6">
                <TrustMeter score={trustScore} />
                <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
                    <ScoreCard title="Acoustic" score={acousticScore} icon={Zap} />
                    <ScoreCard title="Liveness" score={livenessScore} icon={Shield} />
                </div>
                 <Button
                  onClick={isAnalyzing ? stopAnalysis : startAnalysis}
                  size="lg"
                  variant={isAnalyzing ? 'destructive' : 'default'}
                  className="w-full max-w-sm"
                  disabled={!hasMicPermission}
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
            <div className="flex flex-col items-center justify-center gap-4 min-h-[350px] md:min-h-0">
                <p className="text-sm text-muted-foreground">Spectral Activity</p>
                <SpectralVisualizer isAnalyzing={isAnalyzing} />
            </div>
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


        {scoreHistory.length > 1 && (
          <div className="w-full h-80 mt-8">
            <h3 className="text-lg font-semibold mb-4 text-center">Score Consistency</h3>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreHistory}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="time" unit="s" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <YAxis domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{fill: 'hsl(var(--muted))'}}
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "var(--radius)"
                  }}
                />
                <Legend iconType="circle" />
                <Bar dataKey="acoustic" stackId="a" fill="hsl(var(--primary) / 0.6)" name="Acoustic" />
                <Bar dataKey="liveness" stackId="a" fill="hsl(var(--primary))" name="Liveness" radius={[4, 4, 0, 0]}/>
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
