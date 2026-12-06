import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EconomicIndicesService } from './economic-indices.service';
import { ReportsService, reportCategoryLabel, reportPaymentMethodLabel } from './reports.service';

describe('ReportsService & EconomicIndicesService', () => {
  let reportsService: ReportsService;
  let indicesService: EconomicIndicesService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    reportsService = TestBed.inject(ReportsService);
    indicesService = TestBed.inject(EconomicIndicesService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('calls cashflow, profitability, delinquency, statement, and tax-summary JSON & Blob endpoints', () => {
    reportsService.getCashflow('2026-01', '2026-12', 'prop-1').subscribe();
    const cfReq = httpTesting.expectOne((r) => r.url === '/api/v1/reports/cashflow');
    expect(cfReq.request.params.get('from')).toBe('2026-01');
    expect(cfReq.request.params.get('to')).toBe('2026-12');
    expect(cfReq.request.params.get('property_id')).toBe('prop-1');
    cfReq.flush({});

    reportsService.getProfitability('2026-01', '2026-06').subscribe();
    const profReq = httpTesting.expectOne((r) => r.url === '/api/v1/reports/profitability');
    expect(profReq.request.params.get('property_id')).toBeNull();
    profReq.flush({});

    reportsService.getDelinquency('prop-2').subscribe();
    const delinqReq = httpTesting.expectOne((r) => r.url === '/api/v1/reports/delinquency');
    expect(delinqReq.request.params.get('property_id')).toBe('prop-2');
    delinqReq.flush({});

    reportsService.downloadFinancialStatement('2026-01', '2026-06', 'pdf', 'prop-1').subscribe();
    const fsPdfReq = httpTesting.expectOne((r) => r.url === '/api/v1/reports/financial-statement');
    expect(fsPdfReq.request.params.get('format')).toBe('pdf');
    expect(fsPdfReq.request.responseType).toBe('blob');
    fsPdfReq.flush(new Blob(['%PDF'], { type: 'application/pdf' }));

    reportsService.downloadTaxSummary(2026, 'csv').subscribe();
    const taxCsvReq = httpTesting.expectOne((r) => r.url === '/api/v1/reports/tax-summary');
    expect(taxCsvReq.request.params.get('year')).toBe('2026');
    expect(taxCsvReq.request.params.get('format')).toBe('csv');
    expect(taxCsvReq.request.responseType).toBe('blob');
    taxCsvReq.flush(new Blob(['col1,col2'], { type: 'text/csv' }));
  });

  it('calls GET /economic-indices and POST /economic-indices/sync with months param', () => {
    indicesService.listIndices('IGPM', 24).subscribe();
    const listReq = httpTesting.expectOne((r) => r.url === '/api/v1/economic-indices');
    expect(listReq.request.params.get('index')).toBe('IGPM');
    expect(listReq.request.params.get('months')).toBe('24');
    listReq.flush({});

    indicesService.syncIndices(24).subscribe();
    const syncReq = httpTesting.expectOne((r) => r.url === '/api/v1/economic-indices/sync');
    expect(syncReq.request.method).toBe('POST');
    expect(syncReq.request.params.get('months')).toBe('24');
    syncReq.flush({});
  });

  it('maps report categories and payment methods to natural pt-BR', () => {
    expect(reportCategoryLabel('MAINTENANCE')).toBe('Manutenção');
    expect(reportCategoryLabel('RENT')).toBe('Aluguel');
    expect(reportPaymentMethodLabel('PIX')).toBe('Pix');
    expect(reportPaymentMethodLabel('BOLETO')).toBe('Boleto');
  });
});
