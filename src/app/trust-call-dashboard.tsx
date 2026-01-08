import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LiveCallPanel } from '@/components/trust-call/live-call-panel';
import { CallHistoryPanel } from '@/components/trust-call/call-history-panel';
import { Phone, History } from 'lucide-react';

export function TrustCallDashboard() {
  return (
    <div className="container mx-auto max-w-4xl py-8 px-4">
      <Tabs defaultValue="live-call" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="live-call">
            <Phone className="mr-2 h-4 w-4" />
            Live Call
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="mr-2 h-4 w-4" />
            Call History
          </TabsTrigger>
        </TabsList>
        <TabsContent value="live-call">
          <LiveCallPanel />
        </TabsContent>
        <TabsContent value="history">
          <CallHistoryPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
