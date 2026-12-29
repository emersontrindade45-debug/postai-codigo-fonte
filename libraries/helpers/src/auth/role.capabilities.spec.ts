import { describe, expect, it } from 'vitest';
import {
  getRoleLevel,
  isAdminRole,
  isAssignableRole,
  canWrite,
} from './role.capabilities';

describe('role capabilities', () => {
  it('keeps the current levels for the three existing roles', () => {
    expect(getRoleLevel('USER')).toBe(0);
    expect(getRoleLevel('ADMIN')).toBe(1);
    expect(getRoleLevel('SUPERADMIN')).toBe(2);
  });

  it('only ADMIN and SUPERADMIN are admins', () => {
    expect(isAdminRole('USER')).toBe(false);
    expect(isAdminRole('ADMIN')).toBe(true);
    expect(isAdminRole('SUPERADMIN')).toBe(true);
  });

  it('gives no capability to an unknown or missing role', () => {
    for (const role of ['', 'toString', 'OWNER', undefined, null]) {
      expect(getRoleLevel(role)).toBe(-1);
      expect(isAdminRole(role)).toBe(false);
    }
  });

  it('treats APPROVER and VIEWER as regular members, never admins', () => {
    for (const role of ['APPROVER', 'VIEWER']) {
      expect(getRoleLevel(role)).toBe(0);
      expect(isAdminRole(role)).toBe(false);
    }
  });

  it('lets invites and role changes use only the four assignable roles', () => {
    for (const role of ['USER', 'ADMIN', 'APPROVER', 'VIEWER']) {
      expect(isAssignableRole(role)).toBe(true);
    }
    for (const role of ['SUPERADMIN', 'OWNER', '', undefined, null]) {
      expect(isAssignableRole(role)).toBe(false);
    }
  });

  it('lets only USER, ADMIN and SUPERADMIN write', () => {
    for (const role of ['USER', 'ADMIN', 'SUPERADMIN']) {
      expect(canWrite(role)).toBe(true);
    }
    for (const role of ['APPROVER', 'VIEWER', 'OWNER', '', undefined, null]) {
      expect(canWrite(role)).toBe(false);
    }
  });
});
