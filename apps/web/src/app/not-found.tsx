'use client';
import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { VStack } from '@astryxdesign/core/VStack';

export default function NotFound() {
  return <VStack as="main" padding={6} gap={4}>
    <Heading level={1}>한뷔를 찾을 수 없어요.</Heading>
    <Button label="오늘의 한뷔로 돌아가기" href="/" />
  </VStack>;
}
