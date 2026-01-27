'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Customer } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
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
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    const customerId = sessionStorage.getItem('customerId');
    if (customerId && firestore) {
      setIsLoading(false);
    } else {
      setIsLoading(false);
    }
  }, [firestore]);

  const login = async (accountNumber: string, pin: string) => {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'System not ready.' });
      return null;
    }

    setIsLoading(true);
    try {
      const customersRef = collection(firestore, 'customers');
      const q = query(customersRef, where('accountNumber', '==', accountNumber.trim()));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        toast({ variant: 'destructive', title: 'Login Failed', description: 'Invalid Account Number or PIN.' });
        return null;
      }
      
      const foundCustomerDoc = querySnapshot.docs[0];
      const foundCustomer = { ...foundCustomerDoc.data(), id: foundCustomerDoc.id } as Customer;

      if (!foundCustomer.isPortalEnabled) {
          toast({ variant: 'destructive', title: 'Access Denied', description: 'Portal access is not enabled for this account.' });
          return null;
      }

      if (foundCustomer.portalPin === pin.trim()) {
        setCustomer(foundCustomer);
        sessionStorage.setItem('customerId', foundCustomer.id);
        toast({ title: 'Login Successful', description: `Welcome, ${foundCustomer.name}!` });
        return foundCustomer;
      } else {
        toast({ variant: 'destructive', title: 'Login Failed', description: 'Invalid Account Number or PIN.' });
        return null;
      }
    } catch (error) {
      console.error(error);
      toast({ variant: 'destructive', title: 'Error', description: 'An unexpected error occurred.' });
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
