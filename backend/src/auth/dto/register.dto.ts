import { IsByteLength, IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsString()
  @MinLength(12)
  @IsByteLength(12, 72)
  password!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsIn(['client', 'trainer', 'nutritionist'])
  role?: 'client' | 'trainer' | 'nutritionist';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  specialty?: string;
}
