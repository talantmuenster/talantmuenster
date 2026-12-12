import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const imageUrl = url.searchParams.get('url');

    if (!imageUrl) {
      return NextResponse.json({ error: 'URL не предоставлен' }, { status: 400 });
    }

    // Decode the URL if needed
    const decodedUrl = decodeURIComponent(imageUrl);

    // Only proxy images from our Firebase / Google Cloud Storage
    let parsed: URL;
    try {
      parsed = new URL(decodedUrl);
    } catch {
      return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });
    }
    const allowedHost =
      parsed.hostname === 'firebasestorage.googleapis.com' ||
      parsed.hostname === 'storage.googleapis.com' ||
      parsed.hostname.endsWith('.firebasestorage.app');
    if (parsed.protocol !== 'https:' || !allowedHost) {
      return NextResponse.json({ error: 'URL not allowed' }, { status: 403 });
    }
    console.log('Proxying image from:', decodedUrl);

    // Fetch the image from Firebase Storage
    const response = await fetch(parsed.toString(), { redirect: 'error' });

    if (!response.ok) {
      console.error('Failed to fetch image:', response.status, response.statusText);
      return NextResponse.json(
        { error: `Failed to load image: ${response.status}` },
        { status: response.status }
      );
    }

    // Get the image data
    const buffer = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') || 'image/png';
    if (!contentType.startsWith('image/')) {
      return NextResponse.json({ error: 'Not an image' }, { status: 415 });
    }

    // Return the image with proper headers
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000', // Cache for 1 year
      },
    });
  } catch (error: any) {
    console.error('Image proxy error:', error);
    return NextResponse.json(
      { error: 'Failed to proxy image' },
      { status: 500 }
    );
  }
}
