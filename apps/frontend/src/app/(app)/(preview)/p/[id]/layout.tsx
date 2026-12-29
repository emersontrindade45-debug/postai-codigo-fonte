import { ReactNode } from 'react';
import { PreviewWrapper } from '@gitroom/frontend/components/preview/preview.wrapper';
import { SourceCodeLink } from '@gitroom/frontend/components/layout/source.code.link';

export default async function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-newBgColor min-h-screen text-newTextColor">
      <PreviewWrapper>{children}</PreviewWrapper>
      <SourceCodeLink className="block py-[16px] text-[12px] text-textItemBlur" />
    </div>
  );
}
