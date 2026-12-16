import { Controller, HttpCode, Post } from '@nestjs/common';
import { Permission } from '../access/permissions';
import { RequirePermissions, RequireStepUp } from '../access/permissions.guard';
import { CurrentAuth } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { OwnerRecoveryService } from './owner-recovery.service';

@Controller('admin/owner')
export class GovernanceController {
  constructor(private readonly recovery: OwnerRecoveryService) {}

  /**
   * Issues a new emergency recovery token (shown once) and revokes the previous one. Owner only,
   * with a fresh code. Using a token is never possible over HTTP: only the server CLI can.
   */
  @Post('emergency-token')
  @HttpCode(200)
  @RequirePermissions(Permission.ADMIN_ROLE_MANAGE)
  @RequireStepUp()
  async rotate(@CurrentAuth() auth: AuthContext): Promise<{ token: string }> {
    return { token: await this.recovery.issue(auth.userId, auth.userId) };
  }
}
