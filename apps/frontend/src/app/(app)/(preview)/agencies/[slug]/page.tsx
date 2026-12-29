export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import Link from 'next/link';
import { internalFetch } from '@gitroom/helpers/utils/internal.fetch';
import SafeImage from '@gitroom/react/helpers/safe.image';
import { getT } from '@gitroom/react/translation/get.translation.service.backend';
import {
  AgencyLinks,
  PublicAgency,
} from '@gitroom/frontend/components/agencies/agency.links';

export const metadata: Metadata = {
  title: 'Post.aí Agência',
  description: '',
};

export default async function Page(props: {
  params: Promise<{
    slug: string;
  }>;
}) {
  const t = await getT();
  const { slug: rawSlug } = await props.params;
  // the route gives the slug still percent-encoded
  const slug = (() => {
    try {
      return decodeURIComponent(rawSlug);
    } catch {
      return rawSlug;
    }
  })();
  const response = await internalFetch(
    `/public/agencies/${encodeURIComponent(slug)}`
  );

  if (!response.ok) {
    return (
      <div className="flex flex-col gap-[16px]">
        <p>{t('agency_not_found', 'Agency not found.')}</p>
        <Link href="/agencies" className="underline">
          {t('agency_see_all', 'See all agencies')}
        </Link>
      </div>
    );
  }

  const agency: PublicAgency = await response.json();

  return (
    <div className="flex flex-col gap-[20px]">
      <Link href="/agencies" className="underline text-[14px]">
        {t('agency_all', 'All agencies')}
      </Link>
      <div className="flex items-center gap-[16px]">
        {agency.logo && (
          <SafeImage
            src={agency.logo.path}
            width={80}
            height={80}
            alt={agency.name}
            className="w-[80px] h-[80px] rounded-[8px] object-cover"
          />
        )}
        <h1 className="text-[32px] font-[600]">{agency.name}</h1>
      </div>
      <p className="text-[16px]">{agency.shortDescription}</p>
      <p className="text-[15px] whitespace-pre-wrap">{agency.description}</p>
      <div className="text-[14px] text-textItemBlur">
        {agency.niches.join(' · ')}
      </div>
      <AgencyLinks agency={agency} />
    </div>
  );
}
