'use client';

import SafeImage from '@gitroom/react/helpers/safe.image';

export const Logo = () => {
  return (
    <SafeImage
      src="/postiz.svg"
      width={60}
      height={60}
      alt="Post.aí"
      className="mt-[8px] min-w-[60px] min-h-[60px] p-[6px] object-contain"
    />
  );
};
