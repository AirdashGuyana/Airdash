'use client';

import type { User } from '@/lib/types';
import { useRouter } from 'next/navigation';
import React, { createContext, useState, useEffect, useCallback } from 'react';

// Mock authentication function
async function checkCredentials(user: string, pass: string): Promise<User | null> {
  // In a real app, this would make an API call to your backend
  if (user === 'admin@adroit.com' && pass === 'password') {
    return {
      id: '1',
      name: 'Admin User',
      email: 'admin@adroit.com',
      role: 'ADMIN',
      status: 'ACTIVE',
      avatar: 'https://picsum.photos/seed/1/100/100'
    };
  }
  if (user === 'vgt@admin.com' && pass === 'Aquagend5683') {
    return {
      id: '3',
      name: 'VGT Admin',
      email: 'vgt@admin.com',
      role: 'ADMIN',
      status: 'ACTIVE',
      avatar: 'https://picsum.photos/seed/3/100/100'
    };
  }
  if (user === 'editor@adroit.com' && pass === 'password') {
    return {
      id: '2',
      name: 'Editor User',
      email: 'editor@adroit.com',
      role: 'EDITOR',
      status: 'ACTIVE',
      avatar: 'https://picsum.photos/seed/2/100/100'
    };
  }
  return null;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (user: string, pass: string) => Promise<boolean>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const initializeAuth = () => {
      try {
        const storedUser = localStorage.getItem('adroit_user');
        if (storedUser) {
          setUser(JSON.parse(storedUser));
        }
      } catch (error) {
        console.error("Failed to parse user from localStorage", error);
        localStorage.removeItem('adroit_user');
      } finally {
        setIsLoading(false);
      }
    };
    initializeAuth();
  }, []);
  
  const login = useCallback(async (email: string, pass: string) => {
    setIsLoading(true);
    const authenticatedUser = await checkCredentials(email, pass);
    if (authenticatedUser) {
      setUser(authenticatedUser);
      localStorage.setItem('adroit_user', JSON.stringify(authenticatedUser));
      setIsLoading(false);
      return true;
    }
    setIsLoading(false);
    return false;
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem('adroit_user');
    router.push('/login');
  }, [router]);

  const value = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
