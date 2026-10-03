import { useContext, useMemo, useRef } from 'react';
import {
  SubmitButton,
  Form,
  FormInput,
  FormRow,
  FormButtons,
  TextField,
  TextArea,
} from 'react-basics';
import { useApi, useMessages, useModified } from '@/components/hooks';
import { DOMAIN_REGEX } from '@/lib/constants';
import { WebsiteContext } from '@/app/(main)/websites/[websiteId]/WebsiteProvider';
import { displayDomain, normalizeAllowedDomains } from '@/lib/domain';

function parseAllowedDomains(value?: string | null): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(/[\r\n,]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function formatAllowedDomainsForDisplay(value?: string | null): string {
  return parseAllowedDomains(value).map(displayDomain).join('\n');
}

function formatAllowedDomainsForSubmit(value?: string | null): string | null {
  const domains = parseAllowedDomains(value);

  if (domains.length === 0) {
    return null;
  }

  return normalizeAllowedDomains(domains.join(','));
}

export function WebsiteEditForm({ websiteId, onSave }: { websiteId: string; onSave?: () => void }) {
  const website = useContext(WebsiteContext);
  const { formatMessage, labels, messages } = useMessages();
  const { post, useMutation } = useApi();
  const { mutate, error } = useMutation({
    mutationFn: (data: any) => post(`/websites/${websiteId}`, data),
  });
  const ref = useRef(null);
  const { touch } = useModified();
  const formError = typeof error === 'string' ? error : error?.message;

  const initialValues = useMemo(() => {
    if (!website) {
      return website;
    }

    return {
      ...website,
      allowedDomains: formatAllowedDomainsForDisplay(website.allowedDomains),
    };
  }, [website]);

  const handleSubmit = async (data: any) => {
    const formattedDomains = formatAllowedDomainsForDisplay(data.allowedDomains);
    const payload = {
      ...data,
      allowedDomains: formatAllowedDomainsForSubmit(data.allowedDomains),
    };

    mutate(payload, {
      onSuccess: async () => {
        ref.current.reset({ ...data, allowedDomains: formattedDomains });
        touch(`website:${website.id}`);
        onSave?.();
      },
    });
  };

  return (
    <Form ref={ref} onSubmit={handleSubmit} error={formError} values={initialValues}>
      <FormRow label={formatMessage(labels.websiteId)}>
        <TextField data-test="text-field-websiteId" value={website?.id} readOnly allowCopy />
      </FormRow>
      <FormRow label={formatMessage(labels.name)}>
        <FormInput
          data-test="input-name"
          name="name"
          rules={{ required: formatMessage(labels.required) }}
        >
          <TextField />
        </FormInput>
      </FormRow>
      <FormRow label={formatMessage(labels.domain)}>
        <FormInput
          data-test="input-domain"
          name="domain"
          rules={{
            required: formatMessage(labels.required),
            pattern: {
              value: DOMAIN_REGEX,
              message: formatMessage(messages.invalidDomain),
            },
          }}
        >
          <TextField />
        </FormInput>
      </FormRow>
      <FormRow label="허용 도메인">
        <FormInput data-test="input-allowed-domains" name="allowedDomains">
          <TextArea rows={5} placeholder="남성전문몰.com\nshop.example.com\n*.service.com" />
        </FormInput>
        <div style={{ fontSize: '12px', color: '#666', marginTop: '8px' }}>
          한글 도메인도 각 줄에 하나씩 입력할 수 있습니다. 입력한 도메인과 모든 서브도메인이
          자동으로 허용됩니다. 예: 남성전문몰.com
        </div>
      </FormRow>
      <FormButtons>
        <SubmitButton data-test="button-submit" variant="primary">
          {formatMessage(labels.save)}
        </SubmitButton>
      </FormButtons>
    </Form>
  );
}

export default WebsiteEditForm;
