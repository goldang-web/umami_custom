import { Metadata } from 'next';
import PageAccessListPage from './PageAccessListPage';

export const metadata: Metadata = {
  title: 'Page access logs',
};

export default function PageAccessPage() {
  return <PageAccessListPage />;
}
