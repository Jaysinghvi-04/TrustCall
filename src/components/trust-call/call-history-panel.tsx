'use client';

import { useMemo } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableCaption,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useCollection, useFirebase, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, History } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';

// Represents the structure of a document in the 'recordings' subcollection.
// Note: In a real app, this would be based on your 'Recording' entity.
type RecordingDoc = {
  id: string;
  caller: string;
  phoneNumber: string;
  timestamp: { seconds: number; nanoseconds: number };
  duration: string;
  avgScore: number;
  verdict: 'Trusted' | 'Suspicious' | 'Compromised';
};

function getBadgeVariant(verdict: RecordingDoc['verdict']): 'default' | 'secondary' | 'destructive' {
  switch (verdict) {
    case 'Trusted':
      return 'default';
    case 'Suspicious':
      return 'secondary';
    case 'Compromised':
      return 'destructive';
    default:
      return 'default';
  }
}

function formatTimestamp(timestamp: { seconds: number }): string {
  return new Date(timestamp.seconds * 1000).toLocaleDateString();
}

function HistoryTable({ recordings }: { recordings: RecordingDoc[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Caller</TableHead>
          <TableHead className="hidden sm:table-cell">Phone Number</TableHead>
          <TableHead className="hidden md:table-cell">Date</TableHead>
          <TableHead className="hidden md:table-cell">Duration</TableHead>
          <TableHead className="text-right">Avg. Score</TableHead>
          <TableHead className="text-right">Verdict</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {recordings.map((call) => (
          <TableRow key={call.id}>
            <TableCell className="font-medium">{call.caller}</TableCell>
            <TableCell className="hidden sm:table-cell text-muted-foreground">{call.phoneNumber}</TableCell>
            <TableCell className="hidden md:table-cell text-muted-foreground">
              {formatTimestamp(call.timestamp)}
            </TableCell>
            <TableCell className="hidden md:table-cell text-muted-foreground">{call.duration}</TableCell>
            <TableCell className="text-right">{call.avgScore}</TableCell>
            <TableCell className="text-right">
              <Badge variant={getBadgeVariant(call.verdict)}>{call.verdict}</Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function HistoryTableSkeleton() {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <div className="space-y-2">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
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
                Could not load call history due to a permissions issue. Ensure you are logged in and have access.
            </AlertDescription>
          </Alert>
        );
      }
  

    if (!recordings || recordings.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-12 text-center">
            <History className="mx-auto h-12 w-12 text-muted-foreground" />
            <h3 className="mt-4 text-xl font-semibold">No Call History</h3>
            <p className="mt-2 text-sm text-muted-foreground">
                Your analyzed calls will appear here.
            </p>
        </div>
      );
    }

    return <HistoryTable recordings={recordings} />;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Call History</CardTitle>
        <CardDescription>Review of past analyzed calls and their trust verdicts.</CardDescription>
      </CardHeader>
      <CardContent>
        {renderContent()}
      </CardContent>
    </Card>
  );
}
