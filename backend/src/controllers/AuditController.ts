import { NextFunction, Request, Response } from 'express';
import { AuditService } from '../services/AuditService';
import { createAuditSchema } from '../validators/schemas';

export class AuditController {
  constructor(private readonly auditService: AuditService) {}
  performAudit = async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(await this.auditService.performPhysicalAudit(createAuditSchema.parse(req.body), req.ctx!)); } catch (err) { next(err); } };
  listPhysicalAudits = async (_req: Request, res: Response, next: NextFunction) => { try { res.json(await this.auditService.listPhysicalAudits()); } catch (err) { next(err); } };
  listSystemLogs = async (_req: Request, res: Response, next: NextFunction) => { try { res.json(await this.auditService.listSystemLogs()); } catch (err) { next(err); } };
}
