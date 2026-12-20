import { MenuDetailSkeleton } from '../../../components/menu-detail-skeleton';
import { SiteLayout } from '../../../components/site-layout';

export default function Loading() {
  return <SiteLayout reading><MenuDetailSkeleton /></SiteLayout>;
}
