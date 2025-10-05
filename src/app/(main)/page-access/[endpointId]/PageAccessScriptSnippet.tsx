'use client';
import { useEffect, useMemo, useState } from 'react';
import { Button, Icon, Icons, Text, useToasts } from 'react-basics';
import { useMessages } from '@/components/hooks';
import styles from './PageAccessDetails.module.css';

interface PageAccessScriptSnippetProps {
  slug: string;
}

export default function PageAccessScriptSnippet({ slug }: PageAccessScriptSnippetProps) {
  const { formatMessage, labels, messages } = useMessages();
  const { showToast } = useToasts();
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  const scriptSnippet = useMemo(() => {
    const base = origin || '';
    return `<script src="${base ? `${base}/` : '/'}${slug}" async></script>`;
  }, [origin, slug]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(scriptSnippet);
      showToast({ message: formatMessage(messages.copiedToClipboard), variant: 'success' });
    } catch (err) {
      showToast({ message: formatMessage(messages.copyFailed), variant: 'error' });
    }
  };

  return (
    <div className={styles.snippetCard}>
      <div className={styles.snippetHeader}>
        <Text style={{ fontWeight: 600 }}>{formatMessage(labels.scriptSnippet)}</Text>
        <Button variant="secondary" onClick={handleCopy}>
          <Icon>
            <Icons.Copy />
          </Icon>
          <Text>{formatMessage(labels.copy)}</Text>
        </Button>
      </div>
      <pre className={styles.snippetCode}>
        <code>{scriptSnippet}</code>
      </pre>
    </div>
  );
}
