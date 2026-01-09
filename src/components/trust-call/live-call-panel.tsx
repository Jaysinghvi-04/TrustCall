
'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PhoneIncoming, PhoneOff, UserCheck, UserX } from 'lucide-react';
import { TrustMeter } from './trust-meter';
import { CriticalAlert } from './critical-alert';
import { useToast } from "@/hooks/use-toast";
import { analyzeAudioForDeepfake } from '@/ai/flows/analyze-audio-for-deepfake';
import { useFirebase } from '@/firebase';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { collection, serverTimestamp } from 'firebase/firestore';
import { TrustPulseChart } from './trust-pulse-chart';


const CRITICAL_THRESHOLD = 50;
const ANALYSIS_INTERVAL_MS = 500; // Slower interval for more stable UX

type AnomalyLog = {
    artifactType: string;
    timestamp: number;
};

type ScoreHistory = {
  time: number;
  score: number;
}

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

export function LiveCallPanel() {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [callerTrustScore, setCallerTrustScore] = useState(100);
  const [scoreHistory, setScoreHistory] = useState<ScoreHistory[]>([]);
  const [isUserVerified, setIsUserVerified] = useState(true);
  const [showCriticalAlert, setShowCriticalAlert] = useState(false);
  const [anomalyLog, setAnomalyLog] = useState<AnomalyLog[]>([]);
  
  const analysisIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  const trustScoreStabilizer = useRef(new ScoreStabilizer(0.2)).current;

  const { toast } = useToast();
  const { firestore, user } = useFirebase();

  const processAudioChunk = async (audioBlob: Blob) => {
    audioChunksRef.current.push(audioBlob);
    const reader = new FileReader();
    reader.readAsDataURL(audioBlob);
    reader.onloadend = async () => {
      const audioDataUri = reader.result as string;

      try {
        // This simulates analyzing the EXTERNAL CALLER's audio stream
        const externalAnalysis = await analyzeAudioForDeepfake({ audioDataUri });
        
        if (externalAnalysis.artifactType !== 'none') {
            setAnomalyLog(prev => [...prev, { artifactType: externalAnalysis.artifactType, timestamp: timeRef.current }]);
        }
        
        const finalScore = (externalAnalysis.acousticScore * 0.3) + (externalAnalysis.livenessScore * 0.7);
        const smoothedTrust = trustScoreStabilizer.update(finalScore);

        setCallerTrustScore(smoothedTrust);
        setScoreHistory(prev => [...prev, { time: Date.now(), score: smoothedTrust }].slice(-120)); // Keep last 60 seconds (120 * 500ms)
        timeRef.current += ANALYSIS_INTERVAL_MS / 1000;

        if (smoothedTrust < CRITICAL_THRESHOLD && !showCriticalAlert) {
          setShowCriticalAlert(true);
        }

        // This simulates a separate check on the USER's own voiceprint
        // In a real app, this would come from a different stream analysis
        // We simulate a small chance of the user's voice not being recognized
        if (Math.random() < 0.05) { // 5% chance of "impersonation" warning
            setIsUserVerified(false);
        } else {
            setIsUserVerified(true);
        }

      } catch (error) {
        console.error("Error processing audio chunk:", error);
      }
    };
  };

  const startMonitoring = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Microphone Access Denied',
        description: 'Please enable microphone permissions in your browser settings.',
      });
      return;
    }

    setIsMonitoring(true);
    trustScoreStabilizer.reset();
    setCallerTrustScore(100);
    setScoreHistory([]);
    setIsUserVerified(true);
    setAnomalyLog([]);
    audioChunksRef.current = [];
    timeRef.current = 0;

    mediaRecorderRef.current = new MediaRecorder(streamRef.current);
    
    mediaRecorderRef.current.ondataavailable = (event) => {
      if (event.data.size > 0) processAudioChunk(event.data);
    };
    
    mediaRecorderRef.current.start(ANALYSIS_INTERVAL_MS);
  };

  const stopMonitoring = () => {
    setIsMonitoring(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.onstop = saveRecordingToHistory;
      mediaRecorderRef.current.stop();
    } else {
        saveRecordingToHistory();
    }
    if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }
  };
  
  const blobToDataURL = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  const saveRecordingToHistory = async () => {
    if (!firestore || !user || timeRef.current === 0) return;
  
    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
    const audioUrl = audioBlob.size > 0 ? await blobToDataURL(audioBlob) : undefined;
  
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
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
      if (analysisIntervalRef.current) clearInterval(analysisIntervalRef.current);
    };
  }, []);

  const uniqueArtifacts = [...new Set(anomalyLog.map(log => log.artifactType))];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Continuous Call Monitoring</CardTitle>
        <CardDescription>
          {isMonitoring ? "Actively monitoring call for deepfake signatures and voice anomalies." : "Begin monitoring to secure your call."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-8 pt-6">
        
        <div className='grid grid-cols-1 md:grid-cols-2 gap-8 w-full'>
            <div className='flex flex-col items-center gap-2'>
                <p className='text-sm font-medium text-muted-foreground'>External Caller Verification</p>
                <TrustMeter score={callerTrustScore} />
            </div>
            <div className="flex flex-col items-center justify-center gap-4 w-full">
                <div className={`flex items-center gap-2 w-full p-3 rounded-lg border ${isUserVerified ? 'bg-green-500/10 border-green-500/30' : 'bg-yellow-500/10 border-yellow-500/30'}`}>
                    {isUserVerified ? <UserCheck className="h-6 w-6 text-green-400" /> : <UserX className="h-6 w-6 text-yellow-400" />}
                    <div className='flex-1'>
                        <p className={`font-semibold ${isUserVerified ? 'text-green-300' : 'text-yellow-300'}`}>
                            Your Voiceprint
                        </p>
                        <p className={`text-xs ${isUserVerified ? 'text-green-400/80' : 'text-yellow-400/80'}`}>
                            {isUserVerified ? "Identity Verified" : "Low Similarity Detected"}
                        </p>
                    </div>
                    <div className={`text-lg font-bold ${isUserVerified ? 'text-green-400' : 'text-yellow-400'}`}>
                        {isUserVerified ? "MATCH" : "WARNING"}
                    </div>
                </div>

                <Button
                onClick={isMonitoring ? stopMonitoring : startMonitoring}
                size="lg"
                variant={isMonitoring ? 'destructive' : 'default'}
                className="w-full"
                >
                {isMonitoring ? <PhoneOff className="mr-2 h-5 w-5" /> : <PhoneIncoming className="mr-2 h-5 w-5" />}
                {isMonitoring ? 'End & Save Session' : 'Start Monitoring Call'}
                </Button>
            </div>
        </div>

        <TrustPulseChart data={scoreHistory} isMonitoring={isMonitoring} />

      </CardContent>
      <CriticalAlert
        open={showCriticalAlert}
        onOpenChange={setShowCriticalAlert}
        score={callerTrustScore}
        artifacts={uniqueArtifacts}
      />
    </Card>
  );
}

    

    