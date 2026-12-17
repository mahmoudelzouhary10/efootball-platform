import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import {
  MfaResetListResponse,
  MfaResetRequestInput,
  mfaResetDecisionSchema,
  mfaResetRequestSchema,
  mfaResetTokenSchema,
  MyMfaResetResponse,
} from '@efp/contracts';
import type { Request } from 'express';
import { requestMeta } from '../../common/http/request-meta';
import { ZodPipe } from '../../common/validation/zod-body.pipe';
import { Permission } from '../access/permissions';
import { RequirePermissions, RequireStepUp } from '../access/permissions.guard';
import { CurrentAuth, Public } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { MfaResetService } from './mfa-reset.service';

/** Two-step reset (P02-01, O-120). Account-holder routes under /auth, review under /admin. */
@Controller()
export class MfaResetController {
  constructor(private readonly resets: MfaResetService) {}

  /** Public because the caller has no session yet; the sign-in challenge proves the password. */
  @Public()
  @Post('auth/mfa/reset-request')
  @HttpCode(202)
  async request(
    @Body(new ZodPipe(mfaResetRequestSchema)) body: MfaResetRequestInput,
    @Req() req: Request,
  ): Promise<void> {
    await this.resets.request(body, requestMeta(req));
  }

  /** Public: the link from the confirmation email. The token is the proof. */
  @Public()
  @Post('auth/mfa/reset-request/confirm')
  @HttpCode(204)
  async confirm(@Body(new ZodPipe(mfaResetTokenSchema)) body: { token: string }): Promise<void> {
    await this.resets.confirmEmail(body.token);
  }

  /** Public: the cancel link from the approval email. The token is the proof. */
  @Public()
  @Post('auth/mfa/reset-request/cancel')
  @HttpCode(204)
  async cancelByToken(
    @Body(new ZodPipe(mfaResetTokenSchema)) body: { token: string },
  ): Promise<void> {
    await this.resets.cancelByToken(body.token);
  }

  @Get('me/mfa-reset')
  mine(@CurrentAuth() auth: AuthContext): Promise<MyMfaResetResponse> {
    return this.resets.mine(auth.userId);
  }

  @Post('me/mfa-reset/cancel')
  @HttpCode(204)
  async cancelBySession(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.resets.cancelBySession(auth);
  }

  @Get('admin/mfa-resets')
  @RequirePermissions(Permission.MFA_RESET_REVIEW)
  async list(): Promise<MfaResetListResponse> {
    return { items: await this.resets.list() };
  }

  @Post('admin/mfa-resets/:id/approve')
  @HttpCode(204)
  @RequirePermissions(Permission.MFA_RESET_REVIEW)
  @RequireStepUp()
  async approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(mfaResetDecisionSchema)) body: { reason: string },
    @Req() req: Request,
  ): Promise<void> {
    await this.resets.approve(auth, id, body.reason, requestMeta(req).ip);
  }

  @Post('admin/mfa-resets/:id/reject')
  @HttpCode(204)
  @RequirePermissions(Permission.MFA_RESET_REVIEW)
  @RequireStepUp()
  async reject(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(mfaResetDecisionSchema)) body: { reason: string },
    @Req() req: Request,
  ): Promise<void> {
    await this.resets.reject(auth, id, body.reason, requestMeta(req).ip);
  }
}
