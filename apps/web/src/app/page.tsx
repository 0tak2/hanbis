import type { TodayResponseDto } from '../dto/hanbi';
import { pageMetadata } from '../lib/metadata';
import { MenuLibrary } from '../components/menu-library';
import { api } from '../lib/api';

export const metadata = pageMetadata('오늘의 식단', '한식 뷔페의 오늘 식단을 확인하세요.', '/');

export default async function Home() {
  return <MenuLibrary data={await api<TodayResponseDto>('/api/v1/hanbis')} />;
}
