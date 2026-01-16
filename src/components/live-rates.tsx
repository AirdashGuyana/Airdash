
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { GoldPriceChart } from './gold-price-chart';
import { GydUsdRate } from './gyd-usd-rate';
import { Separator } from './ui/separator';

export function LiveRates() {
    return (
        <section className="w-full pb-12 md:pb-24 lg:pb-32">
            <div className="container px-4 md:px-6">
                <div className="mx-auto max-w-4xl">
                     <Card className="bg-background/50 border-border/50 backdrop-blur-xl">
                        <CardHeader className="text-center">
                            <CardTitle className="text-2xl md:text-3xl">Live Market Rates</CardTitle>
                            <CardDescription>Real-time gold price and USD/GYD exchange rate.</CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-col md:flex-row items-center justify-around gap-8 p-6">
                            <div className="w-full md:w-auto flex-1 max-w-md">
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
