import Link from 'next/link';
import { GridTable, GridColumn } from 'react-basics';
import { useMessages, useLocale } from '@/components/hooks';
import styles from './PageAccessTable.module.css';

interface PageAccessTableProps {
  data: any[];
}

export default function PageAccessTable({ data = [] }: PageAccessTableProps) {
  const { formatMessage, labels } = useMessages();
  const { locale } = useLocale();

  if (!data?.length) {
    return null;
  }

  return (
    <GridTable data={data}>
      <GridColumn name="title" label={formatMessage(labels.title)}>
        {row => {
          const createdAt = row.createdAt ? new Date(row.createdAt).toLocaleString(locale) : null;
          const createdBy = row.user?.username;

          return (
            <Link href={`/page-access/${row.id}`} className={styles.link}>
              <span className={styles.title}>{row.title}</span>
              {row.description && <span className={styles.description}>{row.description}</span>}
              <span className={styles.meta}>
                <span className={styles.metaItem}>
                  <strong>{formatMessage(labels.slug)}:</strong>
                  <span className={styles.slug}>/{row.slug}</span>
                </span>
                {createdBy && (
                  <span className={styles.metaItem}>
                    <strong>{formatMessage(labels.createdBy)}:</strong>
                    <span>{createdBy}</span>
                  </span>
                )}
                {createdAt && (
                  <span className={styles.metaItem}>
                    <strong>{formatMessage(labels.created)}:</strong>
                    <span>{createdAt}</span>
                  </span>
                )}
              </span>
            </Link>
          );
        }}
      </GridColumn>
      <GridColumn name="logs" label={formatMessage(labels.logs)} alignment="end">
        {row => row?._count?.logs ?? 0}
      </GridColumn>
    </GridTable>
  );
}
