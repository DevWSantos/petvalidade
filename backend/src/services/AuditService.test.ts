import { AuditService } from
'./AuditService'; import { IAuditRepository, IBatchRepository } from
'../repositories/interfaces'; import { RequestContext } from '../domain/types';

describe('AuditService — Conferência de Gôndola', () => { const ctx:
RequestContext = { userId: 'leader-1', userName: 'Mariana Líder', role:
'LEADER', ipAddress: '10.0.0.5' };

it('deve marcar lote como EXPIRED_DISCARDED ao registrar remoção por
vencimento', async () => { const batchRepo = { findById:
jest.fn().mockResolvedValue({ id: 'batch-1', quantity: 6, status: 'ACTIVE' }) }
as unknown as jest.Mocked;

const auditRepo = {
  createPhysicalAudit: jest.fn().mockResolvedValue({
    id: 'audit-1',
    divergence: -6
  }),
  createSystemLog: jest.fn()
} as unknown as jest.Mocked<IAuditRepository>;

const service = new AuditService(auditRepo, batchRepo);
await service.performPhysicalAudit(
  {
    batch_id: 'batch-1',
    counted_quantity: 0,
    action_taken: 'REMOVED_EXPIRED',
    observations: 'Retirado da gôndola 2'
  },
  ctx
);

expect(auditRepo.createPhysicalAudit).toHaveBeenCalledWith(
  expect.objectContaining({
    expected_quantity: 6,
    counted_quantity: 0,
    new_status: 'EXPIRED_DISCARDED'
  })
);
expect(auditRepo.createSystemLog).toHaveBeenCalled();

}); }); 