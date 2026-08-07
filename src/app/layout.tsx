import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { Providers } from './providers';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { initializeFirebase } from '@/firebase/server-init';
import { doc, getDoc } from 'firebase/firestore';
import { CompanyProfile } from '@/lib/types';
import { DynamicStyles } from '@/components/dynamic-styles';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });
export async function generateMetadata(): Promise<Metadata> {
  let companyName = process.env.NEXT_PUBLIC_COMPANY_NAME || process.env.COMPANY_NAME || 'Adroit Admin';
  try {
    const { firestore } = initializeFirebase();
    const profileRef = doc(firestore, "company_profile", "main");
    const docSnap = await getDoc(profileRef);
    if (docSnap.exists()) {
      const companyProfile = docSnap.data() as CompanyProfile;
      if (companyProfile.name) {
        companyName = companyProfile.name;
      }
    }
  } catch (error) {
    console.error("Error fetching company profile for metadata:", error);
  }

  return {
    title: companyName,
    description: `Admin panel for ${companyName}`,
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
};


export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className={`font-body antialiased`}>
        <DynamicStyles />
        <Providers>
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
