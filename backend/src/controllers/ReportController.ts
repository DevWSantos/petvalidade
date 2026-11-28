import { NextFunction, Request, Response } from 'express';
import { AppError } from '../domain/errors';
import { BatchStatus } from '../domain/types';
import { ReportService } from '../services/ReportService';

export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  analytics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const defaultMonth = new Date().toISOString().slice(0, 7);
      const month = typeof req.query.month === 'string' && req.query.month ? req.query.month : defaultMonth;
      if (!/^\d{4}-\d{2}$/.test(month)) {
        throw new AppError('Parâmetro month deve estar no formato YYYY-MM.', 400);
      }
      const category = typeof req.query.category === 'string' && req.query.category ? req.query.category : undefined;
      const data = await this.reportService.getAnalytics(month, category, req.ctx!);
      return res.json(data);
    } catch (err) {
      next(err);
    }
  };

  expirationReport = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'json';
      const result = await this.reportService.generateExpirationReport(
        {
          urgency: typeof req.query.urgency === 'string' ? req.query.urgency : undefined,
          status: typeof req.query.status === 'string' ? (req.query.status as BatchStatus) : undefined,
          category: typeof req.query.category === 'string' ? req.query.category : undefined,
          startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
          endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined
        },
        format,
        req.ctx!
      );

      if ('content' in result && result.content !== undefined) {
        res.setHeader('Content-Type', result.contentType);
        res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
        return res.send(result.content);
      }

      return res.json(result.data);
    } catch (err) {
      next(err);
    }
  };
}
