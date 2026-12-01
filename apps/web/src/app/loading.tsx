'use client';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';

export default function Loading() {
  return <VStack as="main" padding={6}><Text>식단을 불러오고 있어요.</Text></VStack>;
}
