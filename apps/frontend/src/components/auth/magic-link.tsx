'use client';

import { useForm, SubmitHandler, FormProvider } from 'react-hook-form';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import Link from 'next/link';
import { Button } from '@gitroom/react/form/button';
import { Input } from '@gitroom/react/form/input';
import { useMemo, useState } from 'react';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import { ForgotPasswordDto } from '@gitroom/nestjs-libraries/dtos/auth/forgot.password.dto';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

type Inputs = {
  email: string;
};

export function MagicLink() {
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const resolver = useMemo(() => {
    return classValidatorResolver(ForgotPasswordDto);
  }, []);
  const form = useForm<Inputs>({
    resolver,
  });
  const fetchData = useFetch();
  const onSubmit: SubmitHandler<Inputs> = async (data) => {
    setLoading(true);
    const response = await fetchData('/auth/magic-link', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const result = await response.json().catch(() => ({}));
    setLoading(false);
    if (result.sent) {
      setSent(true);
      return;
    }

    form.setError('email', {
      message:
        result.reason === 'unavailable'
          ? t(
              'magic_link_unavailable',
              'Sending email is not set up on this server.'
            )
          : result.reason === 'limit' || response.status === 429
          ? t(
              'magic_link_limit',
              'Too many requests. Please try again in an hour.'
            )
          : t('error_occurred', 'An error occurred. Please try again.'),
    });
  };
  return (
    <div className="flex flex-1 flex-col">
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div>
            <h1 className="text-3xl font-bold text-start mb-4">
              {t('magic_link_title', 'Sign in with an email link')}
            </h1>
          </div>
          {!sent ? (
            <>
              <div className="space-y-4 text-textColor">
                <Input
                  label="Email"
                  translationKey="label_email"
                  {...form.register('email')}
                  type="email"
                  placeholder={t('email_address', 'Email Address')}
                />
              </div>
              <div className="text-center mt-6">
                <div className="w-full flex">
                  <Button
                    type="submit"
                    className="flex-1 !h-[52px] !rounded-[10px]"
                    loading={loading}
                  >
                    {t('magic_link_send', 'Send me the link')}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="text-start mt-6">
              {t(
                'magic_link_sent',
                'If this email can be used here, we sent it a link. It works once and expires in 15 minutes.'
              )}
            </div>
          )}
          <p className="mt-4 text-sm text-center">
            <Link href="/auth/login" className="underline cursor-pointer">
              {t('go_back_to_login', 'Go back to login')}
            </Link>
          </p>
        </form>
      </FormProvider>
    </div>
  );
}
