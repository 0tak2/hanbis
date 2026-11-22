'use client';

import type { MenuImage } from '@hanbis/contracts';
import { HStack } from '@astryxdesign/core/HStack';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';

export function Brand() {
  return <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
    <Link href="/" weight="bold" size="xl" color="primary">hanbis</Link>
    <Text color="secondary">직장인의 든든한 점심</Text>
  </HStack>;
}

export function formatDate(date: string) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
  }).format(new Date(`${date}T00:00:00+09:00`));
}

export function MenuNotice() {
  return <Text as="p" color="secondary">메뉴는 자동으로 인식해 실제 내용과 다를 수 있어요. 정확한 식단은 원본 이미지를 확인해 주세요.</Text>;
}

export function OcrText({ image, preview = false }: { image: MenuImage; preview?: boolean }) {
  const message = image.ocrStatus === 'PENDING' ? '메뉴를 준비하고 있어요.'
    : image.ocrStatus === 'PROCESSING' ? '메뉴를 읽고 있어요.'
      : image.ocrStatus === 'FAILED' ? '메뉴를 읽지 못했어요.'
        : image.ocrText?.trim() ? null : '읽을 수 있는 메뉴가 없어요.';
  if (message) return <Text color="secondary">{message}</Text>;
  if (preview) return <Text maxLines={4} hasTruncateTooltip={false}>{image.ocrText}</Text>;
  return <pre style={{ margin: 0, font: 'inherit', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: 'var(--color-text-primary)' }}>{image.ocrText}</pre>;
}
