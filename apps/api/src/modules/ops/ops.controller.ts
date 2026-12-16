import { Controller, Get } from '@nestjs/common';
import type { SystemHealthResponse } from '@efp/contracts';
import { Permission } from '../access/permissions';
import { RequirePermissions } from '../access/permissions.guard';
import { AuditChainService } from '../audit/audit-chain.service';
import { JobsService } from '../jobs/jobs.service';

/**
 * Operational health for the owner and admins: is the daily audit anchor being made and
 * delivered, and are any background jobs failing. Nothing here is secret.
 */
@Controller('admin/system-health')
export class OpsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly chain: AuditChainService,
  ) {}

  @Get()
  @RequirePermissions(Permission.STAFF_READ)
  async health(): Promise<SystemHealthResponse> {
    const [queues, anchor] = await Promise.all([this.jobs.health(), this.chain.latestAnchor()]);
    const problems: string[] = [];
    if (!anchor) problems.push('no_audit_anchor');
    else {
      if (anchor.ageHours > 26) problems.push('audit_anchor_stale');
      if (anchor.emailState === 'failed') problems.push('audit_anchor_email_failed');
    }
    if (queues.some((q) => q.failed > 0 || q.deadLetter > 0)) problems.push('failed_jobs');
    return { ok: problems.length === 0, problems, auditAnchor: anchor, queues };
  }
}
