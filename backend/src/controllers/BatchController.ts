import { NextFunction, Request, Response } from 'express';
import { BatchStatus } from '../domain/types';
import { BatchService } from '../services/BatchService';
import { createBatchSchema, incrementBatchSchema, updateBatchSchema } from '../validators/schemas';

export class BatchController {
  constructor(private readonly batchService: BatchService) {}
  dashboard = async (_req: Request, res: Response, next: NextFunction) => { try { res.json(await this.batchService.getDashboard()); } catch (err) { next(err); } };
  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await this.batchService.list({
        urgency: typeof req.query.urgency === 'string' ? req.query.urgency : undefined,
        status: typeof req.query.status === 'string' ? (req.query.status as BatchStatus) : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined
      }));
    } catch (err) { next(err); }
  };
  create = async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(await this.batchService.create(createBatchSchema.parse(req.body), req.ctx!)); } catch (err) { next(err); } };
  update = async (req: Request, res: Response, next: NextFunction) => { try { res.json(await this.batchService.update(req.params.id, updateBatchSchema.parse(req.body), req.ctx!)); } catch (err) { next(err); } };
  increment = async (req: Request, res: Response, next: NextFunction) => { try { res.json(await this.batchService.incrementQuantity(req.params.id, incrementBatchSchema.parse(req.body).add_quantity, req.ctx!)); } catch (err) { next(err); } };
}
