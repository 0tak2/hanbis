import { StorePageSkeleton } from '../../../../../components/loading-skeletons';
import { SiteLayout } from '../../../../../components/site-layout';

export default function Loading() {
  return <SiteLayout reading><StorePageSkeleton isDetail /></SiteLayout>;
}
