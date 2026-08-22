'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Customer } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';

interface CustomerAuthContextType {
  customer: Customer | null;
  isLoading: boolean;
  login: (accountNumber: string, pin: string) => Promise<Customer | null>;
  logout: () => void;
}

const CustomerAuthContext = createContext<CustomerAuthContextType | undefined>(undefined);

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    // Restore session from sessionStorage on mount
    setIsLoading(false);
  }, []);

  const login = async (accountNumber: string, pin: string): Promise<Customer | null> => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountNumber, pin }),
      });

      const data = await res.json();

      if (!res.ok) {
        // Map specific status codes to user-friendly messages
        if (res.status === 403) {
          toast({ variant: 'destructive', title: 'Access Denied', description: data.error });
        } else {
          toast({ variant: 'destructive', title: 'Login Failed', description: data.error || 'Invalid account number or PIN.' });
        }
        return null;
      }

      const foundCustomer = data.customer as Customer;
      setCustomer(foundCustomer);
      sessionStorage.setItem('customerId', foundCustomer.id);
      toast({ title: 'Login Successful', description: `Welcome, ${foundCustomer.name}!` });
      return foundCustomer;
    } catch (err) {
      console.error('[CustomerAuth] login error:', err);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not connect. Please check your internet connection.' });
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setCustomer(null);
    sessionStorage.removeItem('customerId');
    router.push('/portal/login');
  };

  return (
    <CustomerAuthContext.Provider value={{ customer, isLoading, login, logout }}>
      {isLoading ? (
        <div className="flex h-screen w-screen items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : children}
    </CustomerAuthContext.Provider>
  );
}

export const useCustomerAuth = () => {
  const context = useContext(CustomerAuthContext);
  if (context === undefined) {
    throw new Error('useCustomerAuth must be used within a CustomerAuthProvider');
  }
  return context;
};
