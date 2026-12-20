'use client';
import { Text } from '@astryxdesign/core/Text';
import { SiteLayout } from '../components/site-layout';

export default function Loading() {
  return <SiteLayout reading><Text color="secondary">식단을 불러오고 있어요.</Text></SiteLayout>;
}
