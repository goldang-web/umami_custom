import { Metadata } from 'next';
import VisitorFlowsTable from './VisitorFlowsTable';

export default async function VisitorFlowsPage({ params }: { params: { websiteId: string } }) {
  const { websiteId } = await params;

  return (
    <div>
      <VisitorFlowsTable websiteId={websiteId} />
    </div>
  );
}

export const metadata: Metadata = {
  title: '방문자 경로 추적',
};
