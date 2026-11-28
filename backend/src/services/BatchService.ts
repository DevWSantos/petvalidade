import { ConflictError, NotFoundError } from '../domain/errors';
import { BatchStatus, RequestContext } from '../domain/types';
import { BatchFilter, IAuditRepository, IBatchRepository, IProductRepository } from '../repositories/interfaces';

export class BatchService {
  constructor(
    private readonly batchRepo: IBatchRepository,
    private readonly productRepo: IProductRepository,
    private readonly auditRepo: IAuditRepository
  ) {}

  async list(filter: BatchFilter) {
    return this.batchRepo.findAll(filter);
  }

  async getDashboard() {
    const [summary, urgentBatches] = await Promise.all([
      this.batchRepo.getDashboardSummary(),
      this.batchRepo.findAll({ status: 'ACTIVE' })
    ]);
    return {
      summary,
      urgentBatches: urgentBatches.filter((b) => b.urgency_level === 'EXPIRED' || b.urgency_level === 'CRITICAL').slice(0, 15)
    };
  }

  async create(
    input: {
      product_id: string;
      expiration_date: string;
      quantity: number;
      aisle_location?: string;
      notes?: string;
    },
    ctx: RequestContext
  ) {
    const product = await this.productRepo.findById(input.product_id);
    if (!product || !product.is_active) {
      throw new NotFoundError('Produto informado não existe ou está inativo.');
    }

    const duplicate = await this.batchRepo.findByProductAndDate(input.product_id, input.expiration_date);
    if (duplicate) {
      throw new ConflictError(
        `Já existe um lote cadastrado para "${product.name}" com vencimento em ${input.expiration_date}. Atualize ou some ao lote existente.`,
        { existingBatch: duplicate }
      );
    }

    const created = await this.batchRepo.create({
      ...input,
      aisle_location: input.aisle_location?.trim() || 'Não informado',
      created_by: ctx.userId
    });

    await this.auditRepo.createSystemLog({
      user_id: ctx.userId,
      user_snapshot: ctx.userName,
      action: 'CREATE',
      entity_type: 'BATCH',
      entity_id: created.id,
      new_data: created,
      ip_address: ctx.ipAddress
    });

    return created;
  }

  async update(
    id: string,
    input: {
      quantity?: number;
      aisle_location?: string;
      status?: BatchStatus;
      notes?: string | null;
    },
    ctx: RequestContext
  ) {
    const existing = await this.batchRepo.findById(id);
    if (!existing) throw new NotFoundError('Lote de validade não encontrado.');

    const updated = await this.batchRepo.update(id, {
      ...input,
      updated_by: ctx.userId
    });

    await this.auditRepo.createSystemLog({
      user_id: ctx.userId,
      user_snapshot: ctx.userName,
      action: 'UPDATE',
      entity_type: 'BATCH',
      entity_id: id,
      old_data: {
        quantity: existing.quantity,
        aisle_location: existing.aisle_location,
        status: existing.status,
        notes: existing.notes
      },
      new_data: updated,
      ip_address: ctx.ipAddress
    });

    return updated;
  }

  async incrementQuantity(id: string, addQuantity: number, ctx: RequestContext) {
    const existing = await this.batchRepo.findById(id);
    if (!existing) throw new NotFoundError('Lote não encontrado.');

    const updated = await this.batchRepo.incrementQuantity(id, addQuantity, ctx.userId);

    await this.auditRepo.createSystemLog({
      user_id: ctx.userId,
      user_snapshot: ctx.userName,
      action: 'INCREMENT_QUANTITY',
      entity_type: 'BATCH',
      entity_id: id,
      old_data: { quantity: existing.quantity },
      new_data: { added: addQuantity, new_quantity: updated?.quantity },
      ip_address: ctx.ipAddress
    });

    return updated;
  }
}
