import { Metadata } from 'next';
import PageAccessDetailsPage from './PageAccessDetailsPage';

export const metadata: Metadata = {
  title: 'Page access logs',
};

export default async function PageAccessDetailsRoute({
  params,
}: {
  params: Promise<{ endpointId: string }>;
}) {
  const { endpointId } = await params;

  return <PageAccessDetailsPage endpointId={endpointId} />;
}
