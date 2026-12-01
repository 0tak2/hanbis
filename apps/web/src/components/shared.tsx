'use client';

import type { HanbiDto } from '../dto/hanbi';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';

export function Brand() {
  return <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
    <Link href="/" weight="bold" size="xl" color="primary">hanbis</Link>
    <Text color="secondary">직장인의 든든한 점심</Text>
  </HStack>;
}

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

export function HanbiProfile({ hanbi }: { hanbi: HanbiDto }) {
  return <VStack gap={2}>
    {hanbi.isClosed && <Text weight="bold">폐업한 매장입니다. 이전 식단 이력을 보관하고 있어요.</Text>}
    {hanbi.address && <Text>{hanbi.address}</Text>}
    {hanbi.businessDays !== null && <Text color="secondary">정기 영업일: {hanbi.businessDays.length
      ? hanbi.businessDays.map((day) => weekdays[day]).join(' · ') : '없음'}</Text>}
    {hanbi.businessHours && <Text color="secondary">{hanbi.businessHours}</Text>}
    {hanbi.latitude !== null && hanbi.longitude !== null && <Link
      href={`https://www.google.com/maps/search/?api=1&query=${hanbi.latitude},${hanbi.longitude}`}
      target="_blank" rel="noopener noreferrer">지도 보기</Link>}
  </VStack>;
}
