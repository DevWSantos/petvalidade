import { NotFoundError } from '../domain/errors';
import { AuditActionTaken, BatchStatus, RequestContext } from '../domain/types';
import { IAuditRepository, IBatchRepository } from '../repositories/interfaces';

export class AuditService {
  constructor(private readonly auditRepo: IAuditRepository, private readonly batchRepo: IBatchRepository) {}

  async performPhysicalAudit(input: { batch_id: string; counted_quantity: number; action_taken: AuditActionTaken; observations?: string }, ctx: RequestContext) {
    const batch = await this.batchRepo.findById(input.batch_id);
    if (!batch) throw new NotFoundError('Lote não encontrado para auditoria.');
    let newStatus: BatchStatus | undefined;
    if (input.action_taken === 'MARKED_PROMOTION') newStatus = 'PROMOTION';
    else if (input.action_taken === 'REMOVED_EXPIRED') newStatus = 'EXPIRED_DISCARDED';

    const audit = await this.auditRepo.createPhysicalAudit({ batch_id: input.batch_id, audited_by: ctx.userId, expected_quantity: batch.quantity, counted_quantity: input.counted_quantity, action_taken: input.action_taken, observations: input.observations, new_status: newStatus });
    await this.auditRepo.createSystemLog({ user_id: ctx.userId, user_snapshot: ctx.userName, action: 'AUDIT', entity_type: 'INVENTORY_AUDIT', entity_id: audit.id, old_data: { quantity: batch.quantity, status: batch.status }, new_data: { counted_quantity: input.counted_quantity, divergence: audit.divergence, action_taken: input.action_taken }, ip_address: ctx.ipAddress });
    return audit;
  }

  async listPhysicalAudits() { return this.auditRepo.findPhysicalAudits(100); }
  async listSystemLogs() { return this.auditRepo.findSystemLogs(150); }
}
