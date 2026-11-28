import { ConflictError, NotFoundError } from '../domain/errors';
import { RequestContext } from '../domain/types';
import { BulkProductInput, IAuditRepository, IProductRepository } from '../repositories/interfaces';

export class ProductService {
  constructor(private readonly productRepo: IProductRepository, private readonly auditRepo: IAuditRepository) {}

  async list(search?: string) { return this.productRepo.findAll(search); }

  async listPaginated(search?: string, page = 1, limit = 50) {
    return this.productRepo.findPaginated(search, page, limit);
  }

  async findByBarcode(barcode: string) {
    const product = await this.productRepo.findByBarcode(barcode);
    if (!product) throw new NotFoundError('Produto não encontrado para este código de barras.');
    return product;
  }

  async create(input: { barcode: string; name: string; category: string; brand: string; unit: string; alert_days_before: number }, ctx: RequestContext) {
    const existing = await this.productRepo.findByBarcode(input.barcode);
    if (existing) throw new ConflictError('Já existe um produto cadastrado com este código de barras/SKU.', { existingProduct: existing });
    const created = await this.productRepo.create({ ...input, created_by: ctx.userId });
    await this.auditRepo.createSystemLog({ user_id: ctx.userId, user_snapshot: ctx.userName, action: 'CREATE', entity_type: 'PRODUCT', entity_id: created.id, new_data: created, ip_address: ctx.ipAddress });
    return created;
  }

  async update(id: string, input: Partial<{ name: string; category: string; brand: string; unit: string; alert_days_before: number; is_active: boolean }>, ctx: RequestContext) {
    const existing = await this.productRepo.findById(id);
    if (!existing) throw new NotFoundError('Produto não encontrado.');
    const updated = await this.productRepo.update(id, input);
    await this.auditRepo.createSystemLog({ user_id: ctx.userId, user_snapshot: ctx.userName, action: 'UPDATE', entity_type: 'PRODUCT', entity_id: id, old_data: existing, new_data: updated, ip_address: ctx.ipAddress });
    return updated;
  }

  async bulkImport(items: BulkProductInput[], mode: 'skip' | 'update', ctx: RequestContext) {
    const result = await this.productRepo.bulkUpsert(items, mode, ctx.userId);
    await this.auditRepo.createSystemLog({
      user_id: ctx.userId,
      user_snapshot: ctx.userName,
      action: 'BULK_IMPORT',
      entity_type: 'PRODUCT',
      new_data: { mode, ...result },
      ip_address: ctx.ipAddress
    });
    return result;
  }
}
