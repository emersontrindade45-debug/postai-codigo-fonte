import { ReactNode } from 'react';
import { SourceCodeLink } from '@gitroom/frontend/components/layout/source.code.link';

export default async function AgenciesLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="bg-newBgColor min-h-screen text-newTextColor">
      <div className="w-full max-w-[960px] mx-auto px-[20px] py-[40px]">
        {children}
      </div>
      <SourceCodeLink className="block py-[16px] text-[12px] text-textItemBlur" />
    </div>
  );
}
