'use client';

import { useCallback, useState } from 'react';
import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import useSWR from 'swr';
import useCookie from 'react-use-cookie';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useFireEvents } from '@gitroom/helpers/utils/use.fire.events';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import {
  usePixelEvent,
  usePixelsEnabled,
} from '@gitroom/react/helpers/use.track';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { TrackEnum } from '@gitroom/nestjs-libraries/user/track.enum';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';
import { useAttribution } from '@gitroom/frontend/components/auth/attribution.component';

type Inputs = {
  company?: string;
};

const useMagicLink = (token: string) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch('/auth/magic-link/check', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    // a refused check says nothing about the link
    if (!response.ok) {
      throw new Error('Could not check the link');
    }

    return response.json();
  }, [fetch, token]);

  return useSWR<{ valid: boolean; register: boolean }>(
    `magic-link-${token}`,
    load,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    }
  );
};

export function MagicLinkConfirm() {
  const t = useT();
  const params = useParams();
  const token = String(params.token);
  const { data, error: checkError, isLoading } = useMagicLink(token);
  const { termsUrl, privacyUrl } = useVariables();
  const fetchData = useFetch();
  const fireEvents = useFireEvents();
  const pixelsEnabled = usePixelsEnabled();
  const pixelEvent = usePixelEvent();
  const getAttribution = useAttribution();
  const [datafast_visitor_id] = useCookie('datafast_visitor_id');
  const [loading, setLoading] = useState(false);
  const [used, setUsed] = useState(false);
  const [error, setError] = useState('');
  const genericError = t(
    'error_occurred',
    'An error occurred. Please try again.'
  );
  const form = useForm<Inputs>();

  const onSubmit: SubmitHandler<Inputs> = async ({ company }) => {
    setLoading(true);
    setError('');
    const response = await fetchData('/auth/magic-link/confirm', {
      method: 'POST',
      body: JSON.stringify({
        token,
        datafast_visitor_id,
        ...(data?.register
          ? {
              company,
              attribution: getAttribution(),
              ...(pixelsEnabled ? { trackSignup: true } : {}),
            }
          : {}),
      }),
    });

    if (response.status !== 200) {
      setLoading(false);
      setError(
        response.status === 400
          ? await response.text()
          : response.status === 429
          ? t(
              'magic_link_limit',
              'Too many requests. Please try again in an hour.'
            )
          : genericError
      );
      return;
    }

    const { can, register, track } = await response.json();
    if (!can) {
      setLoading(false);
      setUsed(true);
      return;
    }

    if (register) {
      fireEvents('register');
      // the server sent the sign-up to the ads platforms
      if (track) {
        pixelEvent(TrackEnum.CompleteRegistration, undefined, track);
      }
    }
  };

  if (isLoading) {
    return <LoadingComponent />;
  }

  if (checkError) {
    return <div>{genericError}</div>;
  }

  if (used || !data?.valid) {
    return (
      <div className="flex flex-1 flex-col">
        <div>
          {t(
            'magic_link_invalid',
            'This link has expired or was already used.'
          )}
        </div>
        <p className="mt-4 text-sm">
          <Link href="/auth/magic-link" className="underline cursor-pointer">
            {t('magic_link_new', 'Ask for a new link')}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div>
            <h1 className="text-3xl font-bold text-start mb-4">
              {data.register
                ? t('create_account', 'Create Account')
                : t('sign_in', 'Sign In')}
            </h1>
          </div>
          {data.register && (
            <div className="text-textColor">
              <Input
                label="Company"
                translationKey="label_company"
                {...form.register('company', { required: true, minLength: 3 })}
                autoComplete="off"
                type="text"
                placeholder={t('label_company', 'Company')}
              />
            </div>
          )}
          {data.register && !!termsUrl && !!privacyUrl && (
            <div className="text-[12px]">
              {t(
                'by_registering_you_agree_to_our',
                'By registering you agree to our'
              )}
              &nbsp;
              <a
                href={termsUrl}
                className="underline hover:font-bold"
                rel="nofollow"
              >
                {t('terms_of_service', 'Terms of Service')}
              </a>
              &nbsp;
              {t('and', 'and')}&nbsp;
              <a
                href={privacyUrl}
                rel="nofollow"
                className="underline hover:font-bold"
              >
                {t('privacy_policy', 'Privacy Policy')}
              </a>
            </div>
          )}
          {!!error && <div className="mt-4 text-sm text-red-400">{error}</div>}
          <div className="w-full flex mt-6">
            <Button
              type="submit"
              className="flex-1 !h-[52px] !rounded-[10px]"
              loading={loading}
            >
              {data.register
                ? t('create_account', 'Create Account')
                : t('sign_in_1', 'Sign in')}
            </Button>
          </div>
        </form>
      </FormProvider>
    </div>
  );
}
