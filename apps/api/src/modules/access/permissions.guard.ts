import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '@efp/contracts';
import { Clock } from '../../common/clock';
import { AppError } from '../../common/errors/app-error';
import type { AuthedRequest } from '../identity/auth.decorators';
import { STEP_UP_TTL_MS } from '../identity/identity.constants';
import { Permission, permissionsFor } from './permissions';

const REQUIRED_PERMISSIONS = 'requiredPermissions';
const REQUIRES_STEP_UP = 'requiresStepUp';

/** Requires every listed platform permission. Runs after AuthGuard. */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/**
 * Requires a fresh code in this session (step-up, within STEP_UP_TTL_MS). For sensitive staff
 * actions: role changes, security settings. The client gets STEP_UP_REQUIRED, asks for a code,
 * calls POST /auth/step-up, and retries.
 */
export const RequireStepUp = () => SetMetadata(REQUIRES_STEP_UP, true);

/**
 * Platform authorization, in this order:
 *  1. the user holds every required permission (otherwise 403 FORBIDDEN, revealing nothing);
 *  2. privileged routes need two-step verification on the account (MFA_ENROLLMENT_REQUIRED)
 *     and a session opened with it (MFA_SESSION_REQUIRED);
 *  3. routes marked @RequireStepUp() need a code entered in the last few minutes.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly clock: Clock,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(
      REQUIRED_PERMISSIONS,
      targets,
    );
    const stepUp = this.reflector.getAllAndOverride<boolean | undefined>(REQUIRES_STEP_UP, targets);
    if (!required?.length && !stepUp) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const auth = req.auth;
    if (!auth) throw AppError.unauthenticated();

    if (required?.length) {
      const granted = permissionsFor(auth.roles);
      if (!required.every((p) => granted.has(p))) throw AppError.forbidden();
      if (!auth.mfaEnabled) {
        throw new AppError(
          403,
          ErrorCode.MFA_ENROLLMENT_REQUIRED,
          'Turn on two-step verification to use staff tools',
        );
      }
      if (!auth.sessionMfaVerified) {
        throw new AppError(
          403,
          ErrorCode.MFA_SESSION_REQUIRED,
          'Sign in again with your two-step verification code',
        );
      }
    }

    if (stepUp) {
      const fresh =
        auth.stepUpAt !== null &&
        this.clock.now().getTime() - auth.stepUpAt.getTime() <= STEP_UP_TTL_MS;
      if (!fresh) {
        throw new AppError(403, ErrorCode.STEP_UP_REQUIRED, 'Enter a code to confirm this action');
      }
    }
    return true;
  }
}
