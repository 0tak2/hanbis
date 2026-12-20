'use client';

import { IconButton } from '@astryxdesign/core/IconButton';
import { Text } from '@astryxdesign/core/Text';

export function HanbiLikeButton({ name, isLiked, pending, disabled = false, onToggle }: {
  name: string; isLiked: boolean; pending: boolean; disabled?: boolean; onToggle: () => void;
}) {
  const label = `${name} 즐겨찾기 ${isLiked ? '해제' : '등록'}`;
  return <IconButton label={label} tooltip={label} aria-pressed={isLiked} variant="ghost"
    icon={<Text size="xl" color={isLiked ? 'primary' : 'secondary'} aria-hidden="true">{isLiked ? '★' : '☆'}</Text>}
    isLoading={pending} isDisabled={disabled} onClick={(event) => { event.stopPropagation(); onToggle(); }} />;
}
