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
  entryDecisionSchema,
  EntryListResponse,
  ManageEntryItem,
  ManageEntryListResponse,
  NewRuleVersionInput,
  withdrawEntrySchema,
  setSeedsSchema,
  SetSeedsInput,
  runDrawSchema,
  RunDrawInput,
  CompetitionDrawResponse,
  CompetitionPreviewResponse,
  ParticipationResponse,
  CompetitionStandingsResponse,
  RedrawRequestItem,
  registerClanSchema,
  RegisterClanInput,
  rosterPlayerSchema,
  lateAdditionSchema,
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
import { EntryService } from './entry.service';
import { ClanEntryService } from './clan-entry.service';
import { DrawService } from './draw.service';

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
    private readonly entries: EntryService,
    private readonly clanEntries: ClanEntryService,
    private readonly draws: DrawService,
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

  /** The signed-in viewer's entry, clan and every reason they cannot register now. */
  @Get('competitions/:slug/participation')
  participation(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
  ): Promise<ParticipationResponse> {
    return this.entries.participation(auth, slug);
  }

  @Get('competitions/:slug/manage')
  manage(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
  ): Promise<CompetitionManageResponse> {
    return this.competitions.manageView(auth, slug);
  }

  /** The creation wizard's live check: projection and capacity review, nothing written. */
  @Post('competitions/preview')
  @HttpCode(200)
  preview(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createCompetitionSchema)) body: CreateCompetitionInput,
  ): Promise<CompetitionPreviewResponse> {
    return this.competitions.preview(auth, body);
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

  // ── entries (P03-04) ───────────────────────────────────────────────────────

  /** Public: confirmed entries and the waiting list. Verification status only, never a Game ID. */
  @Public()
  @Get('competitions/:slug/entries')
  entryList(@Param('slug') slug: string): Promise<EntryListResponse> {
    return this.entries.publicList(slug);
  }

  @Get('competitions/:slug/entries/me')
  myEntry(@CurrentAuth() auth: AuthContext, @Param('slug') slug: string): Promise<ManageEntryItem> {
    return this.entries.mine(auth, slug);
  }

  @Post('competitions/:slug/entries')
  @HttpCode(201)
  register(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
  ): Promise<ManageEntryItem> {
    return this.entries.register(auth, slug);
  }

  @Post('competitions/:slug/entries/me/withdraw')
  @HttpCode(200)
  withdrawEntry(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(withdrawEntrySchema)) body: { reason?: string },
  ): Promise<ManageEntryItem> {
    return this.entries.withdraw(auth, slug, body.reason);
  }

  @Post('competitions/:slug/entries/me/check-in')
  @HttpCode(200)
  checkIn(@CurrentAuth() auth: AuthContext, @Param('slug') slug: string): Promise<ManageEntryItem> {
    return this.entries.checkIn(auth, slug);
  }

  @Get('competitions/:slug/manage/entries')
  manageEntries(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
  ): Promise<ManageEntryListResponse> {
    return this.entries.manageList(auth, slug);
  }

  @Post('competitions/:slug/entries/:id/approve')
  @HttpCode(200)
  approveEntry(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ManageEntryItem> {
    return this.entries.approve(auth, slug, id);
  }

  @Post('competitions/:slug/entries/:id/reject')
  @HttpCode(200)
  rejectEntry(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(entryDecisionSchema)) body: { reason: string },
  ): Promise<ManageEntryItem> {
    return this.entries.reject(auth, slug, id, body.reason);
  }

  @Post('competitions/:slug/close-registration')
  @HttpCode(200)
  closeRegistration(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.entries.closeRegistration(auth, slug, body.version);
  }

  @Post('competitions/:slug/check-in/open')
  @HttpCode(200)
  openCheckIn(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.entries.openCheckIn(auth, slug, body.version);
  }

  @Post('competitions/:slug/check-in/close')
  @HttpCode(200)
  closeCheckIn(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.entries.closeCheckIn(auth, slug, body.version);
  }

  /** Recovery: attendance for an entry that never had a check-in opportunity (with a reason). */
  @Post('competitions/:slug/entries/:id/confirm-attendance')
  @HttpCode(200)
  confirmAttendance(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(entryDecisionSchema)) body: { reason: string },
  ): Promise<ManageEntryItem> {
    return this.entries.confirmAttendance(auth, slug, id, body.reason);
  }

  // ── clan entries and rosters (P03-05) ──────────────────────────────────────

  @Post('competitions/:slug/clan-entries')
  @HttpCode(201)
  registerClan(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(registerClanSchema)) body: RegisterClanInput,
  ): Promise<ManageEntryItem> {
    return this.clanEntries.register(auth, slug, body);
  }

  @Post('competitions/:slug/clan-entries/:id/roster')
  @HttpCode(200)
  addRosterMember(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(rosterPlayerSchema)) body: { username: string },
  ): Promise<ManageEntryItem> {
    return this.clanEntries.addMember(auth, slug, id, body.username);
  }

  @Post('competitions/:slug/clan-entries/:id/roster/remove')
  @HttpCode(200)
  removeRosterMember(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(rosterPlayerSchema)) body: { username: string },
  ): Promise<ManageEntryItem> {
    return this.clanEntries.removeMember(auth, slug, id, body.username);
  }

  @Post('competitions/:slug/clan-entries/:id/withdraw')
  @HttpCode(200)
  withdrawClan(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(withdrawEntrySchema)) body: { reason?: string },
  ): Promise<ManageEntryItem> {
    return this.clanEntries.withdraw(auth, slug, id, body.reason);
  }

  @Post('competitions/:slug/clan-entries/:id/captain')
  @HttpCode(200)
  appointCaptain(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(rosterPlayerSchema)) body: { username: string },
  ): Promise<ManageEntryItem> {
    return this.clanEntries.appointCaptain(auth, slug, id, body.username);
  }

  @Post('competitions/:slug/clan-entries/:id/captain/revoke')
  @HttpCode(200)
  revokeCaptain(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ManageEntryItem> {
    return this.clanEntries.removeCaptain(auth, slug, id);
  }

  @Post('competitions/:slug/clan-entries/:id/check-in')
  @HttpCode(200)
  clanCheckIn(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ManageEntryItem> {
    return this.clanEntries.checkIn(auth, slug, id);
  }

  @Post('competitions/:slug/lock-rosters')
  @HttpCode(200)
  lockRosters(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.clanEntries.lockRostersAction(auth, slug, body.version);
  }

  /** Visible, audited late addition after the lock, within the published limit. */
  @Post('competitions/:slug/clan-entries/:id/late-addition')
  @HttpCode(200)
  lateAddition(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(lateAdditionSchema)) body: { username: string; reason: string },
  ): Promise<ManageEntryItem> {
    return this.clanEntries.lateAddition(auth, slug, id, body.username, body.reason);
  }

  /** Staff withdraw an entry whose roster stayed below the minimum, before the draw. */
  @Post('competitions/:slug/clan-entries/:id/staff-withdraw')
  @HttpCode(200)
  staffWithdrawClan(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(entryDecisionSchema)) body: { reason: string },
  ): Promise<ManageEntryItem> {
    return this.clanEntries.staffWithdraw(auth, slug, id, body.reason);
  }

  // ── seeding, draws and redraws (P03-06) ────────────────────────────────────

  @Post('competitions/:slug/start-seeding')
  @HttpCode(200)
  startSeeding(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.draws.startSeeding(auth, slug, body.version);
  }

  @Post('competitions/:slug/seeds')
  @HttpCode(200)
  setSeeds(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(setSeedsSchema)) body: SetSeedsInput,
  ): Promise<CompetitionManageResponse> {
    return this.draws.setSeeds(auth, slug, body);
  }

  @Post('competitions/:slug/seeds/publish')
  @HttpCode(200)
  publishSeeds(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionTransitionSchema)) body: { version: number },
  ): Promise<CompetitionManageResponse> {
    return this.draws.publishSeeds(auth, slug, body.version);
  }

  @Post('competitions/:slug/draw')
  @HttpCode(200)
  runDraw(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(runDrawSchema)) body: RunDrawInput,
  ): Promise<CompetitionDrawResponse> {
    return this.draws.draw(auth, slug, body);
  }

  /** Public: seeds, every draw revision with inputs and randomness, and the current fixtures. */
  @Public()
  @Get('competitions/:slug/draw')
  drawView(@Param('slug') slug: string): Promise<CompetitionDrawResponse> {
    return this.draws.publicDraw(slug);
  }

  /** Public: standings from finalized results only, playoffs and current results. */
  @Public()
  @Get('competitions/:slug/standings')
  standingsView(@Param('slug') slug: string): Promise<CompetitionStandingsResponse> {
    return this.draws.publicStandings(slug);
  }

  @Post('competitions/:slug/redraw-requests')
  @HttpCode(201)
  requestRedraw(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<RedrawRequestItem> {
    return this.draws.requestRedraw(auth, slug, body.reason);
  }

  @Get('admin/redraw-requests')
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  redrawQueue(): Promise<RedrawRequestItem[]> {
    return this.draws.redrawQueue();
  }

  @Post('admin/redraw-requests/:id/approve')
  @HttpCode(200)
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  @RequireStepUp()
  approveRedraw(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<RedrawRequestItem> {
    return this.draws.decideRedraw(auth, id, 'approve', body.reason);
  }

  @Post('admin/redraw-requests/:id/reject')
  @HttpCode(200)
  @RequirePermissions(Permission.RULE_EXCEPTION_DECIDE)
  rejectRedraw(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(competitionReasonSchema)) body: { reason: string },
  ): Promise<RedrawRequestItem> {
    return this.draws.decideRedraw(auth, id, 'reject', body.reason);
  }
}
