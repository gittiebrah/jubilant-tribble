const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function money(n: number): string {
  return usd.format(n);
}

export function money0(n: number): string {
  return usd0.format(n);
}

/** $1.2B, $640M style. */
export function bigMoney(n: number): string {
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(0)}M`;
  return money0(n);
}

export function pct(n: number, digits = 2): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${Math.abs(n * 100).toFixed(digits)}%`;
}

export function signedMoney(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}${usd.format(Math.abs(n))}`;
}

export function dir(n: number): 'up' | 'down' | 'flat' {
  if (n > 1e-9) return 'up';
  if (n < -1e-9) return 'down';
  return 'flat';
}
