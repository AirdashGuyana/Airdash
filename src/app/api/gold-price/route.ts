
import { NextResponse } from 'next/server';

const GOLD_API_URL = 'https://gold.g.apised.com/v1/latest?base_currency=USD&metals=XAU';
const API_KEY = process.env.GOLD_API_KEY;

export async function GET() {
  if (!API_KEY) {
    console.error('GOLD_API_KEY is not set in environment variables.');
    return NextResponse.json({ error: 'Server configuration error.' }, { status: 500 });
  }

  try {
    const response = await fetch(GOLD_API_URL, {
      headers: {
        'x-api-key': API_KEY,
        'Accept': 'application/json',
      },
      // Use Next.js revalidation to cache results for a short period
      next: { revalidate: 15 },
    });

    if (!response.ok) {
      console.error(`Gold API request failed with status: ${response.status}`);
      const errorText = await response.text();
      console.error('Error details:', errorText);
      return NextResponse.json({ error: 'Failed to fetch data from Gold API.', details: errorText }, { status: response.status });
    }

    const data = await response.json();
    
    // The API returns rates for different metals, we need XAU
    const goldPrice = data?.rates?.XAU;

    if (typeof goldPrice !== 'number') {
        console.error('Gold price (XAU) not found or not a number in API response:', data);
        return NextResponse.json({ error: 'Invalid data format from Gold API.' }, { status: 500 });
    }
    
    return NextResponse.json({ price: goldPrice });

  } catch (error) {
    console.error('An unexpected error occurred while fetching gold price:', error);
    return NextResponse.json({ error: 'An internal server error occurred.' }, { status: 500 });
  }
}
