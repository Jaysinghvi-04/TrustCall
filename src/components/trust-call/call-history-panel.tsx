import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { callHistoryData, type CallRecord } from '@/lib/data';

function getBadgeVariant(verdict: CallRecord['verdict']): 'default' | 'secondary' | 'destructive' {
  switch (verdict) {
    case 'Trusted':
      return 'default';
    case 'Suspicious':
      return 'secondary';
    case 'Compromised':
      return 'destructive';
    default:
        return 'default'
  }
}

export function CallHistoryPanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Call History</CardTitle>
        <CardDescription>Review of past analyzed calls and their trust verdicts.</CardDescription>
      </CardHeader>
      <CardContent>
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
            {callHistoryData.map((call) => (
              <TableRow key={call.id}>
                <TableCell className="font-medium">{call.caller}</TableCell>
                <TableCell className="hidden sm:table-cell text-muted-foreground">{call.phoneNumber}</TableCell>
                <TableCell className="hidden md:table-cell text-muted-foreground">{call.date}</TableCell>
                <TableCell className="hidden md:table-cell text-muted-foreground">{call.duration}</TableCell>
                <TableCell className="text-right">{call.avgScore}</TableCell>
                <TableCell className="text-right">
                  <Badge variant={getBadgeVariant(call.verdict)}>{call.verdict}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
