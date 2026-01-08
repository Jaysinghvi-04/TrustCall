'use client';

import React, { useMemo, useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useCollection, useFirebase, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, History, PlayCircle, PauseCircle, Trash2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import ForensicPlayer from './forensic-player';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
  } from "@/components/ui/alert-dialog"

type Detection = {
  startTime: number;
  endTime: number;
  label: string;
};

// Represents the structure of a document in the 'recordings' subcollection.
type RecordingDoc = {
  id: string;
  caller: string;
  timestamp: { seconds: number; nanoseconds: number };
  avgScore: number;
  verdict: 'Trusted' | 'Suspicious' | 'Compromised';
  topArtifact?: string;
  audioUrl?: string;
  detections?: Detection[];
};

// Helper to determine the "Safety Badge" color and animation based on the Trust Score
function getScoreBadgeClasses(score: number): string {
  if (score >= 80) return "bg-green-100 text-green-800 border-green-200";
  if (score >= 50) return "bg-yellow-100 text-yellow-800 border-yellow-200";
  return "bg-red-100 text-red-800 border-red-200 animate-pulse";
};

function formatTimestamp(timestamp: { seconds: number }): string {
  if (!timestamp) return '...';
  return new Date(timestamp.seconds * 1000).toLocaleString();
}

function HistoryTable({ recordings }: { recordings: RecordingDoc[] }) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const { firestore, user } = useFirebase();

  const togglePlay = (id: string) => {
    setPlayingId(playingId === id ? null : id);
  };

  const handleDelete = (recordingId: string) => {
    if (!firestore || !user) return;
    const docRef = doc(firestore, 'users', user.uid, 'recordings', recordingId);
    deleteDocumentNonBlocking(docRef);
  };

  return (
    <div className="overflow-x-auto rounded-lg border shadow-sm">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date & Time</TableHead>
            <TableHead>Caller ID</TableHead>
            <TableHead className="text-center">Trust Score</TableHead>
            <TableHead>Main Artifact</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {recordings.map((call) => (
            <React.Fragment key={call.id}>
              <TableRow className="hover:bg-muted/50 transition-colors">
                <TableCell className="text-muted-foreground whitespace-nowrap">{formatTimestamp(call.timestamp)}</TableCell>
                <TableCell className="font-medium">{call.caller}</TableCell>
                <TableCell className="text-center">
                  <span className={cn(
                      "px-2.5 py-0.5 rounded-full border text-xs font-bold",
                      getScoreBadgeClasses(call.avgScore)
                  )}>
                    {Math.round(call.avgScore)}%
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground italic capitalize">
                  {call.topArtifact ? call.topArtifact.replace(/_/g, ' ') : 'N/A'}
                </TableCell>
                <TableCell className="text-right">
                    <div className='flex justify-end gap-2'>
                        <Button variant="ghost" size="sm" onClick={() => togglePlay(call.id)}>
                            {playingId === call.id ? <PauseCircle className="mr-2 h-4 w-4" /> : <PlayCircle className="mr-2 h-4 w-4" />}
                            {playingId === call.id ? 'Close' : 'Review'}
                        </Button>

                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10">
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    This action cannot be undone. This will permanently delete this call record from our servers.
                                </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                    onClick={() => handleDelete(call.id)}
                                    className="bg-destructive hover:bg-destructive/90"
                                >
                                    Delete
                                </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                </TableCell>
              </TableRow>
              {playingId === call.id && (
                <TableRow>
                  <TableCell colSpan={5} className="p-0">
                    <div className="p-4 bg-muted/50">
                      <ForensicPlayer audioUrl={call.audioUrl} detections={call.detections || []} />
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </React.Fragment>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function HistoryTableSkeleton() {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </div>
    );
  }

export function CallHistoryPanel() {
  const { firestore, user } = useFirebase();

  const recordingsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    const recordingsRef = collection(firestore, 'users', user.uid, 'recordings');
    return query(recordingsRef, orderBy('timestamp', 'desc'), limit(10));
  }, [firestore, user]);

  const { data: recordings, isLoading, error } = useCollection<RecordingDoc>(recordingsQuery);

  const renderContent = () => {
    if (isLoading) {
      return <HistoryTableSkeleton />;
    }

    if (error) {
        return (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error Loading History</AlertTitle>
            <AlertDescription>
                Could not load your call history. This may be due to a network issue or insufficient permissions. Please try again later.
            </AlertDescription>
          </Alert>
        );
      }
  

    if (!recordings || recordings.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center">
            <History className="mx-auto h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 text-xl font-semibold">No Call History Found</h3>
            <p className="mt-2 text-sm text-muted-foreground">
                Calls you analyze in the "Live Call" tab will appear here as a forensic log.
            </p>
        </div>
      );
    }

    return <HistoryTable recordings={recordings} />;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Forensic Audit Log</CardTitle>
        <CardDescription>Review of past analyzed calls and their final trust verdicts.</CardDescription>
      </CardHeader>
      <CardContent>
        {renderContent()}
      </CardContent>
    </Card>
  );
}
