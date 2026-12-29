import { SetMetadata } from '@nestjs/common';
import { AuthorizationActions, Sections } from './permission.exception.class';

export const CHECK_POLICIES_KEY = 'check_policy';
export type AbilityPolicy = [AuthorizationActions, Sections];
export const CheckPolicies = (...handlers: AbilityPolicy[]) =>
  SetMetadata(CHECK_POLICIES_KEY, handlers);

// PoliciesGuard lets only writer roles through POST, PUT, PATCH and DELETE.
// These override the HTTP method for a single route.
export const WRITE_ACCESS_KEY = 'write_access';
export const RequireWriteRole = () => SetMetadata(WRITE_ACCESS_KEY, true);
export const AllowReadOnlyRole = () => SetMetadata(WRITE_ACCESS_KEY, false);
