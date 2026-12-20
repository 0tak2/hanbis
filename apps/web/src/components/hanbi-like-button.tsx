'use client';

import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon } from '@astryxdesign/core/Icon';
import { Star } from 'lucide-react';

export function HanbiLikeButton({ name, isLiked, pending, disabled = false, onToggle }: {
  name: string; isLiked: boolean; pending: boolean; disabled?: boolean; onToggle: () => void;
}) {
  const label = `${name} 즐겨찾기 ${isLiked ? '해제' : '등록'}`;
  return <IconButton label={label} tooltip={label} aria-pressed={isLiked} variant="ghost"
    icon={<Icon icon={Star} size="lg" color={isLiked ? 'yellow' : 'secondary'} style={{ fill: isLiked ? 'currentColor' : 'none' }} />}
    isLoading={pending} isDisabled={disabled} onClick={(event) => { event.stopPropagation(); onToggle(); }} />;
}
