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
import styles from './WebsiteEditForm.module.css';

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
        <p className={styles.help}>
          트래킹 코드의 data-website-id에 들어가는 수집 대상 ID입니다. 같은 ID의 코드를 여러
          사이트에 설치하면 이 사이트의 통계로 함께 집계됩니다.
        </p>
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
        <p className={styles.help}>
          사이트의 대표 도메인입니다. 예: hera119.com. 수집을 이 도메인으로 제한하려면 아래 허용
          도메인에도 입력하세요.
        </p>
      </FormRow>
      <FormRow label="허용 도메인 (선택)">
        <FormInput data-test="input-allowed-domains" name="allowedDomains">
          <TextArea
            rows={5}
            placeholder={'hera119.com\nexample.com\n남성전문몰.com'}
            aria-describedby="allowed-domains-help"
          />
        </FormInput>
        <div id="allowed-domains-help" className={styles.help}>
          <p>
            특정 도메인과 그 하위 도메인에서만 방문 기록을 수집하고 싶을 때 입력하세요. 테스트
            사이트나 다른 사이트에 같은 코드가 설치되어 통계가 섞이는 것을 줄입니다.
          </p>
          <ul>
            <li>
              <strong>비워두면:</strong> 도메인 제한 없이 같은 사이트 ID로 전송된 방문 기록을
              수집합니다. 위 Domain에 hera119.com을 입력해도 수집 출처가 제한되지는 않습니다.
            </li>
            <li>
              <strong>hera119.com을 입력하면:</strong> hera119.com, www.hera119.com,
              shop.hera119.com 등과 모든 하위 도메인을 허용합니다. example.com은 제외됩니다.
            </li>
            <li>
              <strong>shop.hera119.com을 입력하면:</strong> shop.hera119.com과 그 하위 도메인만
              허용합니다. hera119.com과 www.hera119.com은 제외됩니다.
            </li>
            <li>
              <strong>여러 도메인을 허용하려면:</strong> hera119.com과 example.com을 각각 다른 줄에
              입력하세요. 두 도메인과 각각의 모든 하위 도메인이 허용됩니다.
            </li>
            <li>
              <strong>와일드카드:</strong> *.hera119.com은 하위 도메인만 허용합니다. 루트 도메인인
              hera119.com까지 허용하려면 hera119.com을 입력하면 됩니다.
            </li>
          </ul>
          <p>
            https://, 포트 번호, 경로 없이 도메인만 입력하세요. 한글 도메인도 사용할 수 있습니다. 이
            설정은 수집 요청의 출처를 확인하며, 방문자가 이전에 방문한 유입 사이트를 제한하는 설정은
            아닙니다.
          </p>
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
