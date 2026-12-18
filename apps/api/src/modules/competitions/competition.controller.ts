import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  AppointCompetitionStaffInput,
  appointCompetitionStaffSchema,
  cancelCompetitionSchema,
  capacityApprovalSchema,
  CompetitionListResponse,
  CompetitionManageResponse,
  competitionReasonSchema,
  CompetitionResponse,
  competitionTransitionSchema,
  CreateCompetitionInput,
  createCompetitionSchema,
  NewRuleVersionInput,
  RuleExceptionItem,
  RuleExceptionQueueResponse,
  RuleExceptionRequestInput,
  ruleExceptionRequestSchema,
  newRuleVersionSchema,
  UpdateCompetitionInput,
  updateCompetitionSchema,
} from '@efp/contracts';
import { ZodPipe } from '../../common/validation/zod-body.pipe';
import { Permission } from '../access/permissions';
import { RequirePermissions, RequireStepUp } from '../access/permissions.guard';
import { CurrentAuth, Public } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { CompetitionService } from './competition.service';
import { RuleExceptionService } from './rule-exception.service';

/**
 * Competitions (P03-02). Public pages under /competitions; organizer and staff tools under
 * /competitions/:slug/manage and the change routes (authorization in CompetitionService, checked in
 * the transaction); the owner's capacity review under /admin.
 */
@Controller()
export class CompetitionController {
  constructor(
    private readonly competitions: CompetitionService,
    private readonly exceptions: RuleExceptionService,
  ) {}

  /** Public listing: published, publicly listed competitions. */
  @Public()
  @Get('competitions')
  list(): Promise<CompetitionListResponse> {
    return this.competitions.list();
  }

  @Get('me/competitions')
  mine(@CurrentAuth() auth: AuthContext): Promise<CompetitionListResponse> {
    return this.competitions.mine(auth);
  }

  /** Public page of a published competition (unlisted ones too, by their address). */
  @Public()
  @Get('competitions/:slug')
  bySlug(@Param('slug') slug: string): Promise<CompetitionResponse> {
    return this.competitions.bySlug(slug);
  }

  @Get('competitions/:slug/manage')
  manage(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
  ): Promise<CompetitionManageResponse> {
    return this.competitions.manageView(auth, slug);
  }

  @Post('competitions')
  @HttpCode(201)
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createCompetitionSchema)) body: CreateCompetitionInput,
  ): Promise<CompetitionManageResponse> {
    return this.competitions.create(auth, body);
  }

  @Patch('competitions/:slug')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(updateCompetitionSchema)) body: UpdateCompetitionInput,
  ): Promise<CompetitionManageResponse> {
    return this.competitions.update(auth, slug, body);
  }

  @Post('competitions/:slug/rules')
  @HttpCode(201)
  newRules(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(newRuleVersionSchema)) body: NewRuleVersionInput,
  ): Promise<CompetitionManageResponse> {
    return this.competitions.newRuleVersion(auth, slug, body);
  }

  @Post('competitions/:slug/publish')
  @HttpCode(200)
  publish(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.competitions.publish(auth, slug, body.version);
  }

  @Post('competitions/:slug/cancel')
  @HttpCode(200)
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(cancelCompetitionSchema)) body: { version: number; reason: string },
  ): Promise<CompetitionManageResponse> {
    return this.competitions.cancel(auth, slug, body.version, body.reason);
  }

  @Post('competitions/:slug/staff')
  @HttpCode(201)
  appoint(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(appointCompetitionStaffSchema)) body: AppointCompetitionStaffInput,
  ): Promise<CompetitionManageResponse> {
    return this.competitions.appointStaff(auth, slug, body);
  }

  @Post('competitions/:slug/staff/:id/revoke')
  @HttpCode(200)
  revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<CompetitionManageResponse> {
    return this.competitions.revokeStaff(auth, slug, id, body.reason);
  }

  @Post('admin/competitions/:slug/capacity-review/approve')
  @HttpCode(200)
  @RequirePermissions(Permission.COMPETITION_CAPACITY_REVIEW)
  @RequireStepUp()
  approveCapacity(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(capacityApprovalSchema)) body: { ruleVersionNo: number; reason: string },
  ): Promise<CompetitionManageResponse> {
    return this.competitions.approveCapacity(auth, slug, body.ruleVersionNo, body.reason);
  }

  /** published → registration_open; freezes the critical rules. */
  @Post('competitions/:slug/open-registration')
  @HttpCode(200)
  openRegistration(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.competitions.openRegistration(auth, slug, body.version);
  }

  @Post('competitions/:slug/rule-exceptions')
  @HttpCode(201)
  requestException(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(ruleExceptionRequestSchema)) body: RuleExceptionRequestInput,
  ): Promise<CompetitionManageResponse> {
    return this.exceptions.request(auth, slug, body);
  }

  @Post('competitions/:slug/rule-exceptions/:id/withdraw')
  @HttpCode(200)
  withdrawException(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<CompetitionManageResponse> {
    return this.exceptions.withdraw(auth, slug, id, body.reason);
  }

  @Get('admin/rule-exceptions')
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  exceptionQueue(): Promise<RuleExceptionQueueResponse> {
    return this.exceptions.queue();
  }

  @Post('admin/rule-exceptions/:id/approve')
  @HttpCode(200)
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  approveException(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<RuleExceptionItem> {
    return this.exceptions.decide(auth, id, 'approve', body.reason);
  }

  @Post('admin/rule-exceptions/:id/reject')
  @HttpCode(200)
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  rejectException(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<RuleExceptionItem> {
    return this.exceptions.decide(auth, id, 'reject', body.reason);
  }

  /** Recovery: queue every failed rule-change notice again. */
  @Post('admin/rule-exceptions/:id/notices/resend')
  @HttpCode(200)
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  resendNotices(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<RuleExceptionItem> {
    return this.exceptions.resendFailedNotices(auth, id, body.reason);
  }

  /** Recovery: waive one failed notice with a reason (for example a disabled account). */
  @Post('admin/rule-exceptions/:id/notices/:noticeId/waive')
  @HttpCode(200)
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  waiveNotice(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('noticeId', ParseUUIDPipe) noticeId: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<RuleExceptionItem> {
    return this.exceptions.waiveNotice(auth, id, noticeId, body.reason);
  }
}
