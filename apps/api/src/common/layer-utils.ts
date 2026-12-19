import { MerchantLayer } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const NEXT_CHILD_LAYER: Record<MerchantLayer, MerchantLayer | null> = {
  OWNER: 'ADMIN',
  ADMIN: 'SUPER_AGENT',
  SUPER_AGENT: 'MASTER_AGENT',
  MASTER_AGENT: null,
};

export const LAYER_LABELS: Record<MerchantLayer, string> = {
  OWNER: 'Website Owner',
  ADMIN: 'Admin',
  SUPER_AGENT: 'Super Agent',
  MASTER_AGENT: 'Master Agent',
};

/**
 * Walks up the parent chain (max 5 hops) to ensure the user AND every ancestor up to Main Client (OWNER) is ACTIVE.
 */
export async function isUserChainActive(prisma: PrismaService, userId: string): Promise<boolean> {
  let currentId: string | null = userId;
  for (let depth = 0; depth < 6 && currentId; depth++) {
    const u: { status: string; parentId: string | null } | null = await prisma.user.findUnique({
      where: { id: currentId },
      select: { status: true, parentId: true },
    });
    if (!u || u.status !== 'ACTIVE') return false;
    currentId = u.parentId;
  }
  return true;
}

/**
 * Returns true if targetUserId is a strict descendant of ancestorId in the parent chain.
 */
export async function isDescendantOf(
  prisma: PrismaService,
  ancestorId: string,
  targetUserId: string,
): Promise<boolean> {
  if (ancestorId === targetUserId) return false;
  let currentId: string | null = targetUserId;
  for (let depth = 0; depth < 6 && currentId; depth++) {
    const u: { parentId: string | null } | null = await prisma.user.findUnique({
      where: { id: currentId },
      select: { parentId: true },
    });
    if (!u || !u.parentId) return false;
    if (u.parentId === ancestorId) return true;
    currentId = u.parentId;
  }
  return false;
}
