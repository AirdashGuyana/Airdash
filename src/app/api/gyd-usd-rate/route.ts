
import { NextResponse } from 'next/server';

// Ticker for GYD to USD exchange rate
const DATA_URL = 'https://query1.finance.yahoo.com/v8/finance/chart/GYDUSD=X?interval=1m';

export async function GET() {
  try {
    // We add a random query parameter to try and bypass server-side caching on Yahoo's end.
    const response = await fetch(`${DATA_URL}&no_cache=${Math.random()}`, {
      // Force a fresh fetch every time and prevent caching.
      cache: 'no-store',
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Yahoo Finance API Error (GYD/USD): Status ${response.status}`, errorText);
      return NextResponse.json(
        { error: 'Failed to fetch from upstream API.', details: errorText },
        { status: response.status }
      );
    }

    const data = await response.json();
    const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;

    if (typeof price !== 'number' || price === 0) {
      console.error("Invalid data format from Yahoo Finance API (GYD/USD):", data);
      return NextResponse.json(
        { error: 'Invalid data format from upstream API.' },
        { status: 500 }
      );
    }
    
    // Invert the price to get USD/GYD
    const invertedPrice = 1 / price;

    // Return the inverted price in a structured object
    return NextResponse.json({ price: invertedPrice });

  } catch (error) {
    console.error("Error in gyd-usd-rate API route:", error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown internal error occurred.';
    return NextResponse.json(
      { error: 'Internal server error.', details: errorMessage },
      { status: 500 }
    );
  }
}
