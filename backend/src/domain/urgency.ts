import { UrgencyLevel } from './types';

export function classifyExpirationUrgency(daysRemaining: number): UrgencyLevel {
  if (daysRemaining < 0) return 'EXPIRED';
  if (daysRemaining <= 30) return 'CRITICAL';
  if (daysRemaining <= 120) return 'WARNING';
  return 'SAFE';
}
