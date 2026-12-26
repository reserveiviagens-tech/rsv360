import type { NextFunction, Request, Response } from 'express';
import type { PropertyRepository } from '../db/property.repository';
import { resolveAuthorizedContext, type AuthorizedContext } from '../context/authorized-context';

declare module 'express-serve-static-core' {
  interface Request {
    authorizedContext?: AuthorizedContext;
  }
}

export type BindAuthorizedContextOptions = {
  /** When true, requests without a valid property membership after JWT are rejected. */
  requireProperty?: boolean;
};

export function createBindAuthorizedContextMiddleware(
  repo: PropertyRepository,
  options: BindAuthorizedContextOptions = {},
) {
  const { requireProperty = false } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = Number((req as { user?: { id?: unknown } }).user?.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(401).json({
          success: false,
          error: 'Autenticação obrigatória',
          code: 'AUTH_REQUIRED',
        });
        return;
      }

      const headerPropertyId = req.header('x-property-id');
      const queryPropertyId = (req.query as { property_id?: unknown })?.property_id;
      const requestedRaw = headerPropertyId ?? queryPropertyId;
      let requestedPropertyId: number | undefined;
      if (requestedRaw !== undefined && requestedRaw !== null && String(requestedRaw).trim() !== '') {
        const parsed = Number(requestedRaw);
        if (!Number.isInteger(parsed) || parsed <= 0) {
          res.status(403).json({
            success: false,
            error: 'Nenhuma propriedade no contexto',
            code: 'PROPERTY_CONTEXT_REQUIRED',
          });
          return;
        }
        requestedPropertyId = parsed;
      }

      if (requireProperty && requestedPropertyId === undefined) {
        res.status(403).json({
          success: false,
          error: 'Nenhuma propriedade no contexto',
          code: 'PROPERTY_CONTEXT_REQUIRED',
        });
        return;
      }

      const ctx = await resolveAuthorizedContext(repo, {
        userId,
        requestedPropertyId,
        correlationId: req.header('x-correlation-id') ?? req.header('x-request-id'),
      });

      if (!ctx) {
        res.status(403).json({
          success: false,
          error: 'Sem acesso a esta propriedade',
          code: 'PROPERTY_ACCESS_DENIED',
        });
        return;
      }

      if (requireProperty && ctx.propertyId == null) {
        res.status(403).json({
          success: false,
          error: 'Nenhuma propriedade no contexto',
          code: 'PROPERTY_CONTEXT_REQUIRED',
        });
        return;
      }

      req.authorizedContext = ctx;
      if (ctx.propertyId != null) {
        req.propertyId = ctx.propertyId;
        if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
          (req.body as { property_id?: number }).property_id = ctx.propertyId;
        }
      }
      if (ctx.enterpriseId != null) {
        (req as Request & { enterpriseId?: number | string }).enterpriseId = ctx.enterpriseId;
      }

      next();
    } catch {
      res.status(500).json({
        success: false,
        error: 'Falha ao resolver contexto autorizado',
        code: 'AUTHORIZED_CONTEXT_ERROR',
      });
    }
  };
}