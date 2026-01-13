
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { GoldPriceChart } from './gold-price-chart';
import { GydUsdRate } from './gyd-usd-rate';
import { Separator } from './ui/separator';

export function LiveRates() {
    return (
        <section className="w-full py-12 md:py-24">
            <div className="container px-4 md:px-6">
                <div className="mx-auto max-w-4xl">
                     <Card>
                        <CardHeader className="text-center">
                            <CardTitle className="text-2xl md:text-3xl">Live Market Rates</CardTitle>
                            <CardDescription>Real-time gold price and USD/GYD exchange rate.</CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col md:flex-row items-center justify-center gap-8 p-6">
                            <div className="w-full md:w-auto flex-1">
                                <GoldPriceChart />
                            </div>
                            <Separator orientation="vertical" className="h-12 hidden md:block" />
                            <Separator orientation="horizontal" className="w-full md:hidden" />
                             <div className="w-full md:w-auto flex justify-center">
                                <GydUsdRate />
                             </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </section>
    )
}
