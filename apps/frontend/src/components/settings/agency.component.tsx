'use client';

import React, { FC, useCallback, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { FormProvider, useForm } from 'react-hook-form';
import { classValidatorResolver } from '@hookform/resolvers/class-validator';
import clsx from 'clsx';
import Link from 'next/link';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Input } from '@gitroom/react/form/input';
import { Textarea } from '@gitroom/react/form/textarea';
import { Button } from '@gitroom/react/form/button';
import { showMediaBox } from '@gitroom/frontend/components/media/media.component';
import { CreateAgencyDto } from '@gitroom/nestjs-libraries/dtos/agencies/create.agency.dto';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';

const NICHES = [
  'Real Estate',
  'Fashion',
  'Health and Fitness',
  'Beauty',
  'Travel',
  'Food',
  'Tech',
  'Gaming',
  'Parenting',
  'Education',
  'Business',
  'Finance',
  'DIY',
  'Pets',
  'Lifestyle',
  'Sports',
  'Entertainment',
  'Art',
  'Photography',
  'Sustainability',
];

interface AgencySelf {
  id?: string;
  name?: string;
  slug?: string | null;
  website?: string | null;
  facebook?: string | null;
  instagram?: string | null;
  twitter?: string | null;
  linkedIn?: string | null;
  youtube?: string | null;
  tiktok?: string | null;
  shortDescription?: string;
  description?: string;
  approved?: boolean;
  logo?: { id: string; path: string } | null;
  niches?: { niche: string }[];
}

export const useAgencySelf = () => {
  const fetch = useFetch();

  const load = useCallback(async () => {
    return (await fetch('/agencies/self')).json();
  }, []);

  return useSWR<AgencySelf>('agency-self', load);
};

const AgencyComponent: FC = () => {
  const t = useT();
  const fetch = useFetch();
  const toaster = useToaster();
  const { data, isLoading, mutate } = useAgencySelf();
  const [saving, setSaving] = useState(false);
  const resolver = useMemo(() => classValidatorResolver(CreateAgencyDto), []);
  const form = useForm<CreateAgencyDto>({
    resolver,
    mode: 'onChange',
    defaultValues: { niches: [] },
  });

  useEffect(() => {
    if (!data) {
      return;
    }

    form.reset({
      name: data.name || '',
      website: data.website || '',
      facebook: data.facebook || '',
      instagram: data.instagram || '',
      twitter: data.twitter || '',
      linkedIn: data.linkedIn || '',
      youtube: data.youtube || '',
      tiktok: data.tiktok || '',
      shortDescription: data.shortDescription || '',
      description: data.description || '',
      niches: (data.niches || []).map((n) => n.niche),
      logo: data.logo ? { id: data.logo.id, path: data.logo.path } : undefined,
    });
  }, [data]);

  const logo = form.watch('logo');
  const niches = form.watch('niches') || [];

  const pickLogo = useCallback(() => {
    showMediaBox((media) => {
      form.setValue('logo', { id: media.id, path: media.path });
    });
  }, [form]);

  const toggleNiche = useCallback(
    (niche: string) => {
      const current = form.getValues('niches') || [];
      if (current.includes(niche)) {
        form.setValue(
          'niches',
          current.filter((n) => n !== niche),
          { shouldValidate: true }
        );
        return;
      }

      if (current.length >= 3) {
        return;
      }

      form.setValue('niches', [...current, niche], { shouldValidate: true });
    },
    [form]
  );

  const submit = useCallback(
    async (values: CreateAgencyDto) => {
      if (!values.logo?.id) {
        toaster.show(
          t('agency_logo_required', 'Choose a logo for the agency'),
          'warning'
        );
        return;
      }

      setSaving(true);
      const response = await fetch('/agencies', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSaving(false);

      if (!response.ok) {
        toaster.show(
          t('agency_failed', 'Could not save, please try again'),
          'warning'
        );
        return;
      }

      await mutate();
      toaster.show(
        t('agency_sent', 'Agency sent for review'),
        'success'
      );
    },
    [fetch, mutate, toaster, t]
  );

  if (isLoading) {
    return <LoadingComponent />;
  }

  return (
    <FormProvider {...form}>
      <div className="flex flex-col gap-[16px]">
        <div className="text-[20px] font-[600]">
          {t('agency', 'Agency')}
        </div>
        <div className="text-[13px] text-textItemBlur">
          {data?.id
            ? data.approved
              ? t(
                  'agency_approved',
                  'Your agency is approved and listed. Saving it again sends it for a new review.'
                )
              : t(
                  'agency_pending',
                  'Your agency is waiting for approval.'
                )
            : t(
                'agency_intro',
                'Register your agency to be listed on the public page. It is reviewed before it appears.'
              )}
          {data?.approved && data.slug && (
            <>
              {' '}
              <Link
                href={`/agencies/${encodeURIComponent(data.slug)}`}
                className="underline"
              >
                {t('agency_view_page', 'View the public page')}
              </Link>
            </>
          )}
        </div>

        <Input label={t('agency_name', 'Name')} name="name" />
        <Input label={t('agency_website', 'Website')} name="website" />
        <Input label="Facebook" name="facebook" />
        <Input label="Instagram" name="instagram" />
        <Input label="X" name="twitter" />
        <Input label="LinkedIn" name="linkedIn" />
        <Input label="YouTube" name="youtube" />
        <Input label="TikTok" name="tiktok" />
        <Input
          label={t('agency_short_description', 'Short description')}
          name="shortDescription"
        />
        <Textarea
          label={t('agency_description', 'Description')}
          name="description"
        />

        <div className="flex flex-col gap-[6px]">
          <div className="text-[14px]">{t('agency_logo', 'Logo')}</div>
          <div className="flex items-center gap-[12px]">
            {logo?.path && (
              <img
                src={logo.path}
                alt=""
                width={60}
                height={60}
                className="w-[60px] h-[60px] rounded-[8px] object-cover"
              />
            )}
            <Button type="button" secondary={true} onClick={pickLogo}>
              {t('agency_choose_logo', 'Choose logo')}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-[6px]">
          <div className="text-[14px]">
            {t('agency_niches', 'Niches (up to 3)')}
          </div>
          <div className="flex flex-wrap gap-[8px]">
            {NICHES.map((niche) => (
              <button
                type="button"
                key={niche}
                onClick={() => toggleNiche(niche)}
                className={clsx(
                  'rounded-[8px] border border-fifth px-[10px] py-[4px] text-[13px]',
                  niches.includes(niche) && 'bg-boxHover'
                )}
              >
                {niche}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Button
            type="button"
            onClick={form.handleSubmit(submit)}
            loading={saving}
            disabled={!niches.length}
          >
            {t('agency_save', 'Send for review')}
          </Button>
        </div>
      </div>
    </FormProvider>
  );
};

export default AgencyComponent;
