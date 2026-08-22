'use client';

import { Button } from '@/components/ui/button';
import {
  Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from '@/components/ui/card';
import {
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Loader2, KeyRound, Smartphone } from 'lucide-react';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { CompanyProfile } from '@/lib/types';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import Image from 'next/image';
import { useCustomerAuth } from '../customer-auth';

// Firebase Phone Auth — imported lazily to avoid SSR issues
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  signOut,
} from 'firebase/auth';
import { getApp } from 'firebase/app';

// ─── Schemas ─────────────────────────────────────────────────────────────────

const pinSchema = z.object({
  accountNumberPrefix: z.string().length(2, { message: '2 letters required' }),
  accountNumberSuffix: z.string().min(1, { message: 'Required' }),
  pin: z.string().min(4, { message: 'PIN must be at least 4 digits.' }),
});

const phoneSchema = z.object({
  phone: z.string().min(7, { message: 'Enter at least 7 digits.' }).max(20),
});

const otpSchema = z.object({
  otp: z.string().length(6, { message: 'OTP must be 6 digits.' }),
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Convert a local phone number to E.164 (best-effort for Guyana +592). */
/**
 * Convert any Guyanese phone format to E.164 for Firebase.
 * Accepts:  1234567  /  5921234567  /  +5921234567  /  592-123-4567  / etc.
 * Always produces: +592XXXXXXX
 */
function toE164(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  // Already E.164 with country code
  if (raw.trim().startsWith('+')) return raw.replace(/\s/g, '');
  // 7-digit local number → prepend Guyana country code
  if (digits.length === 7) return `+592${digits}`;
  // 10-digit starting with 592 → already has country code digits
  if (digits.length === 10 && digits.startsWith('592')) return `+${digits}`;
  // 11-digit starting with 1592 (erroneous North American prefix) → strip the 1
  if (digits.length === 11 && digits.startsWith('1592')) return `+${digits.slice(1)}`;
  // Fallback: prepend + and trust the user knows what they entered
  return `+${digits}`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function CustomerLoginPage() {
  const router = useRouter();
  const { login } = useCustomerAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  // ── Company branding ───────────────────────────────────────────────────────
  const companyProfileRef = useMemoFirebase(
    () => firestore ? doc(firestore, 'company_profile', 'main') : null,
    [firestore]
  );
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  // ── PIN tab refs ───────────────────────────────────────────────────────────
  const prefixRef = useRef<HTMLInputElement>(null);
  const suffixRef = useRef<HTMLInputElement>(null);
  const [isPinLoading, setIsPinLoading] = useState(false);

  // ── OTP tab state ──────────────────────────────────────────────────────────
  // Use a stable string ID — NOT a ref — so reCAPTCHA always finds the same element
  const RECAPTCHA_ID = 'portal-recaptcha-container';
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationResultRef = useRef<ConfirmationResult | null>(null);
  const [otpStep, setOtpStep] = useState<'phone' | 'code'>('phone');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [maskedPhone, setMaskedPhone] = useState('');

  /** Safely destroy the current reCAPTCHA verifier */
  function clearRecaptcha() {
    try { recaptchaVerifierRef.current?.clear(); } catch { /* already cleared */ }
    recaptchaVerifierRef.current = null;
  }

  // ── Forms ──────────────────────────────────────────────────────────────────
  const pinForm = useForm<z.infer<typeof pinSchema>>({
    resolver: zodResolver(pinSchema),
    defaultValues: { accountNumberPrefix: '', accountNumberSuffix: '', pin: '' },
  });

  const phoneForm = useForm<z.infer<typeof phoneSchema>>({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phone: '' },
  });

  const otpForm = useForm<z.infer<typeof otpSchema>>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' },
  });

  // ── Redirect if already logged in ─────────────────────────────────────────
  useEffect(() => {
    if (sessionStorage.getItem('customerId')) {
      router.replace('/portal/dashboard');
    }
  }, [router]);

  // ── Clean up RecaptchaVerifier on unmount ──────────────────────────────────
  useEffect(() => {
    return () => { clearRecaptcha(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Redirect after successful login ───────────────────────────────────────
  function handleCustomerSession(customer: { portalPinHasBeenChanged?: boolean } | null) {
    if (!customer) return;
    if (customer.portalPinHasBeenChanged === false) {
      router.push('/portal/force-change-pin');
    } else {
      router.push('/portal/dashboard');
    }
  }

  // ── PIN login submit ───────────────────────────────────────────────────────
  async function onPinSubmit(values: z.infer<typeof pinSchema>) {
    setIsPinLoading(true);
    const accountNumber = `${values.accountNumberPrefix.toUpperCase()}-${values.accountNumberSuffix}`;
    const customer = await login(accountNumber, values.pin);
    setIsPinLoading(false);
    handleCustomerSession(customer);
  }

  // ── OTP: send code ─────────────────────────────────────────────────────────
  async function onSendOtp(values: z.infer<typeof phoneSchema>) {
    setIsSendingOtp(true);
    try {
      const firebaseAuth = getAuth(getApp());
      const e164 = toE164(values.phone);

      // Always destroy the old verifier first — avoids "already rendered" error
      clearRecaptcha();

      recaptchaVerifierRef.current = new RecaptchaVerifier(
        firebaseAuth,
        RECAPTCHA_ID,          // stable string ID, never a DOM ref
        { size: 'invisible' }
      );

      const confirmation = await signInWithPhoneNumber(
        firebaseAuth,
        e164,
        recaptchaVerifierRef.current
      );
      confirmationResultRef.current = confirmation;

      const digits = e164.replace(/\D/g, '');
      const masked = `****${digits.slice(-4)}`;
      setMaskedPhone(masked);
      setOtpStep('code');
      toast({ title: 'OTP Sent', description: `A 6-digit code was sent to ${masked}` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send OTP.';
      toast({ variant: 'destructive', title: 'SMS Failed', description: msg });
      clearRecaptcha(); // always clean up on failure so the user can retry
    } finally {
      setIsSendingOtp(false);
    }
  }

  // ── OTP: verify code ───────────────────────────────────────────────────────
  async function onVerifyOtp(values: z.infer<typeof otpSchema>) {
    if (!confirmationResultRef.current) return;
    setIsVerifyingOtp(true);
    try {
      // Confirm the OTP with Firebase
      const result = await confirmationResultRef.current.confirm(values.otp);
      const idToken = await result.user.getIdToken();

      // Exchange Firebase ID token for a portal customer session (server-side lookup by phone)
      const res = await fetch('/api/portal/verify-phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();

      // Sign out of Firebase Auth — we don't need it for the portal session
      await signOut(getAuth(getApp()));

      if (!res.ok) {
        toast({ variant: 'destructive', title: 'Verification Failed', description: data.error });
        return;
      }

      const customer = data.customer;
      sessionStorage.setItem('customerId', customer.id);
      toast({ title: 'Login Successful', description: `Welcome, ${customer.name}!` });
      handleCustomerSession(customer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid OTP.';
      toast({ variant: 'destructive', title: 'Error', description: msg });
    } finally {
      setIsVerifyingOtp(false);
    }
  }

  // ── Loading branding ───────────────────────────────────────────────────────
  if (isProfileLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-muted/40 p-4">
      {/* Invisible reCAPTCHA container — must use a stable DOM ID, not a ref */}
      <div id={RECAPTCHA_ID} />

      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            {companyProfile?.logoUrl && (
              <div className="relative h-20 w-20 rounded-full overflow-hidden">
                <Image src={companyProfile.logoUrl} alt="Company Logo" fill className="object-cover" />
              </div>
            )}
          </div>
          <CardTitle className="text-2xl">{companyProfile?.name || 'Venita Gold Trading'}</CardTitle>
          <CardDescription>Welcome to the Customer Portal. Please sign in to view your account.</CardDescription>
        </CardHeader>

        <CardContent>
          <Tabs defaultValue="pin">
            <TabsList className="grid w-full grid-cols-2 mb-4">
              <TabsTrigger value="pin" className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" /> PIN Login
              </TabsTrigger>
              <TabsTrigger value="otp" className="flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5" /> SMS OTP
              </TabsTrigger>
            </TabsList>

            {/* ── PIN Tab ──────────────────────────────────────────────────── */}
            <TabsContent value="pin">
              <Form {...pinForm}>
                <form onSubmit={pinForm.handleSubmit(onPinSubmit)} className="space-y-4">
                  <FormItem>
                    <FormLabel>Account Number</FormLabel>
                    <div className="flex items-center gap-2">
                      <FormField
                        control={pinForm.control}
                        name="accountNumberPrefix"
                        render={({ field }) => (
                          <FormControl>
                            <Input
                              placeholder="XX"
                              className="w-16 text-center uppercase"
                              maxLength={2}
                              {...field}
                              onChange={(e) => {
                                field.onChange(e);
                                if (e.target.value.length === 2) suffixRef.current?.focus();
                              }}
                            />
                          </FormControl>
                        )}
                      />
                      <span className="font-bold text-muted-foreground">-</span>
                      <FormField
                        control={pinForm.control}
                        name="accountNumberSuffix"
                        render={({ field }) => (
                          <FormControl>
                            <Input
                              ref={suffixRef}
                              placeholder="123456"
                              className="flex-1"
                              type="number"
                              {...field}
                            />
                          </FormControl>
                        )}
                      />
                    </div>
                    <FormMessage>
                      {pinForm.formState.errors.accountNumberPrefix?.message ||
                        pinForm.formState.errors.accountNumberSuffix?.message}
                    </FormMessage>
                  </FormItem>

                  <FormField
                    control={pinForm.control}
                    name="pin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>PIN</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="Your PIN" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button type="submit" className="w-full" disabled={isPinLoading}>
                    {isPinLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Sign In
                  </Button>
                </form>
              </Form>
            </TabsContent>

            {/* ── SMS OTP Tab ───────────────────────────────────────────────── */}
            <TabsContent value="otp">
              {otpStep === 'phone' ? (
                <Form {...phoneForm}>
                  <form onSubmit={phoneForm.handleSubmit(onSendOtp)} className="space-y-4">
                    <FormField
                      control={phoneForm.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone Number</FormLabel>
                          <FormControl>
                            <Input
                              type="tel"
                              placeholder="e.g. 6121234 or 5926121234"
                              inputMode="numeric"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                          <p className="text-xs text-muted-foreground">
                            Enter the number on your account — 7 digits, or with 592. Country code is not required.
                          </p>
                        </FormItem>

                      )}
                    />
                    <Button type="submit" className="w-full" disabled={isSendingOtp}>
                      {isSendingOtp
                        ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending…</>
                        : <><Smartphone className="mr-2 h-4 w-4" />Send OTP</>}
                    </Button>
                  </form>
                </Form>
              ) : (
                <Form {...otpForm}>
                  <form onSubmit={otpForm.handleSubmit(onVerifyOtp)} className="space-y-4">
                    <div className="text-center py-2">
                      <Smartphone className="h-10 w-10 mx-auto text-primary mb-2" />
                      <p className="text-sm font-medium">Code sent to {maskedPhone}</p>
                      <p className="text-xs text-muted-foreground">Valid for 10 minutes</p>
                    </div>
                    <FormField
                      control={otpForm.control}
                      name="otp"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>6-Digit Code</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="123456"
                              maxLength={6}
                              inputMode="numeric"
                              className="text-center text-2xl tracking-widest"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button type="submit" className="w-full" disabled={isVerifyingOtp}>
                      {isVerifyingOtp && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Verify & Sign In
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full text-xs"
                      onClick={() => {
                        setOtpStep('phone');
                        otpForm.reset();
                        clearRecaptcha();
                      }}
                    >
                      ← Use a different number
                    </Button>
                  </form>
                </Form>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>

        <CardFooter>
          <p className="text-xs text-center text-muted-foreground w-full">
            Use the Account Number & PIN provided by the office, or sign in via SMS OTP.
          </p>
        </CardFooter>
      </Card>
    </main>
  );
}
