import { Header } from '@/components/trust-call/header';
import { TrustCallDashboard } from '@/app/trust-call-dashboard';

export default function Home() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="flex-1">
        <TrustCallDashboard />
      </main>
    </div>
  );
}
