import { FC } from 'react';

export interface PublicAgency {
  name: string;
  slug: string | null;
  website: string | null;
  facebook: string | null;
  instagram: string | null;
  twitter: string | null;
  linkedIn: string | null;
  youtube: string | null;
  tiktok: string | null;
  shortDescription: string;
  description: string;
  logo: { path: string } | null;
  niches: string[];
}

// Instagram, X and TikTok are free text: only http(s) addresses become links
const safeHref = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : null;
  } catch (err) {
    return null;
  }
};

export const AgencyLinks: FC<{ agency: PublicAgency }> = ({ agency }) => {
  const links = [
    { label: 'Site', value: agency.website },
    { label: 'Facebook', value: agency.facebook },
    { label: 'Instagram', value: agency.instagram },
    { label: 'X', value: agency.twitter },
    { label: 'LinkedIn', value: agency.linkedIn },
    { label: 'YouTube', value: agency.youtube },
    { label: 'TikTok', value: agency.tiktok },
  ].filter((link) => !!link.value);

  return (
    <ul className="flex flex-wrap gap-x-[16px] gap-y-[4px] text-[14px]">
      {links.map((link) => {
        const href = safeHref(link.value!);
        return (
          <li key={link.label}>
            <span className="text-textItemBlur">{link.label}: </span>
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="underline"
              >
                {link.value}
              </a>
            ) : (
              <span>{link.value}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
};
