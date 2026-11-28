import {
ConflictError, NotFoundError } from '../domain/errors'; import { RequestContext
} from '../domain/types'; import { IAuditRepository, IBatchRepository,
IProductRepository } from '../repositories/interfaces'; import { BatchService }
from './BatchService';

describe('BatchService — Regras de Controle de Validade', () => { let batchRepo:
jest.Mocked; let productRepo: jest.Mocked; let auditRepo: jest.Mocked; let
service: BatchService;

const ctx: RequestContext = { userId: 'user-1', userName: 'João Colaborador',
role: 'COLLABORATOR', ipAddress: '127.0.0.1' };

beforeEach(() => { batchRepo = { findAll: jest.fn(), findById: jest.fn(),
findByProductAndDate: jest.fn(), create: jest.fn(), update: jest.fn(),
incrementQuantity: jest.fn(), getDashboardSummary: jest.fn() }; productRepo = {
findAll: jest.fn(), findById: jest.fn(), findByBarcode: jest.fn(), create:
jest.fn(), update: jest.fn() }; auditRepo = { createPhysicalAudit: jest.fn(),
findPhysicalAudits: jest.fn(), createSystemLog: jest.fn(), findSystemLogs:
jest.fn() }; service = new BatchService(batchRepo, productRepo, auditRepo); });

it('deve bloquear criação de lote com data de vencimento duplicada para o mesmo
produto', async () => { productRepo.findById.mockResolvedValue({ id: 'prod-1',
barcode: '7891000100101', name: 'Ração Premier 15kg', category: 'Ração Seca',
brand: 'Premier', unit: 'PCT', alert_days_before: 120, is_active: true,
created_by: 'user-1', created_at: new Date(), updated_at: new Date() });

batchRepo.findByProductAndDate.mockResolvedValue({
  id: 'batch-existing',
  product_id: 'prod-1',
  expiration_date: '2026-12-20',
  quantity: 10,
  aisle_location: 'Corredor 1',
  status: 'ACTIVE',
  notes: null,
  created_by: 'user-1',
  updated_by: null,
  created_at: new Date(),
  updated_at: new Date()
});

await expect(
  service.create(
    {
      product_id: 'prod-1',
      expiration_date: '2026-12-20',
      quantity: 5,
      aisle_location: 'Corredor 1'
    },
    ctx
  )
).rejects.toThrow(ConflictError);

expect(batchRepo.create).not.toHaveBeenCalled();

});

it('deve criar novo lote e gravar log de auditoria quando não houver
duplicidade', async () => { productRepo.findById.mockResolvedValue({ id:
'prod-1', barcode: '7891000100101', name: 'Ração Premier 15kg', category: 'Ração
Seca', brand: 'Premier', unit: 'PCT', alert_days_before: 120, is_active: true,
created_by: 'user-1', created_at: new Date(), updated_at: new Date() });
batchRepo.findByProductAndDate.mockResolvedValue(null);
batchRepo.create.mockResolvedValue({ id: 'batch-new', product_id: 'prod-1',
expiration_date: '2027-01-15', quantity: 12, aisle_location: 'Corredor 1',
status: 'ACTIVE', notes: null, created_by: 'user-1', updated_by: null,
created_at: new Date(), updated_at: new Date() });

const created = await service.create(
  {
    product_id: 'prod-1',
    expiration_date: '2027-01-15',
    quantity: 12,
    aisle_location: 'Corredor 1'
  },
  ctx
);

expect(created.id).toBe('batch-new');
expect(auditRepo.createSystemLog).toHaveBeenCalledWith(
  expect.objectContaining({
    action: 'CREATE',
    entity_type: 'BATCH',
    entity_id: 'batch-new'
  })
);

});

it('deve lançar NotFoundError se o produto não existir', async () => {
productRepo.findById.mockResolvedValue(null);

await expect(
  service.create(
    {
      product_id: 'inexistente',
      expiration_date: '2027-01-15',
      quantity: 1,
      aisle_location: 'Corredor 1'
    },
    ctx
  )
).rejects.toThrow(NotFoundError);

}); }); 