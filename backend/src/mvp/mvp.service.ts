import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccompanimentStatus, ChangeStatus, PlanStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/interfaces/auth-user.interface';

@Injectable()
export class MvpService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveClientId(user: AuthUser): Promise<string | null> {
    if (user.role === 'client') return user.sub;
    const acc = await this.prisma.accompaniment.findFirst({
      where:
        user.role === 'trainer'
          ? { trainerId: user.sub }
          : user.role === 'nutritionist'
            ? { nutritionistId: user.sub }
            : {},
      orderBy: { createdAt: 'desc' },
    });
    if (acc) return acc.clientId;
    const anyClient = await this.prisma.user.findFirst({
      where: { role: UserRole.CLIENT },
      orderBy: { createdAt: 'desc' },
    });
    if (anyClient) return anyClient.id;
    return null;
  }

  private async ensureAccompanimentAndPlan(clientId: string) {
    let acc = await this.prisma.accompaniment.findFirst({
      where: { clientId },
      orderBy: { createdAt: 'desc' },
      include: {
        client: { select: { id: true, name: true, email: true } },
        trainer: { select: { id: true, name: true, email: true } },
        nutritionist: { select: { id: true, name: true, email: true } },
      },
    });

    if (!acc) {
      const trainer = await this.prisma.user.findFirst({ where: { role: UserRole.TRAINER, isBlocked: false } });
      const nutritionist = await this.prisma.user.findFirst({ where: { role: UserRole.NUTRITIONIST, isBlocked: false } });
      acc = await this.prisma.accompaniment.create({
        data: {
          clientId,
          trainerId: trainer?.id ?? null,
          nutritionistId: nutritionist?.id ?? null,
          status: AccompanimentStatus.PENDING,
        },
        include: {
          client: { select: { id: true, name: true, email: true } },
          trainer: { select: { id: true, name: true, email: true } },
          nutritionist: { select: { id: true, name: true, email: true } },
        },
      });
    } else if (!acc.trainerId || !acc.nutritionistId) {
      const trainer = !acc.trainerId
        ? await this.prisma.user.findFirst({ where: { role: UserRole.TRAINER, isBlocked: false } })
        : null;
      const nutritionist = !acc.nutritionistId
        ? await this.prisma.user.findFirst({ where: { role: UserRole.NUTRITIONIST, isBlocked: false } })
        : null;
      if (trainer || nutritionist) {
        acc = await this.prisma.accompaniment.update({
          where: { id: acc.id },
          data: {
            ...(trainer ? { trainerId: trainer.id } : {}),
            ...(nutritionist ? { nutritionistId: nutritionist.id } : {}),
          },
          include: {
            client: { select: { id: true, name: true, email: true } },
            trainer: { select: { id: true, name: true, email: true } },
            nutritionist: { select: { id: true, name: true, email: true } },
          },
        });
      }
    }

    let plan = await this.prisma.plan.findFirst({
      where: { accompanimentId: acc.id },
      orderBy: { version: 'desc' },
    });

    if (!plan) {
      const defaultSessions = [
        {
          id: 'w1',
          day: 'Lunes',
          title: 'Fuerza Funcional: Tren Superior + Core',
          duration: '45 min',
          type: 'Fuerza',
          status: 'pending',
          notes: 'Sesión inicial adaptada al nivel declarado en incorporación.',
        },
        {
          id: 'w2',
          day: 'Miércoles',
          title: 'Carrera Progresiva + Movilidad',
          duration: '35 min',
          type: 'Cardio',
          status: 'planned',
          notes: 'Intensidad moderada (RPE 6/10).',
        },
        {
          id: 'w3',
          day: 'Viernes',
          title: 'Fuerza: Tren Inferior + Estabilidad',
          duration: '50 min',
          type: 'Fuerza',
          status: 'planned',
          notes: 'Enfoque técnico sin llegar al fallo muscular.',
        },
      ];
      const defaultNutrition = [
        {
          id: 'n1',
          meal: 'Desayuno energético',
          timeWindow: '07:30 – 08:30',
          description: 'Tostada integral con aguacate, 2 huevos revueltos y fruta de temporada.',
          macronutrients: '420 kcal · 22g P · 44g HC · 18g G',
          advice: 'Priorizar hidratación previa antes de la jornada laboral.',
        },
        {
          id: 'n2',
          meal: 'Comida principal (días de entreno)',
          timeWindow: '14:00 – 15:00',
          description: 'Salmón o tofu a la plancha con quinoa, brócoli y aceite de oliva virgen extra.',
          macronutrients: '580 kcal · 36g P · 52g HC · 22g G',
          advice: 'Recarga de carbohidratos complejos sincronizada con la sesión.',
        },
        {
          id: 'n3',
          meal: 'Cena ligera recuperadora',
          timeWindow: '20:30 – 21:30',
          description: 'Crema de calabacín con yogur proteico natural y puñado de nueces.',
          macronutrients: '360 kcal · 24g P · 26g HC · 16g G',
          advice: 'Fácil digestión para favorecer el descanso nocturno.',
        },
      ];
      plan = await this.prisma.plan.create({
        data: {
          accompanimentId: acc.id,
          version: 1,
          activityComponent: JSON.stringify(defaultSessions),
          nutritionComponent: JSON.stringify(defaultNutrition),
          rationale: 'Plan inicial coordinado entre entrenador y nutricionista.',
          status: PlanStatus.ACTIVE,
        },
      });
    }

    return { acc, plan };
  }

  async getState(user: AuthUser) {
    const clientId = await this.resolveClientId(user);
    if (!clientId) {
      return {
        clientName: null,
        trainerName: null,
        nutritionistName: null,
        teamStatus: 'active' as const,
        planStatus: 'active' as const,
        weeklyTargetDays: 3,
        sessions: [],
        nutrition: [],
        checkIns: [],
        proposals: [],
        auditLog: [],
      };
    }
    const { acc, plan } = await this.ensureAccompanimentAndPlan(clientId);

    const clientProfile = await this.prisma.clientProfile.findUnique({ where: { userId: clientId } });
    const prefs = (clientProfile?.preferences as Record<string, any>) || {};
    const weeklyTargetDays = Number(prefs.weeklyDays ?? 3);

    const checkInsRaw = await this.prisma.checkIn.findMany({
      where: { accompanimentId: acc.id },
      orderBy: { submittedAt: 'desc' },
      take: 20,
    });

    const changesRaw = await this.prisma.planChange.findMany({
      where: { planId: plan.id },
      orderBy: { createdAt: 'desc' },
      include: { proposer: { select: { name: true, role: true } } },
    });

    const sessions = plan.activityComponent ? JSON.parse(plan.activityComponent) : [];
    const nutrition = plan.nutritionComponent ? JSON.parse(plan.nutritionComponent) : [];

    const checkIns = checkInsRaw.map(ci => {
      let parsed: any = { energy: 4, sleep: 4, stress: 'medium' };
      try {
        if (ci.progress) parsed = JSON.parse(ci.progress);
      } catch { /* ignore */ }
      return {
        id: ci.id,
        date: ci.submittedAt.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }),
        energy: parsed.energy ?? 4,
        sleep: parsed.sleep ?? 4,
        stress: parsed.stress ?? 'medium',
        barriers: ci.barriers ?? '',
      };
    });

    const proposals = changesRaw.map(ch => {
      const role = ch.proposer.role === UserRole.NUTRITIONIST ? 'nutritionist' : 'trainer';
      let reason = ch.reason ?? '';
      let clientComment: string | undefined;
      if (reason.includes('||COMMENT:')) {
        const parts = reason.split('||COMMENT:');
        reason = parts[0];
        clientComment = parts[1];
      }
      return {
        id: ch.id,
        author: ch.proposer.name,
        authorRole: role,
        domain: role === 'nutritionist' ? 'Nutrición' : 'Actividad Física',
        targetSummary: ch.description,
        reason,
        status: ch.status.toLowerCase(),
        createdAt: ch.createdAt.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }),
        clientComment,
      };
    });

    const auditLog = [
      ...proposals.map(p => ({
        id: `chg-${p.id}`,
        author: p.author,
        authorRole: p.authorRole,
        action: `${p.status === 'accepted' ? '[APROBADA]' : p.status === 'rejected' ? '[REVISIÓN SOLICITADA]' : '[PROPUESTA]'} ${p.targetSummary}`,
        date: p.createdAt,
        reason: p.clientComment ? `${p.reason} — Comentario: ${p.clientComment}` : p.reason,
      })),
      ...checkIns.map(ci => ({
        id: `ci-${ci.id}`,
        author: acc.client.name,
        authorRole: 'client',
        action: `Registró check-in semanal (Energía ${ci.energy}/5, Sueño ${ci.sleep}/5)`,
        date: ci.date,
        reason: ci.barriers || 'Sin barreras reportadas.',
      })),
    ];

    return {
      clientName: acc.client.name,
      trainerName: acc.trainer?.name ?? null,
      nutritionistName: acc.nutritionist?.name ?? null,
      teamStatus: acc.status === AccompanimentStatus.ACTIVE ? 'active' : 'proposed',
      planStatus: proposals.some(p => p.status === 'pending') ? 'pending_approval' : 'active',
      weeklyTargetDays,
      sessions,
      nutrition,
      checkIns,
      proposals,
      auditLog,
    };
  }

  async acceptTeam(user: AuthUser) {
    const clientId = await this.resolveClientId(user);
    if (!clientId) return this.getState(user);
    const { acc } = await this.ensureAccompanimentAndPlan(clientId);
    await this.prisma.accompaniment.update({
      where: { id: acc.id },
      data: { status: AccompanimentStatus.ACTIVE, startedAt: new Date() },
    });
    return this.getState(user);
  }

  async toggleSession(user: AuthUser, sessionId: string) {
    const clientId = await this.resolveClientId(user);
    if (!clientId) return this.getState(user);
    const { plan } = await this.ensureAccompanimentAndPlan(clientId);
    const sessions = plan.activityComponent ? JSON.parse(plan.activityComponent) : [];
    const updated = sessions.map((s: any) =>
      s.id === sessionId ? { ...s, status: s.status === 'completed' ? 'pending' : 'completed' } : s,
    );
    await this.prisma.plan.update({
      where: { id: plan.id },
      data: { activityComponent: JSON.stringify(updated) },
    });
    return this.getState(user);
  }

  async createCheckIn(user: AuthUser, body: { energy: number; sleep: number; stress: string; barriers?: string }) {
    const clientId = await this.resolveClientId(user);
    if (!clientId) return this.getState(user);
    const { acc } = await this.ensureAccompanimentAndPlan(clientId);
    await this.prisma.checkIn.create({
      data: {
        accompanimentId: acc.id,
        clientId,
        progress: JSON.stringify({ energy: body.energy, sleep: body.sleep, stress: body.stress }),
        barriers: body.barriers ?? '',
      },
    });
    return this.getState(user);
  }

  async createProposal(user: AuthUser, body: { targetSummary: string; reason: string; asRole?: string }) {
    const clientId = await this.resolveClientId(user);
    if (!clientId) return this.getState(user);
    const { plan } = await this.ensureAccompanimentAndPlan(clientId);
    let proposerId = user.sub;
    if (user.role === 'admin' && body.asRole) {
      const targetRole = body.asRole === 'nutritionist' ? UserRole.NUTRITIONIST : UserRole.TRAINER;
      const pro = await this.prisma.user.findFirst({ where: { role: targetRole } });
      if (pro) proposerId = pro.id;
    } else if (user.role === 'client') {
      throw new ForbiddenException('Solo los profesionales pueden proponer ajustes del plan.');
    }

    await this.prisma.planChange.create({
      data: {
        planId: plan.id,
        proposedBy: proposerId,
        description: body.targetSummary.trim(),
        reason: body.reason.trim(),
        status: ChangeStatus.PENDING,
      },
    });
    return this.getState(user);
  }

  async decideProposal(user: AuthUser, proposalId: string, body: { decision: 'accepted' | 'rejected'; comment?: string }) {
    const change = await this.prisma.planChange.findUnique({
      where: { id: proposalId },
      include: { proposer: true, plan: true },
    });
    if (!change) throw new NotFoundException('Propuesta no encontrada.');

    const nextStatus = body.decision === 'accepted' ? ChangeStatus.ACCEPTED : ChangeStatus.REJECTED;
    const updatedReason = body.comment?.trim()
      ? `${change.reason ?? ''}||COMMENT:${body.comment.trim()}`
      : change.reason;

    await this.prisma.planChange.update({
      where: { id: proposalId },
      data: { status: nextStatus, reason: updatedReason },
    });

    if (body.decision === 'accepted') {
      if (change.proposer.role === UserRole.TRAINER) {
        const sessions = change.plan.activityComponent ? JSON.parse(change.plan.activityComponent) : [];
        sessions.push({
          id: `w-${Date.now()}`,
          day: 'Ajuste acordado',
          title: change.description,
          duration: 'Adaptado',
          type: 'Consenso',
          status: 'planned',
          notes: change.reason ?? '',
        });
        await this.prisma.plan.update({
          where: { id: change.planId },
          data: { activityComponent: JSON.stringify(sessions) },
        });
      } else if (change.proposer.role === UserRole.NUTRITIONIST) {
        const nutrition = change.plan.nutritionComponent ? JSON.parse(change.plan.nutritionComponent) : [];
        nutrition.push({
          id: `n-${Date.now()}`,
          meal: 'Pauta ajustada por consenso',
          timeWindow: 'Según planificación',
          description: change.description,
          macronutrients: 'Sincronizado con carga física',
          advice: change.reason ?? '',
        });
        await this.prisma.plan.update({
          where: { id: change.planId },
          data: { nutritionComponent: JSON.stringify(nutrition) },
        });
      }
    }

    return this.getState(user);
  }

  async saveOnboarding(user: AuthUser, body: any) {
    const existing = await this.prisma.clientProfile.findUnique({ where: { userId: user.sub } });
    const prevPrefs = (existing?.preferences as Record<string, any>) || {};
    await this.prisma.clientProfile.upsert({
      where: { userId: user.sub },
      update: {
        objectives: body.goal ?? existing?.objectives,
        preferences: { ...prevPrefs, ...body, weeklyDays: Number(body.weeklyDays ?? 3) },
        onboardingCompleted: true,
      },
      create: {
        userId: user.sub,
        objectives: body.goal ?? '',
        preferences: { ...body, weeklyDays: Number(body.weeklyDays ?? 3) },
        onboardingCompleted: true,
      },
    });
    return { ok: true };
  }

  async getProfile(user: AuthUser) {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.sub },
      include: { clientProfile: true },
    });
    const prefs = (dbUser?.clientProfile?.preferences as Record<string, any>) || {};
    return {
      name: dbUser?.name ?? user.name ?? '',
      email: dbUser?.email ?? user.email,
      phone: prefs.phone ?? '',
      city: prefs.city ?? '',
      weeklyDays: Number(prefs.weeklyDays ?? 3),
      sensitivities: prefs.sensitivities ?? '',
      consentSharing: prefs.consentSharing ?? true,
      consentAnalytics: prefs.consentAnalytics ?? false,
    };
  }

  async updateProfile(user: AuthUser, body: any) {
    const cleanName = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : undefined;
    if (cleanName) {
      await this.prisma.user.update({
        where: { id: user.sub },
        data: { name: cleanName },
      });
    }
    const existing = await this.prisma.clientProfile.findUnique({ where: { userId: user.sub } });
    const prevPrefs = (existing?.preferences as Record<string, any>) || {};
    const mergedPrefs = {
      ...prevPrefs,
      phone: body.phone ?? prevPrefs.phone ?? '',
      city: body.city ?? prevPrefs.city ?? '',
      weeklyDays: Number(body.weeklyDays ?? prevPrefs.weeklyDays ?? 3),
      sensitivities: body.sensitivities ?? prevPrefs.sensitivities ?? '',
      consentSharing: body.consentSharing ?? prevPrefs.consentSharing ?? true,
      consentAnalytics: body.consentAnalytics ?? prevPrefs.consentAnalytics ?? false,
    };
    await this.prisma.clientProfile.upsert({
      where: { userId: user.sub },
      update: { preferences: mergedPrefs },
      create: { userId: user.sub, preferences: mergedPrefs },
    });
    return this.getProfile(user);
  }

  // ── Gestión de usuarios (exclusivo del perfil maestro ADMIN) ─────────────

  private assertMasterAdmin(user: AuthUser) {
    if (user.role !== 'admin') {
      throw new ForbiddenException('Solo el perfil maestro puede gestionar usuarios.');
    }
  }

  async listAllUsers(user: AuthUser) {
    this.assertMasterAdmin(user);
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isBlocked: true,
        createdAt: true,
      },
    });
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role.toLowerCase() as 'client' | 'trainer' | 'nutritionist' | 'admin',
      isBlocked: u.isBlocked,
      createdAt: u.createdAt.toISOString(),
    }));
  }

  async toggleBlockUser(admin: AuthUser, targetUserId: string) {
    this.assertMasterAdmin(admin);
    if (admin.sub === targetUserId) {
      throw new ForbiddenException('No puedes bloquear tu propio perfil maestro.');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException('Usuario no encontrado.');
    }
    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isBlocked: !target.isBlocked },
    });
    return this.listAllUsers(admin);
  }

  async deleteUser(admin: AuthUser, targetUserId: string) {
    this.assertMasterAdmin(admin);
    if (admin.sub === targetUserId) {
      throw new ForbiddenException('No puedes eliminar tu propio perfil maestro.');
    }
    const target = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!target) {
      throw new NotFoundException('Usuario no encontrado.');
    }
    await this.prisma.$transaction(async (tx) => {
      const clientAccompaniments = await tx.accompaniment.findMany({
        where: { clientId: targetUserId },
        select: { id: true },
      });
      const accIds = clientAccompaniments.map((a) => a.id);
      if (accIds.length > 0) {
        const plans = await tx.plan.findMany({
          where: { accompanimentId: { in: accIds } },
          select: { id: true },
        });
        const planIds = plans.map((p) => p.id);
        if (planIds.length > 0) {
          await tx.planChange.deleteMany({ where: { planId: { in: planIds } } });
        }
        await tx.plan.deleteMany({ where: { accompanimentId: { in: accIds } } });
        await tx.checkIn.deleteMany({ where: { accompanimentId: { in: accIds } } });
        await tx.accompaniment.deleteMany({ where: { id: { in: accIds } } });
      }
      await tx.planChange.deleteMany({ where: { proposedBy: targetUserId } });
      await tx.checkIn.deleteMany({ where: { clientId: targetUserId } });
      await tx.user.delete({ where: { id: targetUserId } });
    });
    return this.listAllUsers(admin);
  }
}
