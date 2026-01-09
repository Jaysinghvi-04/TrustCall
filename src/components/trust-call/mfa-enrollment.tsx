'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Smartphone, ShieldAlert } from 'lucide-react';
import { useAuth, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { RecaptchaVerifier, multiFactor, PhoneAuthProvider, PhoneMultiFactorGenerator } from "firebase/auth";
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';

const PhoneSchema = z.object({
    phone: z.string().regex(/^\+[1-9]\d{1,14}$/, { message: "Please enter a valid phone number in E.164 format (e.g., +11234567890)." }),
});
type PhoneFormValues = z.infer<typeof PhoneSchema>;

const OTPSchema = z.object({
    otp: z.string().length(6, { message: 'Verification code must be 6 digits.' }),
});
type OTPFormValues = z.infer<typeof OTPSchema>;


export function MfaEnrollment() {
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const auth = useAuth();
  const { user } = useUser();
  const { toast } = useToast();

  const phoneForm = useForm<PhoneFormValues>({
    resolver: zodResolver(PhoneSchema),
    defaultValues: { phone: '' },
  });

  const otpForm = useForm<OTPFormValues>({
    resolver: zodResolver(OTPSchema),
    defaultValues: { otp: '' },
  });

  useEffect(() => {
    // Initialize invisible reCAPTCHA
    if (!auth) return;
    window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
      'size': 'invisible',
    });
    return () => {
      window.recaptchaVerifier.clear();
    };
  }, [auth]);

  const onSendVerification: SubmitHandler<PhoneFormValues> = async (data) => {
    if (!user) return;
    try {
      const session = await multiFactor(user).getSession();
      const phoneInfoOptions = {
        phoneNumber: data.phone,
        session: session
      };

      const phoneAuthProvider = new PhoneAuthProvider(auth);
      const verId = await phoneAuthProvider.verifyPhoneNumber(phoneInfoOptions, window.recaptchaVerifier);
      
      setVerificationId(verId);
      toast({ title: "Verification Code Sent", description: "A 6-digit code has been sent to your phone." });

    } catch (error: any) {
      console.error("MFA Enrollment Error:", error);
      toast({
        variant: 'destructive',
        title: 'SMS Failed',
        description: error.message || 'Could not send verification code. Please try again.',
      });
    }
  };

  const onVerifyOTP: SubmitHandler<OTPFormValues> = async (data) => {
    if (!verificationId || !user) return;
    try {
      const cred = PhoneAuthProvider.credential(verificationId, data.otp);
      const multiFactorAssertion = PhoneMultiFactorGenerator.assertion(cred);
      
      await multiFactor(user).enroll(multiFactorAssertion, `Primary Mobile (${user.phoneNumber})`);
      toast({ title: "MFA Enabled!", description: "Your account is now secured with two-factor authentication." });
      // The page will automatically reload and show the dashboard due to the onAuthStateChanged listener
      // and the updated state in page.tsx
      window.location.reload();

    } catch (error: any) {
        console.error("OTP Verification Error:", error);
        toast({
          variant: 'destructive',
          title: 'Verification Failed',
          description: 'The code you entered was incorrect. Please try again.',
        });
    }
  };

  return (
    <div className="container mx-auto flex h-[calc(100vh-8rem)] max-w-sm items-center justify-center">
      <Card className="w-full">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border bg-background">
            <Smartphone className="h-8 w-8 text-primary" />
          </div>
          <CardTitle>Secure Your Account</CardTitle>
          <CardDescription>
            {verificationId ? 'Enter the code sent to your device.' : 'Please enroll a phone number for multi-factor authentication (MFA).'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!verificationId ? (
            <Form {...phoneForm}>
              <form onSubmit={phoneForm.handleSubmit(onSendVerification)} className="space-y-4">
                <FormField
                  control={phoneForm.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone Number</FormLabel>
                      <FormControl>
                        <Input placeholder="+11234567890" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={phoneForm.formState.isSubmitting}>
                  {phoneForm.formState.isSubmitting ? 'Sending...' : 'Send Verification Code'}
                </Button>
              </form>
            </Form>
          ) : (
            <Form {...otpForm}>
              <form onSubmit={otpForm.handleSubmit(onVerifyOTP)} className="space-y-4">
                <FormField
                  control={otpForm.control}
                  name="otp"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>6-Digit Code</FormLabel>
                      <FormControl>
                        <Input placeholder="123456" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={otpForm.formState.isSubmitting}>
                   {otpForm.formState.isSubmitting ? 'Verifying...' : 'Verify & Enable MFA'}
                </Button>
                <Button variant="link" className="w-full" onClick={() => setVerificationId(null)}>
                    Use a different phone number
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// Augment the Window interface to include the recaptchaVerifier property.
declare global {
    interface Window {
        recaptchaVerifier: RecaptchaVerifier;
    }
}
