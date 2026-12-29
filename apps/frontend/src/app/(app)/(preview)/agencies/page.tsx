export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import Link from 'next/link';
import { internalFetch } from '@gitroom/helpers/utils/internal.fetch';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { getT } from '@gitroom/react/translation/get.translation.service.backend';
import { PublicAgency } from '@gitroom/frontend/components/agencies/agency.links';

export const metadata: Metadata = {
  title: 'Post.aí Agências',
  description: '',
};

export default async function Page() {
  const t = await getT();
  const response = await internalFetch('/public/agencies');
  const agencies: PublicAgency[] = response.ok ? await response.json() : [];

  return (
    <div className="flex flex-col gap-[24px]">
      <h1 className="text-[32px] font-[600]">{t('agencies_title', 'Agencies')}</h1>
      {!agencies.length && (
        <p className="text-textItemBlur">
          {t('agencies_empty', 'No agencies here yet.')}
        </p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-[16px]">
        {agencies.map((agency) => {
          const card = (
            <div className="bg-newBgColorInner rounded-[12px] p-[20px] flex gap-[16px] h-full">
              {agency.logo && (
                <SafeImage
                  src={agency.logo.path}
                  width={60}
                  height={60}
                  alt={agency.name}
                  className="w-[60px] h-[60px] rounded-[8px] object-cover shrink-0"
                />
              )}
              <div className="flex flex-col gap-[6px] min-w-0">
                <div className="text-[18px] font-[600]">{agency.name}</div>
                <div className="text-[14px] text-textItemBlur">
                  {agency.shortDescription}
                </div>
                <div className="text-[12px] text-textItemBlur">
                  {agency.niches.join(' · ')}
                </div>
              </div>
            </div>
          );

          return agency.slug ? (
            <Link
              key={agency.slug}
              href={`/agencies/${encodeURIComponent(agency.slug)}`}
            >
              {card}
            </Link>
          ) : (
            <div key={agency.name}>{card}</div>
          );
        })}
      </div>
    </div>
  );
}
