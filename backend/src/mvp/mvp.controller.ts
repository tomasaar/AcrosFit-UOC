import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthUser } from '../auth/interfaces/auth-user.interface';
import { MvpService } from './mvp.service';

@UseGuards(JwtAuthGuard)
@Controller('mvp')
export class MvpController {
  constructor(private readonly mvpService: MvpService) {}

  @Get('state')
  getState(@CurrentUser() user: AuthUser) {
    return this.mvpService.getState(user);
  }

  @Post('team/accept')
  acceptTeam(@CurrentUser() user: AuthUser) {
    return this.mvpService.acceptTeam(user);
  }

  @Post('sessions/:id/toggle')
  toggleSession(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mvpService.toggleSession(user, id);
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
    @Body() body: { targetSummary: string; reason: string; asRole?: string },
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
}
