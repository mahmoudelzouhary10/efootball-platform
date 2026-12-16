import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  acceptPolicySchema,
  MyOrganizerResponse,
  OrganizerAdminResponse,
  organizerAppealDecisionSchema,
  organizerAppealSchema,
  OrganizerApplicationInput,
  organizerApplicationSchema,
  OrganizerApproveInput,
  organizerApproveSchema,
  organizerDecisionSchema,
} from '@efp/contracts';
import { ZodPipe } from '../../common/validation/zod-body.pipe';
import { Permission } from '../access/permissions';
import { RequirePermissions, RequireStepUp } from '../access/permissions.guard';
import { CurrentAuth } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { OrganizerService } from './organizer.service';

type Reason = { reason: string };

/** Organizer tiers (P02-05). Applicant routes under /me, decisions under /admin. */
@Controller()
export class OrganizerController {
  constructor(private readonly organizers: OrganizerService) {}

  @Get('me/organizer')
  mine(@CurrentAuth() auth: AuthContext): Promise<MyOrganizerResponse> {
    return this.organizers.mine(auth.userId);
  }

  @Post('me/organizer/policy')
  @HttpCode(204)
  async accept(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(acceptPolicySchema)) _body: { version: string },
  ): Promise<void> {
    await this.organizers.acceptPolicy(auth);
  }

  @Post('me/organizer/applications')
  @HttpCode(201)
  async apply(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(organizerApplicationSchema)) body: OrganizerApplicationInput,
  ): Promise<{ id: string }> {
    return { id: await this.organizers.apply(auth, body) };
  }

  @Post('me/organizer/applications/withdraw')
  @HttpCode(204)
  async withdraw(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.organizers.withdraw(auth);
  }

  @Post('me/organizer/appeal')
  @HttpCode(204)
  async appeal(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(organizerAppealSchema)) body: { statement: string },
  ): Promise<void> {
    await this.organizers.appeal(auth, body.statement);
  }

  @Get('admin/organizers')
  @RequirePermissions(Permission.ORGANIZER_APPLICATION_REVIEW)
  admin(@CurrentAuth() auth: AuthContext): Promise<OrganizerAdminResponse> {
    return this.organizers.admin(auth);
  }

  @Post('admin/organizers/applications/:id/approve')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_MANAGE)
  @RequireStepUp()
  async approve(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(organizerApproveSchema)) body: OrganizerApproveInput,
  ): Promise<void> {
    await this.organizers.approve(auth, id, body);
  }

  @Post('admin/organizers/applications/:id/reject')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_MANAGE)
  @RequireStepUp()
  async reject(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(organizerDecisionSchema)) body: Reason,
  ): Promise<void> {
    await this.organizers.reject(auth, id, body.reason);
  }

  @Post('admin/organizers/:username/suspend')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_MANAGE)
  @RequireStepUp()
  async suspend(
    @CurrentAuth() auth: AuthContext,
    @Param('username') username: string,
    @Body(new ZodPipe(organizerDecisionSchema)) body: Reason,
  ): Promise<void> {
    await this.organizers.suspend(auth, username, body.reason);
  }

  @Post('admin/organizers/:username/reinstate')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_MANAGE)
  @RequireStepUp()
  async reinstate(
    @CurrentAuth() auth: AuthContext,
    @Param('username') username: string,
    @Body(new ZodPipe(organizerDecisionSchema)) body: Reason,
  ): Promise<void> {
    await this.organizers.reinstate(auth, username, body.reason);
  }

  @Post('admin/organizers/:username/revoke')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_MANAGE)
  @RequireStepUp()
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('username') username: string,
    @Body(new ZodPipe(organizerDecisionSchema)) body: Reason,
  ): Promise<void> {
    await this.organizers.revokeVerified(auth, username, body.reason);
  }

  @Post('admin/organizers/:username/official')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_OFFICIAL_APPOINT)
  @RequireStepUp()
  async appoint(
    @CurrentAuth() auth: AuthContext,
    @Param('username') username: string,
    @Body(new ZodPipe(organizerDecisionSchema)) body: Reason,
  ): Promise<void> {
    await this.organizers.appointOfficial(auth, username, body.reason);
  }

  @Post('admin/organizers/:username/official/remove')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_OFFICIAL_APPOINT)
  @RequireStepUp()
  async removeOfficial(
    @CurrentAuth() auth: AuthContext,
    @Param('username') username: string,
    @Body(new ZodPipe(organizerDecisionSchema)) body: Reason,
  ): Promise<void> {
    await this.organizers.removeOfficial(auth, username, body.reason);
  }

  @Post('admin/organizers/appeals/:id/decide')
  @HttpCode(204)
  @RequirePermissions(Permission.ORGANIZER_MANAGE)
  @RequireStepUp()
  async decideAppeal(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(organizerAppealDecisionSchema))
    body: { outcome: 'upheld' | 'overturned'; reason: string },
  ): Promise<void> {
    await this.organizers.decideAppeal(auth, id, body.outcome, body.reason);
  }
}
