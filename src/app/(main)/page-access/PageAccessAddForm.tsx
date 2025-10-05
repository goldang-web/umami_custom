'use client';
import { useState } from 'react';
import {
  Form,
  FormRow,
  FormInput,
  FormButtons,
  TextField,
  TextArea,
  Button,
  SubmitButton,
} from 'react-basics';
import { useApi, useMessages } from '@/components/hooks';
import {
  normalizePageAccessSlug,
  isValidPageAccessSlug,
  isReservedPageAccessSlug,
} from '@/lib/pageAccess';

interface PageAccessAddFormProps {
  onSuccess?: (endpoint: any) => void;
  onCancel?: () => void;
}

export default function PageAccessAddForm({ onSuccess, onCancel }: PageAccessAddFormProps) {
  const { formatMessage, labels, messages } = useMessages();
  const { post, useMutation } = useApi();
  const [formError, setFormError] = useState<string | null>(null);
  const { mutateAsync, error, isPending } = useMutation({
    mutationFn: (payload: any) => post('/page-access', payload),
  });

  const handleSubmit = async (values: Record<string, any>) => {
    setFormError(null);
    const { title, description, slug } = values;
    const normalizedSlug = normalizePageAccessSlug(slug);

    if (!normalizedSlug || !isValidPageAccessSlug(normalizedSlug)) {
      setFormError(formatMessage(messages.invalidPageAccessSlug));
      return;
    }

    if (isReservedPageAccessSlug(normalizedSlug)) {
      setFormError(formatMessage(messages.reservedPageAccessSlug));
      return;
    }

    const payload = {
      title: title.trim(),
      description: description?.trim() || undefined,
      slug: normalizedSlug,
    };

    try {
      const result = await mutateAsync(payload);
      onSuccess?.(result);
    } catch (err) {
      // error is handled by react-query state
    }
  };

  const combinedError = formError || (error as string);

  return (
    <Form onSubmit={handleSubmit} error={combinedError}>
      <FormRow label={formatMessage(labels.title)}>
        <FormInput
          name="title"
          rules={{ required: formatMessage(labels.required) }}
          data-test="page-access-input-title"
        >
          <TextField autoComplete="off" disabled={isPending} />
        </FormInput>
      </FormRow>
      <FormRow label={formatMessage(labels.description)}>
        <FormInput name="description">
          <TextArea autoComplete="off" rows={3} disabled={isPending} />
        </FormInput>
      </FormRow>
      <FormRow label={formatMessage(labels.slug)}>
        <FormInput
          name="slug"
          rules={{ required: formatMessage(labels.required) }}
          data-test="page-access-input-slug"
        >
          <TextField autoComplete="off" disabled={isPending} />
        </FormInput>
      </FormRow>
      <FormButtons flex>
        <SubmitButton variant="primary" disabled={isPending}>
          {formatMessage(labels.save)}
        </SubmitButton>
        <Button onClick={onCancel} disabled={isPending}>
          {formatMessage(labels.cancel)}
        </Button>
      </FormButtons>
    </Form>
  );
}
