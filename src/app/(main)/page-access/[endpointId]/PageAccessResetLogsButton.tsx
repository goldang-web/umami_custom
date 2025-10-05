'use client';
import { Button, Icon, Icons, Modal, ModalTrigger, useToasts } from 'react-basics';
import ConfirmationForm from '@/components/common/ConfirmationForm';
import { useApi, useMessages } from '@/components/hooks';

interface PageAccessResetLogsButtonProps {
  endpointId: string;
  onReset?: () => void;
}

export default function PageAccessResetLogsButton({
  endpointId,
  onReset,
}: PageAccessResetLogsButtonProps) {
  const { formatMessage, labels, messages } = useMessages();
  const { del, useMutation } = useApi();
  const { showToast } = useToasts();
  const { mutateAsync, error, isPending } = useMutation({
    mutationFn: () => del(`/page-access/${endpointId}/logs`),
  });

  const handleConfirm = async (close: () => void) => {
    try {
      await mutateAsync();
      showToast({ message: formatMessage(messages.saved), variant: 'success' });
      onReset?.();
      close();
    } catch (err) {
      // error displayed in form
    }
  };

  return (
    <ModalTrigger>
      <Button variant="danger">
        <Icon>
          <Icons.Refresh />
        </Icon>
        {formatMessage(labels.resetLogs)}
      </Button>
      <Modal title={formatMessage(labels.resetLogs)}>
        {(close: () => void) => (
          <ConfirmationForm
            message={formatMessage(messages.confirmReset, { target: formatMessage(labels.logs) })}
            buttonVariant="danger"
            isLoading={isPending}
            error={error as string}
            onConfirm={() => handleConfirm(close)}
            onClose={close}
          />
        )}
      </Modal>
    </ModalTrigger>
  );
}
