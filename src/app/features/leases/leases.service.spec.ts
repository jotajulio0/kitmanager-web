import { calculateProRataPreview } from './leases.service';

describe('leases.service pro-rata preview', () => {
  it('calculates commercial 30-day pro-rata strictly in integer cents', () => {
    const midMonth = calculateProRataPreview(120000, 30000, new Date(2026, 10, 15));
    expect(midMonth).toEqual({
      days: 15,
      proRataRentCents: 60000,
      proRataCondoCents: 15000,
      totalCents: 75000,
    });

    // Day 31 clamps cleanly to 30 commercial days
    const day31 = calculateProRataPreview(120000, 30000, new Date(2026, 9, 31));
    expect(day31).toEqual({
      days: 30,
      proRataRentCents: 120000,
      proRataCondoCents: 30000,
      totalCents: 150000,
    });
  });
});
