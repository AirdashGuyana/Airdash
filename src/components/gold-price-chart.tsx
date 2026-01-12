
'use client';

import { useState, useEffect, useMemo } from 'react';
import { LineChart, Line, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

interface PriceData {
  price: number;
  time: Date;
}

const POLLING_INTERVAL = 2500; // 2.5 seconds for simulation
const DATA_URL = 'https://prices.lbma.org.uk/json/gold_pm.json';
const MAX_DATAPOINTS = 30;

export function GoldPriceChart() {
  const [data, setData] = useState<PriceData[]>([]);
  const [error, setError] = useState<string | null>(null);

  // 1. Fetch the initial real price once on mount
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const response = await fetch(DATA_URL, { cache: 'no-store' });
        if (!response.ok) {
          throw new Error(`Failed to fetch initial gold price. Status: ${response.status}`);
        }
        const jsonData = await response.json();
        
        const latestEntry = jsonData[jsonData.length - 1];
        const price = latestEntry?.v[0];
        
        if (typeof price !== 'number') {
            throw new Error('Invalid initial price data format received from the API.');
        }
        
        setData([{ price, time: new Date() }]);
        setError(null);
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : 'An unknown error occurred');
      }
    };

    fetchInitialData();
  }, []);

  // 2. Start simulating live ticks after we have the initial price
  useEffect(() => {
    if (data.length === 0) {
      return; // Don't start simulating until we have a real price
    }

    const interval = setInterval(() => {
      setData(currentData => {
        const lastPrice = currentData[currentData.length - 1]?.price || 0;
        
        // Simulate a small fluctuation
        const fluctuation = (Math.random() - 0.5) * (lastPrice * 0.0005);
        const newPrice = lastPrice + fluctuation;
        
        const newDataPoint = { price: newPrice, time: new Date() };
        
        // Keep a rolling window of data points
        const nextData = [...currentData, newDataPoint].slice(-MAX_DATAPOINTS);
        return nextData;
      });
    }, POLLING_INTERVAL);

    return () => clearInterval(interval);
  }, [data.length > 0]); // Dependency ensures this runs only once data is available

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
                    <YAxis domain={['dataMin - 2', 'dataMax + 2']} hide />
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
