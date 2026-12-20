'use client';
import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { SiteLayout } from '../components/site-layout';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <SiteLayout reading><VStack gap={4}>
    <Heading level={1}>식단을 불러오지 못했어요.</Heading>
    <Text>잠시 후 다시 확인해 주세요.</Text>
    <Button label="다시 불러오기" onClick={reset} />
  </VStack></SiteLayout>;
}
