import { describe, expect, it } from 'vitest';
import { canApprove } from '@gitroom/helpers/auth/role.capabilities';

describe('canApprove', () => {
  it.each(['APPROVER', 'ADMIN', 'SUPERADMIN'])('allows %s', (role) => {
    expect(canApprove(role)).toBe(true);
  });

  it.each(['USER', 'VIEWER', 'OWNER', '', undefined, null])(
    'denies %s',
    (role) => {
      expect(canApprove(role as string | null | undefined)).toBe(false);
    }
  );
});
