import { NextFunction, Request, Response } from 'express';
import { ProductService } from '../services/ProductService';
import { bulkImportProductsSchema, createProductSchema, updateProductSchema } from '../validators/schemas';

export class ProductController {
  constructor(private readonly productService: ProductService) {}

  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      if (req.query.page !== undefined) {
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 50;
        return res.json(await this.productService.listPaginated(search, page, limit));
      }
      return res.json(await this.productService.list(search));
    } catch (err) {
      next(err);
    }
  };

  findByBarcode = async (req: Request, res: Response, next: NextFunction) => { try { res.json(await this.productService.findByBarcode(req.params.code)); } catch (err) { next(err); } };
  create = async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(await this.productService.create(createProductSchema.parse(req.body), req.ctx!)); } catch (err) { next(err); } };
  update = async (req: Request, res: Response, next: NextFunction) => { try { res.json(await this.productService.update(req.params.id, updateProductSchema.parse(req.body), req.ctx!)); } catch (err) { next(err); } };
  bulkImport = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = bulkImportProductsSchema.parse(req.body);
      const result = await this.productService.bulkImport(body.items, body.mode, req.ctx!);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
