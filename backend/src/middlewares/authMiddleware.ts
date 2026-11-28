import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../domain/errors';
import { RequestContext, UserRole } from '../domain/types';

declare global {
  namespace Express {
    interface Request {
      ctx?: RequestContext;
    }
  }
}

interface JwtPayload {
  sub: string;
  name: string;
  role: UserRole;
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new UnauthorizedError('Token de autenticação não fornecido.'));
  }

  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    req.ctx = {
      userId: decoded.sub,
      userName: decoded.name,
      role: decoded.role,
      ipAddress: req.ip || req.socket.remoteAddress || 'unknown'
    };
    return next();
  } catch {
    return next(new UnauthorizedError('Token inválido ou expirado.'));
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.ctx) {
      return next(new UnauthorizedError());
    }
    if (!allowedRoles.includes(req.ctx.role)) {
      return next(new ForbiddenError('Perfil sem permissão para esta funcionalidade.'));
    }
    return next();
  };
}
