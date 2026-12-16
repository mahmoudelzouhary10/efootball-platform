import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import {
  appealDecisionSchema,
  appealSchema,
  conflictClaimSchema,
  ConflictClaimInput,
  conflictDecisionSchema,
  ConflictListResponse,
  MyVerificationResponse,
  startVerificationSchema,
  submitVerificationSchema,
  SubmitVerificationInput,
  verificationDecisionSchema,
  VerificationMethodName,
  VerificationQueueResponse,
} from '@efp/contracts';
import type { Response } from 'express';
import { ZodPipe } from '../../common/validation/zod-body.pipe';
import { Permission } from '../access/permissions';
import { RequirePermissions, RequireStepUp } from '../access/permissions.guard';
import { CurrentAuth } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { GameIdentityService } from './game-identity.service';

/** Game ID verification (P02-04). Player routes under /me, reviewer routes under /admin. */
@Controller()
export class VerificationController {
  constructor(private readonly identities: GameIdentityService) {}

  @Get('me/game-id')
  mine(@CurrentAuth() auth: AuthContext): Promise<MyVerificationResponse> {
    return this.identities.mine(auth.userId);
  }

  @Post('me/game-id/verification')
  @HttpCode(204)
  async start(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(startVerificationSchema)) body: { method: VerificationMethodName },
  ): Promise<void> {
    await this.identities.start(auth, body.method);
  }

  @Post('me/game-id/verification/submit')
  @HttpCode(204)
  async submit(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(submitVerificationSchema)) body: SubmitVerificationInput,
  ): Promise<void> {
    await this.identities.submit(auth, body);
  }

  @Post('me/game-id/verification/cancel')
  @HttpCode(204)
  async cancel(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.identities.cancel(auth);
  }

  @Post('me/game-id/appeal')
  @HttpCode(204)
  async appeal(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(appealSchema)) body: { statement: string },
  ): Promise<void> {
    await this.identities.appeal(auth, body.statement);
  }

  @Post('game-id/conflicts')
  @HttpCode(202)
  async claim(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(conflictClaimSchema)) body: ConflictClaimInput,
  ): Promise<void> {
    await this.identities.claimConflict(auth, body);
  }

  /** Private evidence. Never cached; only the uploader and reviewers without a conflict. */
  @Get('verification/evidence/:id')
  async evidence(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.identities.evidence(auth, id);
    res
      .status(200)
      .type(file.contentType)
      .setHeader('Cache-Control', 'private, no-store')
      .setHeader('Content-Disposition', 'inline')
      .setHeader('X-Robots-Tag', 'noindex')
      .send(file.body);
  }

  @Get('admin/game-id/queue')
  @RequirePermissions(Permission.GAME_ID_REVIEW)
  queue(@CurrentAuth() auth: AuthContext): Promise<VerificationQueueResponse> {
    return this.identities.queue(auth);
  }

  @Post('admin/game-id/verifications/:id/approve')
  @HttpCode(204)
  @RequirePermissions(Permission.GAME_ID_REVIEW)
  @RequireStepUp()
  async approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(verificationDecisionSchema)) body: { reason: string },
  ): Promise<void> {
    await this.identities.approve(auth, id, body.reason);
  }

  @Post('admin/game-id/verifications/:id/reject')
  @HttpCode(204)
  @RequirePermissions(Permission.GAME_ID_REVIEW)
  @RequireStepUp()
  async reject(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(verificationDecisionSchema)) body: { reason: string },
  ): Promise<void> {
    await this.identities.reject(auth, id, body.reason);
  }

  @Post('admin/game-id/appeals/:id/decide')
  @HttpCode(204)
  @RequirePermissions(Permission.GAME_ID_REVIEW)
  @RequireStepUp()
  async decideAppeal(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(appealDecisionSchema))
    body: { outcome: 'upheld' | 'overturned'; reason: string },
  ): Promise<void> {
    await this.identities.decideAppeal(auth, id, body.outcome, body.reason);
  }

  @Post('admin/game-id/identities/:id/revoke')
  @HttpCode(204)
  @RequirePermissions(Permission.GAME_ID_REVOKE)
  @RequireStepUp()
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(verificationDecisionSchema)) body: { reason: string },
  ): Promise<void> {
    await this.identities.revoke(auth, id, body.reason);
  }

  @Post('admin/game-id/identities/:id/require-reverification')
  @HttpCode(204)
  @RequirePermissions(Permission.GAME_ID_REVOKE)
  @RequireStepUp()
  async requireReverification(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(verificationDecisionSchema)) body: { reason: string },
  ): Promise<void> {
    await this.identities.requireReverification(auth, id, body.reason);
  }

  @Get('admin/game-id/conflicts')
  @RequirePermissions(Permission.GAME_ID_REVIEW)
  async conflicts(@CurrentAuth() auth: AuthContext): Promise<ConflictListResponse> {
    return { items: await this.identities.conflicts(auth) };
  }

  @Post('admin/game-id/conflicts/:id/decide')
  @HttpCode(204)
  @RequirePermissions(Permission.GAME_ID_REVIEW)
  @RequireStepUp()
  async decideConflict(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(conflictDecisionSchema))
    body: { outcome: 'dismissed' | 'reverification_required' | 'revoked'; reason: string },
  ): Promise<void> {
    await this.identities.decideConflict(auth, id, body.outcome, body.reason);
  }
}
