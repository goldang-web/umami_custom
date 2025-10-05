'use client';
import { useRouter } from 'next/navigation';
import { Button, Icon, Icons, Modal, ModalTrigger, Text, useToasts } from 'react-basics';
import { useMessages, useModified } from '@/components/hooks';
import PageAccessAddForm from './PageAccessAddForm';

export default function PageAccessAddButton() {
  const { formatMessage, labels, messages } = useMessages();
  const { showToast } = useToasts();
  const { touch } = useModified();
  const router = useRouter();

  const handleSuccess = (endpoint: any, close: () => void) => {
    showToast({ message: formatMessage(messages.saved), variant: 'success' });
    touch('page-access-endpoints');
    close();
    if (endpoint?.id) {
      router.push(`/page-access/${endpoint.id}`);
    }
  };

  return (
    <ModalTrigger>
      <Button variant="primary">
        <Icon>
          <Icons.Plus />
        </Icon>
        <Text>{formatMessage(labels.addPageAccess)}</Text>
      </Button>
      <Modal title={formatMessage(labels.addPageAccess)}>
        {(close: () => void) => (
          <PageAccessAddForm
            onSuccess={endpoint => handleSuccess(endpoint, close)}
            onCancel={close}
          />
        )}
      </Modal>
    </ModalTrigger>
  );
}
