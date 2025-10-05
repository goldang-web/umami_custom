'use client';
import PageHeader from '@/components/layout/PageHeader';
import { useMessages } from '@/components/hooks';
import PageAccessAddButton from './PageAccessAddButton';

export default function PageAccessHeader({ canManage }: { canManage?: boolean }) {
  const { formatMessage, labels } = useMessages();

  return (
    <PageHeader title={formatMessage(labels.pageAccessLogs)}>
      {canManage && <PageAccessAddButton />}
    </PageHeader>
  );
}
