import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import { Clock } from '../../common/clock';
import type { RequestMeta } from '../../common/http/request-meta';
import { DB, Database } from '../../db/db.module';
import { sessions, userRoles, users } from '../../db/schema';
import { Jobs } from '../jobs/job-definitions';
import { JobsService } from '../jobs/jobs.service';
import { describeDevice, networkHint } from './device';

/**
 * Owner security notifications for staff sign-ins (O-107): a staff account signing in from a
 * browser and system it has not used before. Players are not tracked this way.
 */
@Injectable()
export class SignInNotifier {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly clock: Clock,
    private readonly jobs: JobsService,
  ) {}

  async afterSignIn(userId: string, sessionId: string, meta: RequestMeta): Promise<void> {
    const [role] = await this.db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, userId))
      .limit(1);
    if (!role) return;

    const device = describeDevice(meta.userAgent);
    const previous = await this.db
      .select({ userAgent: sessions.userAgent })
      .from(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.id, sessionId)));
    if (previous.some((p) => describeDevice(p.userAgent) === device)) return;

    const [owner] = await this.db
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .where(eq(userRoles.role, 'owner'));
    const [user] = await this.db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, userId));
    if (!owner || !user) return;
    await this.jobs.enqueue(Jobs.email, {
      kind: 'security_notice',
      userId: owner.userId,
      notice: {
        type: 'staff_sign_in_new_device',
        username: user.username,
        userAgent: device,
        ipHint: networkHint(meta.ip),
        at: this.clock.now().toISOString(),
      },
    });
  }
}
