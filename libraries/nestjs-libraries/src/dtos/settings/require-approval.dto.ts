import { IsBoolean } from 'class-validator';

export class RequireApprovalDto {
  @IsBoolean()
  requireApproval: boolean;
}
