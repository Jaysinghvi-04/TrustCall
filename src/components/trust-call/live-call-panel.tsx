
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
import { analyzeAudioForDeepfake } from '@/ai/flows/analyze-audio-for-deepfake';
import { useFirebase } from '@/firebase';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { collection, serverTimestamp } from 'firebase/firestore';

const CRITICAL_THRESHOLD = 20;
const ANOMALY_THRESHOLD = 0.5; // If lightweight score is below this, trigger heavy analysis
const ANALYSIS_INTERVAL_MS = 250; // Process audio in 250ms chunks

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
    // 1. Convert audio blob to data URI
    const reader = new FileReader();
    reader.readAsDataURL(audioBlob);
    reader.onloadend = async () => {
      const audioDataUri = reader.result as string;

      try {
        // 2. Send to lightweight analysis flow (simulated)
        const analysisResult = await analyzeAudioForDeepfake({ audioDataUri });

        let newScore;
        // 3. Hybrid Handshake: If anomaly detected, run heavier analysis.
        if (analysisResult.trustScore < ANOMALY_THRESHOLD) {
            const scoreResult = await calculateRealTimeTrustScore({
                deepfakeProbability: 1 - analysisResult.trustScore,
                roboticArtifactScore: analysisResult.artifactType === 'spectral_anomaly' ? 0.75 : 0.1,
            });
            newScore = scoreResult.trustScore;
        } else {
            // Otherwise, use the lightweight score, scaled to 0-100.
            // We'll give it a slight boost to keep it in the high-confidence zone.
            newScore = (analysisResult.trustScore * 10) + 90;
        }

        setTrustScore(newScore);

        setScoreHistory(prev => {
          const newHistory = [...prev, { time: timeRef.current, score: newScore }];
          timeRef.current += ANALYSIS_INTERVAL_MS / 1000;
          return newHistory.length > 30 ? newHistory.slice(newHistory.length - 30) : newHistory;
        });

        if (newScore < CRITICAL_THRESHOLD) {
          setShowCriticalAlert(true);
        }

      } catch (error) {
        console.error("Error processing audio chunk:", error);
        // Don't stop analysis on a single failed chunk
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
    setScoreHistory([]);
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
      mediaRecorderRef.current.onstop = () => {
        saveRecordingToHistory();
      };
    } else {
        saveRecordingToHistory();
    }
  };
  
  const saveRecordingToHistory = () => {
    if (!firestore || !user || scoreHistory.length === 0) {
      return;
    }

    // 1. Calculate final score
    const avgScore = Math.round(scoreHistory.reduce((sum, item) => sum + item.score, 0) / scoreHistory.length);

    let verdict: "Trusted" | "Suspicious" | "Compromised";
    if (avgScore >= 80) {
        verdict = "Trusted";
    } else if (avgScore >= 50) {
        verdict = "Suspicious";
    } else {
        verdict = "Compromised";
    }
    
    // In a real app, we would concatenate audioChunksRef.current and upload to S3/Cloud Storage
    // const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
    // const audioUrl = await uploadAudio(audioBlob); // Imaginary upload function

    const recordingsRef = collection(firestore, 'users', user.uid, 'recordings');
    addDocumentNonBlocking(recordingsRef, {
      userId: user.uid, // This is the required field for security rules
      caller: "Unknown Caller", // Placeholder
      phoneNumber: `(555) 555-${Math.floor(1000 + Math.random() * 9000)}`, // Placeholder
      timestamp: serverTimestamp(),
      duration: `${timeRef.current.toFixed(1)}s`,
      avgScore: avgScore,
      verdict: verdict,
      // s3Url: audioUrl, 
    });

    toast({
        title: "Call Saved",
        description: `The call analysis has been saved to your history with an average score of ${avgScore}.`,
    });
  };

  useEffect(() => {
    // Request permission on component mount to avoid delay when user clicks "Start"
    getMicPermission();
    
    return () => {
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
            <div className="flex flex-col items-center justify-center gap-4 min-h-[250px] md:min-h-0">
                <p className="text-sm text-muted-foreground">Spectral Activity</p>
                <SpectralVisualizer isAnalyzing={isAnalyzing} />
            </div>
        </div>

        {!isAnalyzing && !hasMicPermission && (
            <Alert variant="default" className="w-full max-w-md">
                <Mic className="h-4 w-4" />
                <AlertTitle>Microphone Access Required</AlertTitle>
                <AlertDescription>
                Please grant microphone permission to enable real-time deepfake detection.
                </AlertDescription>
            </Alert>
        )}


        {scoreHistory.length > 1 && (
          <div className="w-full h-64 mt-8">
            <h3 className="text-lg font-semibold mb-4 text-center">Trust Score Over Time</h3>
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
