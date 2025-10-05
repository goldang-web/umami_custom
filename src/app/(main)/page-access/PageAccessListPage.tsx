'use client';
import { Loading } from 'react-basics';
import { useLogin, usePageAccessEndpoints, useMessages } from '@/components/hooks';
import DataTable from '@/components/common/DataTable';
import PageAccessHeader from './PageAccessHeader';
import PageAccessTable from './PageAccessTable';
import Empty from '@/components/common/Empty';

export default function PageAccessListPage() {
  const { user, isLoading: loginLoading } = useLogin();
  const { formatMessage, messages } = useMessages();
  const canManage = Boolean(user?.isAdmin);

  const queryResult = usePageAccessEndpoints(undefined, { enabled: canManage });

  if (loginLoading && !user) {
    return <Loading position="page" />;
  }

  if (!canManage) {
    return (
      <>
        <PageAccessHeader canManage={false} />
        <Empty message={formatMessage(messages.accessRestricted)} />
      </>
    );
  }

  return (
    <>
      <PageAccessHeader canManage={true} />
      <DataTable
        queryResult={queryResult}
        renderEmpty={() => <Empty message={formatMessage(messages.noPageAccessEndpoints)} />}
      >
        {({ data }) => <PageAccessTable data={data} />}
      </DataTable>
    </>
  );
}
