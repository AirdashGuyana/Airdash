
'use client';

import { useState, useEffect, useMemo } from 'react';
import { LineChart, Line, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

const generateDataPoint = (lastPrice: number) => {
  const change = (Math.random() - 0.5) * 2; // -1 to 1
  const newPrice = lastPrice + change;
  return {
    price: Math.max(newPrice, 2300), // Prevent price from dropping too low
    time: new Date(),
  };
};

export function GoldPriceChart() {
  const [data, setData] = useState(() => {
    let initialPrice = 2350.00;
    const initialData = [];
    for (let i = 0; i < 30; i++) {
        initialData.push(generateDataPoint(initialPrice));
        initialPrice = initialData[initialData.length-1].price;
    }
    return initialData;
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setData(currentData => {
        const lastPrice = currentData.length > 0 ? currentData[currentData.length - 1].price : 2350;
        const newDataPoint = generateDataPoint(lastPrice);
        const nextData = [...currentData.slice(1), newDataPoint];
        return nextData;
      });
    }, 2000); // Update every 2 seconds

    return () => clearInterval(interval);
  }, []);

  const latestPrice = useMemo(() => data.length > 0 ? data[data.length - 1].price : 0, [data]);
  const firstPrice = useMemo(() => data.length > 0 ? data[0].price : 0, [data]);
  const priceChange = useMemo(() => latestPrice - firstPrice, [latestPrice, firstPrice]);
  const isUp = priceChange >= 0;

  return (
    <div className="flex items-center gap-4 w-full max-w-md h-full">
        <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
            </span>
            <span className="font-semibold text-sm whitespace-nowrap">Gold Price (Live)</span>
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
                                    Price
                                    </span>
                                    <span className="font-bold text-muted-foreground">
                                    ${payload[0].value.toFixed(2)}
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
                    />
                </LineChart>
            </ResponsiveContainer>
        </div>
         <div className="text-right">
            <p className="font-bold text-sm">${latestPrice.toFixed(2)}</p>
            <p className={`text-xs font-medium ${isUp ? 'text-green-600' : 'text-red-600'}`}>
                {isUp ? '+' : ''}{priceChange.toFixed(2)}
            </p>
        </div>
    </div>
  );
}
