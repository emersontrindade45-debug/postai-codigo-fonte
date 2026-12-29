import { Metadata } from 'next';
import { ReactNode } from 'react';
import { SourceCodeLink } from '@gitroom/frontend/components/layout/source.code.link';

export const metadata: Metadata = {
  title: 'Authorize Application',
};

export default async function OAuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="bg-[#0B0A0A] flex flex-1 min-h-screen w-screen">
      {children}
      <SourceCodeLink className="fixed bottom-[8px] start-0 end-0 text-[12px] text-textItemBlur" />
    </div>
  );
}
