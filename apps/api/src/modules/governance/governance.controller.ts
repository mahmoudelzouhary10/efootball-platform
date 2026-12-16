import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import {
  cancelRoleChangeSchema,
  RoleGrantInput,
  RoleGrantResponse,
  roleGrantSchema,
  StaffResponse,
} from '@efp/contracts';
import type { Request } from 'express';
import { requestMeta } from '../../common/http/request-meta';
import { ZodPipe } from '../../common/validation/zod-body.pipe';
import { Permission } from '../access/permissions';
import { RequirePermissions, RequireStepUp } from '../access/permissions.guard';
import type { RoleActor } from '../access/role.service';
import { CurrentAuth } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { GovernanceService } from './governance.service';
import { OwnerRecoveryService } from './owner-recovery.service';

const actorOf = (auth: AuthContext): RoleActor => ({
  userId: auth.userId,
  username: auth.username,
  roles: auth.roles,
});

@Controller('admin')
export class GovernanceController {
  constructor(
    private readonly governance: GovernanceService,
    private readonly recovery: OwnerRecoveryService,
  ) {}

  @Get('staff')
  @RequirePermissions(Permission.STAFF_READ)
  staff(): Promise<StaffResponse> {
    return this.governance.staff();
  }

  /** Reviewer: granted now. Admin: owner only, pending for 24 hours. */
  @Post('staff/roles')
  @HttpCode(200)
  @RequirePermissions(Permission.ROLE_GRANT)
  @RequireStepUp()
  grant(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(roleGrantSchema)) body: RoleGrantInput,
    @Req() req: Request,
  ): Promise<RoleGrantResponse> {
    return this.governance.requestGrant(actorOf(auth), body, requestMeta(req).ip);
  }

  @Post('staff/pending/:id/cancel')
  @HttpCode(204)
  @RequirePermissions(Permission.ADMIN_ROLE_MANAGE)
  @RequireStepUp()
  async cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(cancelRoleChangeSchema)) body: { reason: string },
    @Req() req: Request,
  ): Promise<void> {
    await this.governance.cancel(actorOf(auth), id, body.reason, requestMeta(req).ip);
  }

  /**
   * Issues a new emergency recovery token (shown once) and revokes the previous one. Owner only,
   * with a fresh code. Using a token is never possible over HTTP: only the server CLI can.
   */
  @Post('owner/emergency-token')
  @HttpCode(200)
  @RequirePermissions(Permission.ADMIN_ROLE_MANAGE)
  @RequireStepUp()
  async rotate(@CurrentAuth() auth: AuthContext): Promise<{ token: string }> {
    return { token: await this.recovery.issue(auth.userId, auth.userId) };
  }
}
