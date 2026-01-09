
'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PhoneIncoming, PhoneOff, Mic } from 'lucide-react';
import { SpectralVisualizer } from './spectral-visualizer';
import { TrustMeter } from './trust-meter';
import { CriticalAlert } from './critical-alert';
import { useToast } from "@/hooks/use-toast";
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { analyzeAudioForDeepfake } from '@/ai/flows/analyze-audio-for-deepfake';
import { useFirebase } from '@/firebase';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { collection, serverTimestamp } from 'firebase/firestore';

const CRITICAL_THRESHOLD = 50;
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

export function LiveCallPanel() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [trustScore, setTrustScore] = useState(100);
  const [showCriticalAlert, setShowCriticalAlert] = useState(false);
  const [anomalyLog, setAnomalyLog] = useState<AnomalyLog[]>([]);
  const [hasMicPermission, setHasMicPermission] = useState(false);
  
  const analysisIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const timeRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // Ref for score stabilizer
  const trustScoreStabilizer = useRef(new ScoreStabilizer(0.2)).current;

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
        
        if (localAnalysis.artifactType !== 'none') {
            setAnomalyLog(prev => [...prev, { artifactType: localAnalysis.artifactType, timestamp: timeRef.current }]);
        }
        
        // The final score is now the raw `overallTrustScore` from the simulation.
        const finalScore = localAnalysis.overallTrustScore * 100;
        
        // Update smoothed score
        const smoothedTrust = trustScoreStabilizer.update(finalScore);

        setTrustScore(smoothedTrust);
        timeRef.current += ANALYSIS_INTERVAL_MS / 1000;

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
    setTrustScore(100);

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
        
        <TrustMeter score={trustScore} />
        
        <SpectralVisualizer isAnalyzing={isAnalyzing} />

        <div className="w-full max-w-sm">
             <Button
              onClick={isAnalyzing ? stopAnalysis : startAnalysis}
              size="lg"
              variant={isAnalyzing ? 'destructive' : 'default'}
              className="w-full"
              disabled={!hasMicPermission}
            >
              {isAnalyzing ? <PhoneOff className="mr-2 h-5 w-5" /> : <PhoneIncoming className="mr-2 h-5 w-5" />}
              {isAnalyzing ? 'Stop Analysis' : 'Start Analysis'}
            </Button>
        </div>

        {!isAnalyzing && !hasMicPermission && (
            <Alert variant="default" className="w-full max-w-sm">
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
