import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../domain/errors';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Dados de entrada inválidos.',
      details: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message }))
    });
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      details: err.details
    });
  }

  if (typeof err === 'object' && err !== null && 'code' in err) {
    const pgErr = err as { code: string; constraint?: string };
    if (pgErr.code === '23505') {
      return res.status(409).json({
        error: 'Conflito de unicidade: registro já existente para esta chave.',
        constraint: pgErr.constraint
      });
    }
  }

  console.error('[Erro Interno]:', err);
  return res.status(500).json({
    error: 'Erro interno do servidor. Tente novamente.'
  });
}
