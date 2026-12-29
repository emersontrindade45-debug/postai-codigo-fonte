import { assignableRoles } from '@gitroom/helpers/auth/role.capabilities';
import { IsIn, IsString } from 'class-validator';

export class UpdateTeamMemberRoleDto {
  @IsString()
  @IsIn([...assignableRoles])
  role: string;
}
