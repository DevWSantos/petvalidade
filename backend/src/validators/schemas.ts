import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().min(2, 'Informe e-mail ou matrícula'),
  password: z.string().min(4, 'Informe a senha')
});

export const createUserSchema = z.object({
  name: z.string().min(3, 'Nome deve ter ao menos 3 caracteres').max(120),
  email: z.string().email('E-mail inválido'),
  registration_code: z.string().min(2).max(30),
  password: z.string().min(6, 'Senha deve ter ao menos 6 caracteres'),
  role: z.enum(['ADMIN', 'LEADER', 'COLLABORATOR'])
});

export const updateUserSchema = z.object({
  name: z.string().min(3).max(120).optional(),
  role: z.enum(['ADMIN', 'LEADER', 'COLLABORATOR']).optional(),
  is_active: z.boolean().optional()
});

export const createProductSchema = z.object({
  barcode: z.string().min(3, 'Código de barras/SKU obrigatório').max(50),
  name: z.string().min(2, 'Nome obrigatório').max(180),
  category: z.string().min(2).max(80),
  brand: z.string().min(2).max(80),
  unit: z.string().min(1).max(20).default('UN'),
  alert_days_before: z.coerce.number().int().min(1).max(365).default(120)
});

export const updateProductSchema = createProductSchema.partial().extend({
  is_active: z.boolean().optional()
});

export const bulkImportProductsSchema = z.object({
  mode: z.enum(['skip', 'update']).default('update'),
  items: z
    .array(
      z.object({
        barcode: z.string().trim().min(1).max(50),
        name: z.string().trim().min(1).max(180),
        category: z.string().trim().min(1).max(80).default('Geral'),
        brand: z.string().trim().min(1).max(80).default('Sem Marca'),
        unit: z.string().trim().min(1).max(20).default('UN'),
        alert_days_before: z.coerce.number().int().min(1).max(365).default(120)
      })
    )
    .min(1, 'Envie ao menos 1 produto para importação.')
    .max(5000, 'Envie no máximo 5.000 itens por lote.')
});

export const createBatchSchema = z.object({
  product_id: z.string().uuid('ID de produto inválido'),
  expiration_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD'),
  quantity: z.coerce.number().int().min(1, 'Quantidade inicial deve ser maior que zero'),
  aisle_location: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : 'Não informado')),
  notes: z.string().max(500).optional()
});

export const updateBatchSchema = z.object({
  quantity: z.coerce.number().int().min(0).optional(),
  aisle_location: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((val) => (val === undefined ? undefined : val.length > 0 ? val : 'Não informado')),
  status: z.enum(['ACTIVE', 'PROMOTION', 'REMOVED', 'EXPIRED_DISCARDED']).optional(),
  notes: z.string().max(500).nullable().optional()
});

export const incrementBatchSchema = z.object({
  add_quantity: z.coerce.number().int().min(1, 'Quantidade adicionada deve ser positiva')
});

export const createAuditSchema = z.object({
  batch_id: z.string().uuid('ID do lote inválido'),
  counted_quantity: z.coerce.number().int().min(0, 'Contagem não pode ser negativa'),
  action_taken: z.enum(['CONFIRMED', 'ADJUSTED', 'MARKED_PROMOTION', 'REMOVED_EXPIRED']),
  observations: z.string().max(500).optional()
});
