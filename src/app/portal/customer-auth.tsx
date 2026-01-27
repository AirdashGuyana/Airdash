'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Customer } from '@/lib/types';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';

interface CustomerAuthContextType {
  customer: Customer | null;
  isLoading: boolean;
  login: (accountNumber: string, idNumber: string) => Promise<boolean>;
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
      // This is a simplified check. In a real app, you might re-validate the session.
      // For now, we assume if the ID is there, they are "logged in".
      // A full implementation would fetch the customer data here.
      // This part is kept simple to avoid re-fetching on every page load.
      // The layout will handle the actual data fetching.
      setIsLoading(false);
    } else {
      setIsLoading(false);
    }
  }, [firestore]);

  const login = async (accountNumber: string, idNumber: string) => {
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'System not ready.' });
      return false;
    }

    setIsLoading(true);
    try {
      const customersRef = collection(firestore, 'customers');
      const q = query(customersRef, where('accountNumber', '==', accountNumber.trim()));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        toast({ variant: 'destructive', title: 'Login Failed', description: 'Invalid Account Number or ID Number.' });
        return false;
      }
      
      const foundCustomer = querySnapshot.docs.find(doc => doc.data().idNumber === idNumber.trim());

      if (foundCustomer) {
        const customerData = { ...foundCustomer.data(), id: foundCustomer.id } as Customer;
        setCustomer(customerData);
        sessionStorage.setItem('customerId', customerData.id);
        toast({ title: 'Login Successful', description: `Welcome, ${customerData.name}!` });
        return true;
      } else {
        toast({ variant: 'destructive', title: 'Login Failed', description: 'Invalid Account Number or ID Number.' });
        return false;
      }
    } catch (error) {
      console.error(error);
      toast({ variant: 'destructive', title: 'Error', description: 'An unexpected error occurred.' });
      return false;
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
