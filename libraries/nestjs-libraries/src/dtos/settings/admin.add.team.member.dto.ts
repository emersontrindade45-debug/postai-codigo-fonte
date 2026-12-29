import { assignableRoles } from '@gitroom/helpers/auth/role.capabilities';
import { IsDefined, IsEmail, IsIn, IsString } from 'class-validator';

export class AdminAddTeamMemberDto {
  @IsDefined()
  @IsEmail()
  email: string;

  @IsString()
  @IsIn([...assignableRoles])
  role: string;
}
