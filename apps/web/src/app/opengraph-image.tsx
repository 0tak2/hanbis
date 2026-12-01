import { ImageResponse } from 'next/og';

export const alt = 'hanbis · 오늘의 한뷔';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  // ImageResponse uses its own flex renderer, outside the Astryx DOM layout.
  return new ImageResponse(<section style={{ display: 'flex', width: '100%', height: '100%',
    alignItems: 'center', justifyContent: 'center', background: '#f5f1e8', color: '#24372c', fontSize: 144 }}>hanbis</section>, size);
}
