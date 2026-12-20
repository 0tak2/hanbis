import { ImageResponse } from 'next/og';
import { colors } from '../design-system/tokens';

export const alt = '한비 · 오늘의 식단';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  // ImageResponse는 별도 렌더러를 사용하므로 기본 요소와 인라인 스타일을 사용한다.
  return new ImageResponse(<section style={{ display: 'flex', width: '100%', height: '100%',
    alignItems: 'center', justifyContent: 'center', background: colors.storeAvailable[0], color: colors.ink[0], fontSize: 144 }}>hanbi</section>, size);
}
