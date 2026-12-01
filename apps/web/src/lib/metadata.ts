import type { Metadata } from 'next';

export function pageMetadata(title: string, description: string, path: string, imageUrl?: string | null): Metadata {
  const images = [{ url: imageUrl ?? '/opengraph-image', width: 1200, height: 630, alt: title }];
  return { title, description, alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: 'hanbis', locale: 'ko_KR', type: 'website', images },
    twitter: { card: 'summary_large_image', title, description, images } };
}
