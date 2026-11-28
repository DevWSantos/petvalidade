import {
  AuditActionTaken,
  AuditLog,
  BatchStatus,
  BatchWithProduct,
  ExpirationBatch,
  InventoryAudit,
  Product,
  User,
  UserRole
} from '../domain/types';

export interface BulkProductInput {
  barcode: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  alert_days_before: number;
}

export interface BulkImportResult {
  received: number;
  inserted: number;
  updated: number;
  skipped: number;
}

export interface PaginatedProducts {
  items: Product[];
  total: number;
  page: number;
  totalPages: number;
}

export interface MonthMetricComparison {
  current: number;
  previous: number;
  changePercent: number | null;
}

export interface ProductBreakageRankItem {
  productId: string;
  barcode: string;
  productName: string;
  brand: string;
  category: string;
  unit: string;
  currentExpiredUnits: number;
  currentDivergenceUnits: number;
  currentTotalUnits: number;
  previousTotalUnits: number;
  changePercent: number | null;
  sharePercent: number;
}

export interface ReportAnalytics {
  month: string;
  previousMonth: string;
  categories: string[];
  comparison: {
    expiringUnits: MonthMetricComparison;
    expiringBatches: MonthMetricComparison;
    registeredUnits: MonthMetricComparison;
    promotionUnits: MonthMetricComparison;
    discardedUnits: MonthMetricComparison;
    auditsCount: MonthMetricComparison;
    auditDivergenceUnits: MonthMetricComparison;
    totalBreakageUnits: MonthMetricComparison;
  };
  sixMonthTrend: Array<{
    month: string;
    label: string;
    activeUnits: number;
    promotionUnits: number;
    discardedUnits: number;
    totalUnits: number;
    totalBatches: number;
    momChangePercent: number | null;
  }>;
  byUrgency: Array<{
    urgency: 'EXPIRED' | 'CRITICAL' | 'WARNING' | 'SAFE';
    batches: number;
    units: number;
    percentOfUnits: number;
  }>;
  byCategory: Array<{
    category: string;
    batches: number;
    totalUnits: number;
    expiredUnits: number;
    criticalUnits: number;
    warningUnits: number;
    safeUnits: number;
    percentOfUnits: number;
  }>;
  byStatus: Array<{
    status: BatchStatus;
    batches: number;
    units: number;
    percentOfUnits: number;
  }>;
  byLocation: Array<{
    location: string;
    batches: number;
    totalUnits: number;
    urgentUnits: number;
  }>;
  breakageRanking: ProductBreakageRankItem[];
}

export interface IUserRepository {
  findByEmailOrCode(identifier: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  findAll(): Promise<User[]>;
  create(data: { name: string; email: string; registration_code: string; password_hash: string; role: UserRole }): Promise<User>;
  update(id: string, data: Partial<Pick<User, 'name' | 'role' | 'is_active'>>): Promise<User | null>;
  recordLgpdConsent(id: string): Promise<void>;
}

export interface IProductRepository {
  findAll(search?: string): Promise<Product[]>;
  findPaginated(search?: string, page?: number, limit?: number): Promise<PaginatedProducts>;
  findById(id: string): Promise<Product | null>;
  findByBarcode(barcode: string): Promise<Product | null>;
  create(data: { barcode: string; name: string; category: string; brand: string; unit: string; alert_days_before: number; created_by: string }): Promise<Product>;
  update(id: string, data: Partial<Pick<Product, 'name' | 'category' | 'brand' | 'unit' | 'alert_days_before' | 'is_active'>>): Promise<Product | null>;
  bulkUpsert(items: BulkProductInput[], mode: 'skip' | 'update', createdBy: string): Promise<BulkImportResult>;
}

export interface BatchFilter {
  urgency?: string;
  status?: BatchStatus;
  search?: string;
  category?: string;
  startDate?: string;
  endDate?: string;
}

export interface IBatchRepository {
  findAll(filter: BatchFilter): Promise<BatchWithProduct[]>;
  findById(id: string): Promise<BatchWithProduct | null>;
  findByProductAndDate(productId: string, expirationDate: string): Promise<ExpirationBatch | null>;
  create(data: { product_id: string; expiration_date: string; quantity: number; aisle_location?: string; notes?: string; created_by: string }): Promise<ExpirationBatch>;
  update(id: string, data: { quantity?: number; aisle_location?: string; status?: BatchStatus; notes?: string | null; updated_by: string }): Promise<ExpirationBatch | null>;
  incrementQuantity(id: string, addQuantity: number, updatedBy: string): Promise<ExpirationBatch | null>;
  getDashboardSummary(): Promise<{ expired: number; critical: number; warning: number; safe: number; totalUnits: number }>;
  getAnalytics(month: string, category?: string): Promise<ReportAnalytics>;
}

export interface IAuditRepository {
  createPhysicalAudit(data: { batch_id: string; audited_by: string; expected_quantity: number; counted_quantity: number; action_taken: AuditActionTaken; observations?: string; new_status?: BatchStatus }): Promise<InventoryAudit>;
  findPhysicalAudits(limit?: number): Promise<InventoryAudit[]>;
  createSystemLog(data: { user_id: string | null; user_snapshot: string; action: string; entity_type: string; entity_id?: string | null; old_data?: unknown; new_data?: unknown; ip_address?: string }): Promise<void>;
  findSystemLogs(limit?: number): Promise<AuditLog[]>;
}
