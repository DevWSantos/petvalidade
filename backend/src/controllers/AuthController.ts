import { NextFunction, Request, Response } from 'express';
import { AuthService } from '../services/AuthService';
import { loginSchema } from '../validators/schemas';

export class AuthController {
  constructor(private readonly authService: AuthService) {}
  login = async (req: Request, res: Response, next: NextFunction) => {
    try { const body = loginSchema.parse(req.body); const ip = req.ip || req.socket.remoteAddress || 'unknown'; res.json(await this.authService.login(body.identifier, body.password, ip)); } catch (err) { next(err); }
  };
  me = async (req: Request, res: Response, next: NextFunction) => {
    try { res.json(await this.authService.getMe(req.ctx!.userId)); } catch (err) { next(err); }
  };
  acceptLgpd = async (req: Request, res: Response, next: NextFunction) => {
    try { await this.authService.acceptLgpd(req.ctx!.userId, req.ctx!.userName, req.ctx!.ipAddress); res.json({ message: 'Consentimento LGPD registrado com sucesso.' }); } catch (err) { next(err); }
  };
}
