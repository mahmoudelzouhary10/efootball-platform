import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { PermissionsGuard } from './permissions.guard';
import { RoleService } from './role.service';
import { StaffController } from './staff.controller';

@Module({
  controllers: [AdminController, StaffController],
  providers: [PermissionsGuard, RoleService],
  exports: [PermissionsGuard, RoleService],
})
export class AccessModule {}
