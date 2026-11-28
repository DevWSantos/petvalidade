export type UserRole = 'ADMIN' | 'LEADER' | 'COLLABORATOR';
export type BatchStatus = 'ACTIVE' | 'PROMOTION' | 'REMOVED' | 'EXPIRED_DISCARDED';
export type UrgencyLevel = 'EXPIRED' | 'CRITICAL' | 'WARNING' | 'SAFE';

export interface User {
  id: string;
  name: string;
  email: string;
  registration_code: string;
  role: UserRole;
  is_active?: boolean;
  lgpd_consent_at?: string | null;
}

export interface Product {
  id: string;
  barcode: string;
  name: string;
  category: string;
  brand: string;
  unit: string;
  alert_days_before: number;
  is_active: boolean;
}

export interface Batch {
  id: string;
  product_id: string;
  expiration_date: string;
  quantity: number;
  aisle_location: string;
  status: BatchStatus;
  notes: string | null;
  product_name: string;
  barcode: string;
  category: string;
  brand: string;
  unit: string;
  alert_days_before: number;
  days_remaining: number;
  urgency_level: UrgencyLevel;
  created_by_name?: string;
}

export interface DashboardData {
  summary: {
    expired: number;
    critical: number;
    warning: number;
    safe: number;
    totalUnits: number;
  };
  urgentBatches: Batch[];
}

export interface InventoryAudit {
  id: string;
  batch_id: string;
  expected_quantity: number;
  counted_quantity: number;
  divergence: number;
  action_taken: string;
  observations: string | null;
  audited_at: string;
  audited_by_name: string;
  product_name: string;
  barcode: string;
  expiration_date: string;
}

export interface SystemAuditLog {
  id: string;
  user_snapshot: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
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
    urgency: UrgencyLevel;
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
