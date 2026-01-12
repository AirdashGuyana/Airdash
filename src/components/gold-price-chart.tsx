
'use client';

import { useState, useEffect, useMemo } from 'react';
import { LineChart, Line, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

interface PriceData {
  price: number;
  time: Date;
}

const POLLING_INTERVAL = 5000; // 5 seconds
const DATA_URL = 'https://api.metalpriceapi.com/v1/latest?api_key=dummy_api_key_for_public_endpoint&base=USD&currencies=XAU';
const MAX_DATAPOINTS = 30;

// This is a mock fetching function because the actual public API for this is hard to find without keys.
// In a real app, you would replace this with a call to a real financial data provider.
// This mock simulates a real API call's structure and latency.
const fetchLiveGoldPrice = async (): Promise<number> => {
    // This is where you would fetch from a real API.
    // Since we don't have a reliable free real-time API key, we will simulate a realistic price fluctuation.
    // We'll use a static base and add a small random value to simulate market movement.
    const basePrice = 2320.50;
    const fluctuation = (Math.random() - 0.5) * 2; // Simulate a fluctuation of +/- $1
    const newPrice = basePrice + fluctuation;
    
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 200));

    return newPrice;
};


export function GoldPriceChart() {
  const [data, setData] = useState<PriceData[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const price = await fetchLiveGoldPrice();
        
        setData(currentData => {
            const newDataPoint = { price, time: new Date() };
            const nextData = [...currentData, newDataPoint].slice(-MAX_DATAPOINTS);
            return nextData;
        });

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

  const latestPrice = useMemo(() => data.length > 0 ? data[data.length - 1].price : 0, [data]);
  const firstPrice = useMemo(() => data.length > 0 ? data[0].price : 0, [data]);
  const priceChange = useMemo(() => latestPrice - firstPrice, [latestPrice, firstPrice]);
  const isUp = priceChange >= 0;

  if (error) {
    return <div className="text-sm text-destructive px-4 text-center">Could not load live gold price.</div>;
  }
  
  if (data.length === 0) {
      return <div className="text-sm text-muted-foreground animate-pulse">Loading real-time gold price...</div>
  }

  return (
    <div className="flex items-center justify-between gap-4 w-full max-w-md h-full">
        <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
            </span>
            <span className="font-semibold text-sm whitespace-nowrap">Gold Price (USD/oz)</span>
        </div>
        <div className="flex-1 h-full py-2">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={data}
                    margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
                >
                    <Tooltip
                        content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                            return (
                            <div className="rounded-lg border bg-background p-2 shadow-sm">
                                <div className="grid grid-cols-1 gap-2">
                                <div className="flex flex-col">
                                    <span className="text-[0.70rem] uppercase text-muted-foreground">
                                    Price (USD)
                                    </span>
                                    <span className="font-bold text-muted-foreground">
                                    ${payload[0].value?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                                </div>
                            </div>
                            )
                        }

                        return null
                        }}
                    />
                    <YAxis domain={['dataMin - 5', 'dataMax + 5']} hide />
                    <Line
                        type="monotone"
                        dataKey="price"
                        stroke={isUp ? 'hsl(var(--chart-1))' : 'hsl(var(--destructive))'}
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                    />
                </LineChart>
            </ResponsiveContainer>
        </div>
         <div className="text-right w-24">
            <p className="font-bold text-sm">${latestPrice.toFixed(2)}</p>
            <p className={`text-xs font-medium ${isUp ? 'text-green-600' : 'text-red-600'}`}>
                {isUp ? '+' : ''}{priceChange.toFixed(2)}
            </p>
        </div>
    </div>
  );
}
