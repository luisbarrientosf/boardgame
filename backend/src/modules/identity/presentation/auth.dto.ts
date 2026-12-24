import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
const PASSWORD_MESSAGE = 'Password must be 8-72 characters and include a letter and a number';

export class RegisterDto {
  @IsEmail() @MaxLength(254) email: string;
  /** 3-24 characters: letters, numbers, underscore */
  @Matches(/^[A-Za-z0-9_]{3,24}$/, { message: 'Username must be 3-24 letters, numbers or underscores' })
  username: string;
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE }) password: string;
}

export class LoginDto {
  @IsEmail() email: string;
  @IsString() @MinLength(1) @MaxLength(72) password: string;
}

export class ForgotPasswordDto {
  @IsEmail() email: string;
}

export class ResetPasswordDto {
  @IsString() @MinLength(20) @MaxLength(200) token: string;
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE }) password: string;
}

export class PublicUserDto {
  id: string;
  email: string;
  username: string;
  /** The account may use the admin panel */
  isAdmin: boolean;
}

export class AuthResponseDto {
  accessToken: string;
  user: PublicUserDto;
}

export class MessageResponseDto {
  message: string;
}
