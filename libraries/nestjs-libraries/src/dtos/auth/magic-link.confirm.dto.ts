import {
  IsBoolean,
  IsDefined,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class MagicLinkConfirmDto {
  @IsString()
  @IsDefined()
  token: string;

  // only for a new account
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(128)
  company?: string;

  datafast_visitor_id?: string;

  attribution?: Record<string, string>;

  @IsOptional()
  @IsBoolean()
  trackSignup?: boolean;
}
