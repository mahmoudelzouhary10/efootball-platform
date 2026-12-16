import { Body, Controller, HttpCode, Param, Post, Req } from '@nestjs/common';
import { PLATFORM_ROLES, RoleRevokeInput, roleRevokeSchema } from '@efp/contracts';
import type { Request } from 'express';
import { AppError } from '../../common/errors/app-error';
import { requestMeta } from '../../common/http/request-meta';
import { ZodPipe } from '../../common/validation/zod-body.pipe';
import type { PlatformRole } from '../../db/schema';
import { CurrentAuth } from '../identity/auth.decorators';
import type { AuthContext } from '../identity/session.service';
import { Permission } from './permissions';
import { RequirePermissions, RequireStepUp } from './permissions.guard';
import { RoleService } from './role.service';

/** Staff role management. Appointments (with their 24-hour delay) are in GovernanceController. */
@Controller('admin/staff')
export class StaffController {
  constructor(private readonly roles: RoleService) {}

  @Post(':username/roles/:role/revoke')
  @HttpCode(204)
  @RequirePermissions(Permission.ROLE_GRANT)
  @RequireStepUp()
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('username') username: string,
    @Param('role') role: string,
    @Body(new ZodPipe(roleRevokeSchema)) body: RoleRevokeInput,
    @Req() req: Request,
  ): Promise<void> {
    if (!(PLATFORM_ROLES as readonly string[]).includes(role))
      throw AppError.notFound('Unknown role');
    await this.roles.revoke(
      { userId: auth.userId, username: auth.username, roles: auth.roles, ip: requestMeta(req).ip },
      username,
      role as PlatformRole,
      body.reason,
    );
  }
}
