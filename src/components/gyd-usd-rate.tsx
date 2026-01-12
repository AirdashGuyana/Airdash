
'use client';

import { useState, useEffect, useMemo } from 'react';

const POLLING_INTERVAL = 15000; // 15 seconds

const fetchLiveGydUsdRate = async (): Promise<number> => {
    // Fetch from our own API route which acts as a proxy
    const response = await fetch('/api/gyd-usd-rate');
    if (!response.ok) {
        const errorText = await response.text();
        console.error("Error fetching GYD/USD from proxy API:", errorText);
        throw new Error('Failed to fetch GYD/USD rate');
    }
    const { price } = await response.json();
    
    if (typeof price !== 'number') {
        console.error("Invalid data format from proxy API (GYD/USD):", { price });
        throw new Error('Invalid GYD/USD rate data format received from the API.');
    }
    
    return price;
};

export function GydUsdRate() {
  const [latestRate, setLatestRate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const rate = await fetchLiveGydUsdRate();
        setLatestRate(rate);
        setError(null);
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : 'An unknown error occurred');
      }
    };

    // Fetch initial data immediately
    fetchData();

    // Then fetch data at the specified interval
    const interval = setInterval(fetchData, POLLING_INTERVAL);

    return () => clearInterval(interval);
  }, []);

  if (error) {
    return <div className="text-sm text-destructive px-2 text-center">Could not load GYD/USD rate.</div>;
  }
  
  if (latestRate === null) {
      return <div className="text-sm text-muted-foreground animate-pulse px-2">Loading GYD/USD...</div>
  }

  return (
    <div className="flex items-center gap-3">
       <span className="font-semibold text-sm whitespace-nowrap">GYD/USD</span>
       <div className="text-right">
            <p className="font-bold text-sm">{latestRate.toFixed(4)}</p>
       </div>
    </div>
  );
}
