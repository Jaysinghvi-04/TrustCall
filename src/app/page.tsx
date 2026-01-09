'use client';

import { Header } from '@/components/trust-call/header';
import { TrustCallDashboard } from '@/app/trust-call-dashboard';
import { useUser } from '@/firebase';
import { AuthComponent } from '@/components/trust-call/auth';
import { ShieldCheck, MailCheck } from 'lucide-react';
import { MfaEnrollment } from '@/components/trust-call/mfa-enrollment';
import { multiFactor } from 'firebase/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function Home() {
  const { user, isUserLoading } = useUser();

  const renderContent = () => {
    if (isUserLoading) {
      return (
        <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
          <ShieldCheck className="h-12 w-12 animate-pulse text-primary" />
        </div>
      );
    }

    if (!user) {
      return <AuthComponent />;
    }

    if (!user.emailVerified) {
        return (
            <div className="container mx-auto flex h-[calc(100vh-8rem)] max-w-sm items-center justify-center">
                <Card className="w-full text-center">
                    <CardHeader>
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border bg-background">
                            <MailCheck className="h-8 w-8 text-primary" />
                        </div>
                        <CardTitle>Verify Your Email</CardTitle>
                        <CardDescription>
                            A verification link has been sent to your email address. Please check your inbox and click the link to continue.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <p className="text-xs text-muted-foreground">
                            Please refresh this page after you've verified your email.
                        </p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    if (multiFactor(user).enrolledFactors.length === 0) {
      return <MfaEnrollment />;
    }

    return <TrustCallDashboard />;
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main className="flex-1">
        {renderContent()}
      </main>
    </div>
  );
}
