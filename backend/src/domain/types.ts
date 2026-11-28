export type UserRole = 'ADMIN' | 'LEADER' | 'COLLABORATOR';
export type BatchStatus = 'ACTIVE' | 'PROMOTION' | 'REMOVED' | 'EXPIRED_DISCARDED';
export type UrgencyLevel = 'EXPIRED' | 'CRITICAL' | 'WARNING' | 'SAFE';
export type AuditActionTaken = 'CONFIRMED' | 'ADJUSTED' | 'MARKED_PROMOTION' | 'REMOVED_EXPIRED';

export interface User {
  id: string;
  name: string;
  email: string;
  registration_code: string;
  password_hash?: string;
  role: UserRole;
  is_active: boolean;
  lgpd_consent_at: Date | null;
  created_at: Date;
  updated_at: Date;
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
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ExpirationBatch {
  id: string;
  product_id: string;
  expiration_date: string;
  quantity: number;
  aisle_location: string;
  status: BatchStatus;
  notes: string | null;
  created_by: string;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface BatchWithProduct extends ExpirationBatch {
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

export interface InventoryAudit {
  id: string;
  batch_id: string;
  audited_by: string;
  expected_quantity: number;
  counted_quantity: number;
  divergence: number;
  action_taken: AuditActionTaken;
  observations: string | null;
  audited_at: Date;
  audited_by_name?: string;
  product_name?: string;
  barcode?: string;
  expiration_date?: string;
}

export interface AuditLog {
  id: string;
  user_id: string | null;
  user_snapshot: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: Date;
}

export interface RequestContext {
  userId: string;
  userName: string;
  role: UserRole;
  ipAddress: string;
}
