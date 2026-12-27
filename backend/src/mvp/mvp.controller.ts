import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthUser } from '../auth/interfaces/auth-user.interface';
import { MvpService } from './mvp.service';

@UseGuards(JwtAuthGuard)
@Controller('mvp')
export class MvpController {
  constructor(private readonly mvpService: MvpService) {}

  @Get('state')
  getState(@CurrentUser() user: AuthUser, @Query('clientId') clientId?: string) {
    return this.mvpService.getState(user, clientId);
  }

  @Post('team/accept')
  acceptTeam(@CurrentUser() user: AuthUser) {
    return this.mvpService.acceptTeam(user);
  }

  @Post('sessions/:id/toggle')
  toggleSession(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('clientId') clientId?: string,
  ) {
    return this.mvpService.toggleSession(user, id, clientId);
  }

  @Post('checkins')
  createCheckIn(
    @CurrentUser() user: AuthUser,
    @Body() body: { energy: number; sleep: number; stress: string; barriers?: string },
  ) {
    return this.mvpService.createCheckIn(user, body);
  }

  @Post('proposals')
  createProposal(
    @CurrentUser() user: AuthUser,
    @Body() body: { targetSummary: string; reason: string; asRole?: string; clientId?: string },
  ) {
    return this.mvpService.createProposal(user, body);
  }

  @Post('proposals/:id/decide')
  decideProposal(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { decision: 'accepted' | 'rejected'; comment?: string },
  ) {
    return this.mvpService.decideProposal(user, id, body);
  }

  @Post('onboarding')
  saveOnboarding(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.mvpService.saveOnboarding(user, body);
  }

  @Get('profile')
  getProfile(@CurrentUser() user: AuthUser) {
    return this.mvpService.getProfile(user);
  }

  @Put('profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.mvpService.updateProfile(user, body);
  }

  @Get('admin/users')
  listAdminUsers(@CurrentUser() user: AuthUser) {
    return this.mvpService.listAllUsers(user);
  }

  @Patch('admin/users/:id/toggle-block')
  toggleBlockUser(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mvpService.toggleBlockUser(user, id);
  }

  @Delete('admin/users/:id')
  deleteAdminUser(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mvpService.deleteUser(user, id);
  }
}
