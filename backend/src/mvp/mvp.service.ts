import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AccompanimentStatus, ChangeStatus, PlanStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/interfaces/auth-user.interface';

@Injectable()
export class MvpService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveClientId(user: AuthUser, requestedClientId?: string): Promise<string | null> {
    if (user.role === 'client') return user.sub;
    const roleFilter =
      user.role === 'trainer'
        ? { trainerId: user.sub }
        : user.role === 'nutritionist'
          ? { nutritionistId: user.sub }
          : {};
    if (requestedClientId) {
      const match = await this.prisma.accompaniment.findFirst({
        where: { ...roleFilter, clientId: requestedClientId },
      });
      if (match) return match.clientId;
    }
    const acc = await this.prisma.accompaniment.findFirst({
      where: roleFilter,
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

  private async getAssignedClients(user: AuthUser) {
    if (user.role === 'client') return [];
    const roleFilter =
      user.role === 'trainer'
        ? { trainerId: user.sub }
        : user.role === 'nutritionist'
          ? { nutritionistId: user.sub }
          : {};
    const accs = await this.prisma.accompaniment.findMany({
      where: roleFilter,
      orderBy: { createdAt: 'desc' },
      include: { client: { select: { id: true, name: true, email: true } } },
    });
    const seen = new Set<string>();
    const list: { id: string; name: string; email: string }[] = [];
    for (const a of accs) {
      if (!seen.has(a.client.id)) {
        seen.add(a.client.id);
        list.push(a.client);
      }
    }
    return list;
  }

  private scoreProfessionalAffinity(
    role: UserRole,
    specialty: string | null | undefined,
    prefs: Record<string, any>,
  ): number {
    if (!specialty) return 0;
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const spec = norm(specialty);
    const goal = norm(String(prefs.goal ?? ''));
    const work = norm(String(prefs.workContext ?? ''));
    const place = norm(String(prefs.trainingPlace ?? ''));
    const diet = norm(String(prefs.dietPreference ?? ''));
    const sens = norm(String(prefs.sensitivities ?? '')).trim();

    let score = 72;

    if (role === UserRole.TRAINER) {
      if (goal === 'energy' && (spec.includes('energia') || spec.includes('laboral'))) score += 22;
      if (goal === 'strength' && (spec.includes('fuerza') || spec.includes('composicion') || spec.includes('recomposicion'))) {
        score += spec.includes('composicion') ? 24 : 20;
      }
      if (goal === 'running' && (spec.includes('carrera') || spec.includes('resistencia'))) score += 24;
      if (goal === 'habits' && (spec.includes('movilidad') || spec.includes('postura') || spec.includes('estres'))) score += 24;

      if (work === 'sedentary' && (spec.includes('movilidad') || spec.includes('postura') || spec.includes('laboral'))) score += 4;
      if (work === 'active' && (spec.includes('fuerza') || spec.includes('carrera'))) score += 3;
      if (place === 'outdoor' && (spec.includes('carrera') || spec.includes('resistencia'))) score += 4;
      if (place === 'gym' && (spec.includes('composicion') || spec.includes('fuerza'))) score += 3;
    } else if (role === UserRole.NUTRITIONIST) {
      if (sens.length > 0 && (spec.includes('clinica') || spec.includes('alergias') || spec.includes('intolerancias'))) {
        score += 24;
      }
      if ((diet === 'vegetarian' || diet === 'vegan') && (spec.includes('vegetariana') || spec.includes('plant-based'))) {
        score += 24;
      }
      if ((diet === 'mediterranean' || diet === 'flexible') && (spec.includes('flexibilidad') || spec.includes('deportiva'))) {
        score += 20;
      }
      if (goal === 'energy' && (spec.includes('energia') || spec.includes('rendimiento'))) score += 22;
      if ((goal === 'strength' || goal === 'running') && (spec.includes('deportiva') || spec.includes('metabolica'))) score += 6;
      if (goal === 'habits' && spec.includes('flexibilidad')) score += 4;
    }

    return Math.min(98, score);
  }

  private async pickBestProfessional(role: UserRole, prefs: Record<string, any>) {
    const candidates = await this.prisma.user.findMany({
      where: { role, isBlocked: false },
      include: { professionalProfile: { select: { specialty: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    let best = candidates[0];
    let bestScore = -1;
    for (const c of candidates) {
      const score = this.scoreProfessionalAffinity(role, c.professionalProfile?.specialty, prefs);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  private async ensureAccompanimentAndPlan(clientId: string) {
    const proInclude = {
      client: { select: { id: true, name: true, email: true } },
      trainer: { select: { id: true, name: true, email: true, professionalProfile: { select: { specialty: true } } } },
      nutritionist: { select: { id: true, name: true, email: true, professionalProfile: { select: { specialty: true } } } },
    };
    let acc = await this.prisma.accompaniment.findFirst({
      where: { clientId },
      orderBy: { createdAt: 'desc' },
      include: proInclude,
    });

    if (!acc || !acc.trainerId || !acc.nutritionistId) {
      const cp = await this.prisma.clientProfile.findUnique({ where: { userId: clientId } });
      const prefs = (cp?.preferences as Record<string, any>) || {};

      if (!acc) {
        const trainer = await this.pickBestProfessional(UserRole.TRAINER, prefs);
        const nutritionist = await this.pickBestProfessional(UserRole.NUTRITIONIST, prefs);
        acc = await this.prisma.accompaniment.create({
          data: {
            clientId,
            trainerId: trainer?.id ?? null,
            nutritionistId: nutritionist?.id ?? null,
            status: AccompanimentStatus.PENDING,
          },
          include: proInclude,
        });
      } else {
        const trainer = !acc.trainerId ? await this.pickBestProfessional(UserRole.TRAINER, prefs) : null;
        const nutritionist = !acc.nutritionistId
          ? await this.pickBestProfessional(UserRole.NUTRITIONIST, prefs)
          : null;
        if (trainer || nutritionist) {
          acc = await this.prisma.accompaniment.update({
            where: { id: acc.id },
            data: {
              ...(trainer ? { trainerId: trainer.id } : {}),
              ...(nutritionist ? { nutritionistId: nutritionist.id } : {}),
            },
            include: proInclude,
          });
        }
      }
    }

    let plan = await this.prisma.plan.findFirst({
      where: { accompanimentId: acc.id },
      orderBy: { version: 'desc' },
    });

    if (!plan) {
      plan = await this.prisma.plan.create({
        data: {
          accompanimentId: acc.id,
          version: 1,
          activityComponent: JSON.stringify([]),
          nutritionComponent: JSON.stringify([]),
          rationale: 'Plan inicial pendiente de diseño por el equipo profesional asignado.',
          status: PlanStatus.DRAFT,
        },
      });
    }

    return { acc, plan };
  }

  private computeAffinity(specialty: string | null | undefined, clientContextText: string): number {
    if (!specialty) return 0;
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const spec = norm(specialty);
    const tokens = norm(clientContextText)
      .split(/[\s,.;:/()_-]+/)
      .filter((t) => t.length >= 4);
    const matches = tokens.filter((t) => spec.includes(t)).length;
    if (matches >= 2) return 95;
    if (matches === 1) return 86;
    return 74;
  }

  async getState(user: AuthUser, requestedClientId?: string) {
    const [clientId, assignedClients] = await Promise.all([
      this.resolveClientId(user, requestedClientId),
      this.getAssignedClients(user),
    ]);
    if (!clientId) {
      return {
        clientId: null,
        clientName: null,
        assignedClients,
        trainerName: null,
        nutritionistName: null,
        clientOnboarding: null,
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
      let reason = (ch.reason ?? '').replace(/\[META:.*?\]\s*/, '');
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

    const trainerSpec = acc.trainer?.professionalProfile?.specialty ?? null;
    const nutritionistSpec = acc.nutritionist?.professionalProfile?.specialty ?? null;
    const trainerAffinity = this.scoreProfessionalAffinity(UserRole.TRAINER, trainerSpec, prefs);
    const nutritionistAffinity = this.scoreProfessionalAffinity(UserRole.NUTRITIONIST, nutritionistSpec, prefs);
    const activeAffinities = [trainerAffinity, nutritionistAffinity].filter((a) => a > 0);
    const teamCompatibility = activeAffinities.length
      ? Math.round(activeAffinities.reduce((a, b) => a + b, 0) / activeAffinities.length)
      : 0;

    return {
      clientId: acc.client.id,
      clientName: acc.client.name,
      assignedClients,
      trainerName: acc.trainer?.name ?? null,
      trainerSpecialty: trainerSpec,
      trainerAffinity,
      nutritionistName: acc.nutritionist?.name ?? null,
      nutritionistSpecialty: nutritionistSpec,
      nutritionistAffinity,
      teamCompatibility,
      clientOnboarding: {
        goal: prefs.goal ?? null,
        weeklyDays: weeklyTargetDays,
        timeSlot: prefs.timeSlot ?? null,
        workContext: prefs.workContext ?? null,
        trainingPlace: prefs.trainingPlace ?? null,
        dietPreference: prefs.dietPreference ?? null,
        sensitivities: prefs.sensitivities ?? '',
        onboardingCompleted: clientProfile?.onboardingCompleted ?? false,
      },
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

  async toggleSession(user: AuthUser, sessionId: string, requestedClientId?: string) {
    const clientId = await this.resolveClientId(user, requestedClientId);
    if (!clientId) return this.getState(user, requestedClientId);
    const { plan } = await this.ensureAccompanimentAndPlan(clientId);
    const sessions = plan.activityComponent ? JSON.parse(plan.activityComponent) : [];
    const updated = sessions.map((s: any) =>
      s.id === sessionId ? { ...s, status: s.status === 'completed' ? 'pending' : 'completed' } : s,
    );
    await this.prisma.plan.update({
      where: { id: plan.id },
      data: { activityComponent: JSON.stringify(updated) },
    });
    return this.getState(user, clientId);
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

  async createProposal(user: AuthUser, body: { targetSummary: string; reason: string; asRole?: string; clientId?: string }) {
    const clientId = await this.resolveClientId(user, body.clientId);
    if (!clientId) return this.getState(user, body.clientId);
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
    return this.getState(user, clientId);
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
        const metaMatch = (change.reason ?? '').match(/\[META:(.*?)\]/);
        let meta: any = {};
        if (metaMatch) {
          try { meta = JSON.parse(metaMatch[1]); } catch { /* ignore */ }
        }
        sessions.push({
          id: `w-${Date.now()}`,
          day: meta.day || 'Sesión acordada',
          title: change.description,
          duration: meta.duration || '40 min',
          type: meta.type || 'Adaptado',
          status: 'planned',
          notes: (change.reason ?? '').replace(/\[META:.*?\]\s*/, ''),
        });
        await this.prisma.plan.update({
          where: { id: change.planId },
          data: { activityComponent: JSON.stringify(sessions) },
        });
      } else if (change.proposer.role === UserRole.NUTRITIONIST) {
        const nutrition = change.plan.nutritionComponent ? JSON.parse(change.plan.nutritionComponent) : [];
        const metaMatch = (change.reason ?? '').match(/\[META:(.*?)\]/);
        let meta: any = {};
        if (metaMatch) {
          try { meta = JSON.parse(metaMatch[1]); } catch { /* ignore */ }
        }
        nutrition.push({
          id: `n-${Date.now()}`,
          meal: meta.meal || 'Pauta acordada',
          timeWindow: meta.timeWindow || 'Según planificación',
          description: change.description,
          macronutrients: meta.macros || 'Sincronizado con carga física',
          advice: (change.reason ?? '').replace(/\[META:.*?\]\s*/, ''),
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
    const mergedPrefs = { ...prevPrefs, ...body, weeklyDays: Number(body.weeklyDays ?? 3) };
    await this.prisma.clientProfile.upsert({
      where: { userId: user.sub },
      update: {
        objectives: body.goal ?? existing?.objectives,
        preferences: mergedPrefs,
        onboardingCompleted: true,
      },
      create: {
        userId: user.sub,
        objectives: body.goal ?? '',
        preferences: mergedPrefs,
        onboardingCompleted: true,
      },
    });

    const { acc } = await this.ensureAccompanimentAndPlan(user.sub);
    if (acc.status === AccompanimentStatus.PENDING) {
      const bestTrainer = await this.pickBestProfessional(UserRole.TRAINER, mergedPrefs);
      const bestNutritionist = await this.pickBestProfessional(UserRole.NUTRITIONIST, mergedPrefs);
      await this.prisma.accompaniment.update({
        where: { id: acc.id },
        data: {
          trainerId: bestTrainer?.id ?? null,
          nutritionistId: bestNutritionist?.id ?? null,
        },
      });
    }

    return this.getState(user);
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
        clientProfile: { select: { objectives: true } },
        professionalProfile: { select: { specialty: true } },
        asClient: {
          include: {
            trainer: { select: { name: true } },
            nutritionist: { select: { name: true } },
          },
        },
        asTrainer: {
          include: { client: { select: { name: true } } },
        },
        asNutritionist: {
          include: { client: { select: { name: true } } },
        },
      },
    });
    return users.map((u) => {
      const role = u.role.toLowerCase() as 'client' | 'trainer' | 'nutritionist' | 'admin';
      let detail: string | null = null;
      let relations: string[] = [];

      if (role === 'client') {
        detail = u.clientProfile?.objectives || null;
        const acc = u.asClient[0];
        if (acc) {
          relations = [
            `Entrenador: ${acc.trainer?.name ?? 'Sin asignar'}`,
            `Nutricionista: ${acc.nutritionist?.name ?? 'Sin asignar'}`,
          ];
        }
      } else if (role === 'trainer') {
        detail = u.professionalProfile?.specialty || null;
        relations = u.asTrainer.map((a) => a.client.name);
      } else if (role === 'nutritionist') {
        detail = u.professionalProfile?.specialty || null;
        relations = u.asNutritionist.map((a) => a.client.name);
      } else {
        detail = 'Supervisión global y control de accesos';
        relations = ['Todos los perfiles'];
      }

      return {
        id: u.id,
        email: u.email,
        name: u.name,
        role,
        isBlocked: u.isBlocked,
        createdAt: u.createdAt.toISOString(),
        detail,
        relations,
      };
    });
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
