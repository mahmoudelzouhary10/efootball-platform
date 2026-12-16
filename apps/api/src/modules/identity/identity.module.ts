import { Module } from '@nestjs/common';
import { AuthTokenService } from './auth-token.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { EmailWorker } from './email.worker';
import { MfaController } from '../mfa/mfa.controller';
import { MfaService } from '../mfa/mfa.service';
import { SignInNotifier } from './sign-in-notifier';
import { PasswordService } from './password.service';
import { SessionCookie } from './session-cookie';
import { SessionService } from './session.service';

@Module({
  controllers: [AuthController, MfaController],
  providers: [
    AuthService,
    AuthTokenService,
    PasswordService,
    SessionService,
    SessionCookie,
    AuthGuard,
    EmailWorker,
    MfaService,
    SignInNotifier,
  ],
  exports: [
    SessionService,
    SessionCookie,
    AuthGuard,
    PasswordService,
    MfaService,
    AuthTokenService,
  ],
})
export class IdentityModule {}
