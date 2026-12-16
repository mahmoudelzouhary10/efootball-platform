import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import {
  mfaConfirmSchema,
  mfaDisableSchema,
  MfaEnrollmentResponse,
  MfaStatusResponse,
  RecoveryCodesResponse,
  stepUpSchema,
} from '@efp/contracts';
import type { Request } from 'express';
import { requestMeta } from '../../common/http/request-meta';
import { ZodPipe } from '../../common/validation/zod-body.pipe';
import { RequireStepUp } from '../access/permissions.guard';
import { CurrentAuth } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { MfaService } from './mfa.service';

@Controller('auth')
export class MfaController {
  constructor(private readonly mfa: MfaService) {}

  @Get('mfa')
  status(@CurrentAuth() auth: AuthContext): Promise<MfaStatusResponse> {
    return this.mfa.status(auth);
  }

  @Post('mfa/enroll')
  @HttpCode(200)
  enroll(@CurrentAuth() auth: AuthContext): Promise<MfaEnrollmentResponse> {
    return this.mfa.startEnrollment(auth);
  }

  @Post('mfa/enroll/confirm')
  @HttpCode(200)
  confirm(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(mfaConfirmSchema)) body: { code: string },
    @Req() req: Request,
  ): Promise<RecoveryCodesResponse> {
    return this.mfa.confirmEnrollment(auth, body.code, requestMeta(req));
  }

  @Post('mfa/recovery-codes')
  @HttpCode(200)
  @RequireStepUp()
  regenerate(
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
  ): Promise<RecoveryCodesResponse> {
    return this.mfa.regenerateRecoveryCodes(auth, requestMeta(req));
  }

  @Post('mfa/disable')
  @HttpCode(204)
  async disable(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(mfaDisableSchema)) body: { code: string },
    @Req() req: Request,
  ): Promise<void> {
    await this.mfa.disable(auth, body.code, requestMeta(req));
  }

  /** Re-enter a code to authorize sensitive actions for the next few minutes. */
  @Post('step-up')
  @HttpCode(204)
  async stepUp(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(stepUpSchema)) body: { code: string },
    @Req() req: Request,
  ): Promise<void> {
    await this.mfa.stepUp(auth, body.code, requestMeta(req));
  }
}
