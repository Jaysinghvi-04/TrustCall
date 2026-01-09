'use client';

import { useState, useEffect } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useAuth } from '@/firebase';
import { ShieldCheck } from 'lucide-react';
import { initiateEmailSignUp, initiateEmailSignIn, sendVerificationEmail } from '@/firebase/non-blocking-login';
import { useToast } from '@/hooks/use-toast';
import type { Auth } from 'firebase/auth';

const AuthSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email address.' }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters long.' }),
});

type AuthFormValues = z.infer<typeof AuthSchema>;

function useFirebaseAuthErrors(auth: Auth) {
  const { toast } = useToast();

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(
      () => {}, // We don't need to do anything on success here
      (error) => {
        let description = "An unexpected error occurred. Please try again.";
        if (error.code === 'auth/email-already-in-use') {
          description = "This email is already in use. Please try logging in.";
        } else if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
          description = "Invalid email or password. Please try again.";
        }
        toast({
          variant: 'destructive',
          title: 'Authentication Failed',
          description,
        });
      }
    );

    return () => unsubscribe();
  }, [auth, toast]);
}


export function AuthComponent() {
  const [isSigningUp, setIsSigningUp] = useState(true);
  const [showVerificationMessage, setShowVerificationMessage] = useState(false);
  const auth = useAuth();
  useFirebaseAuthErrors(auth);

  const form = useForm<AuthFormValues>({
    resolver: zodResolver(AuthSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit: SubmitHandler<AuthFormValues> = async (data) => {
    if (isSigningUp) {
      try {
        const userCred = await initiateEmailSignUp(auth, data.email, data.password);
        if (userCred && userCred.user) {
          await sendVerificationEmail(userCred.user);
          // Don't set state to show message here, as the page.tsx will handle the redirect.
          // This component will unmount on successful signup.
        }
      } catch (error) {
        // Errors are handled by the useFirebaseAuthErrors hook
        console.error("Signup failed:", error);
      }
    } else {
      initiateEmailSignIn(auth, data.email, data.password);
    }
  };
  
  return (
    <div className="container mx-auto flex h-[calc(100vh-8rem)] max-w-sm items-center justify-center">
      <Card className="w-full">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border bg-background">
            <ShieldCheck className="h-8 w-8 text-primary" />
          </div>
          <CardTitle>Welcome to TrustCall</CardTitle>
          <CardDescription>
            {isSigningUp ? 'Create an account to get started.' : 'Sign in to access your dashboard.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input placeholder="name@example.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="••••••••" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Processing...' : isSigningUp ? 'Create Account' : 'Sign In'}
              </Button>
            </form>
          </Form>
          <div className="mt-4 text-center text-sm">
            {isSigningUp ? 'Already have an account?' : "Don't have an account?"}{' '}
            <Button variant="link" className="p-0" onClick={() => setIsSigningUp(!isSigningUp)}>
              {isSigningUp ? 'Sign In' : 'Sign Up'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
