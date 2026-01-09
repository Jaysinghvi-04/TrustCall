'use client';

import { Header } from '@/components/trust-call/header';
import { TrustCallDashboard } from '@/app/trust-call-dashboard';
import { useUser } from '@/firebase';
import { AuthComponent } from '@/components/trust-call/auth';
import { ShieldCheck } from 'lucide-react';

export default function Home() {
  const { user, isUserLoading } = useUser();

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main className="flex-1">
        {isUserLoading ? (
          <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
            <ShieldCheck className="h-12 w-12 animate-pulse text-primary" />
          </div>
        ) : user ? (
          <TrustCallDashboard />
        ) : (
          <AuthComponent />
        )}
      </main>
    </div>
  );
}
