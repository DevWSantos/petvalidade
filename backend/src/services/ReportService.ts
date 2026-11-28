import { BatchWithProduct, RequestContext } from '../domain/types';
import { BatchFilter, IAuditRepository, IBatchRepository } from '../repositories/interfaces';

export class ReportService {
  constructor(
    private readonly batchRepo: IBatchRepository,
    private readonly auditRepo: IAuditRepository
  ) {}

  async getAnalytics(month: string, category: string | undefined, ctx: RequestContext) {
    const analytics = await this.batchRepo.getAnalytics(month, category);
    await this.auditRepo.createSystemLog({
      user_id: ctx.userId,
      user_snapshot: ctx.userName,
      action: 'VIEW_ANALYTICS_REPORT',
      entity_type: 'REPORT',
      new_data: { month, category: category || 'ALL' },
      ip_address: ctx.ipAddress
    });
    return analytics;
  }

  async generateExpirationReport(filter: BatchFilter, format: 'json' | 'csv', ctx: RequestContext) {
    const rows = await this.batchRepo.findAll(filter);

    await this.auditRepo.createSystemLog({
      user_id: ctx.userId,
      user_snapshot: ctx.userName,
      action: 'EXPORT_REPORT',
      entity_type: 'REPORT',
      new_data: { filter, format, totalRows: rows.length },
      ip_address: ctx.ipAddress
    });

    if (format === 'csv') {
      return {
        contentType: 'text/csv; charset=utf-8',
        filename: `relatorio-validade-${new Date().toISOString().slice(0, 10)}.csv`,
        content: this.toCsv(rows)
      };
    }

    return {
      contentType: 'application/json',
      data: {
        generatedAt: new Date().toISOString(),
        generatedBy: ctx.userName,
        totalRecords: rows.length,
        totalUnits: rows.reduce((acc, item) => acc + item.quantity, 0),
        items: rows
      }
    };
  }

  private toCsv(rows: BatchWithProduct[]): string {
    const header = [
      'Codigo_Barras',
      'Produto',
      'Marca',
      'Categoria',
      'Data_Validade',
      'Dias_Restantes',
      'Urgencia',
      'Quantidade',
      'Unidade',
      'Localizacao',
      'Status'
    ].join(';');

    const escapeCsv = (val: string | number | null) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lines = rows.map((r) =>
      [
        escapeCsv(r.barcode),
        escapeCsv(r.product_name),
        escapeCsv(r.brand),
        escapeCsv(r.category),
        escapeCsv(r.expiration_date),
        escapeCsv(r.days_remaining),
        escapeCsv(r.urgency_level),
        escapeCsv(r.quantity),
        escapeCsv(r.unit),
        escapeCsv(r.aisle_location),
        escapeCsv(r.status)
      ].join(';')
    );

    return '\uFEFF' + [header, ...lines].join('\n');
  }
}
