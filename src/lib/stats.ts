import type { Data, Sale } from './types';
import { addDays, startOfDay } from './format';
import { unitCost } from './store';

export const completed = (sales: Sale[]) => sales.filter((s) => s.status === 'completed');

/** Serie diaria de ingresos de los últimos `days` días (incluye hoy). */
export function dailySeries(sales: Sale[], days: number) {
  const today = startOfDay(new Date());
  return Array.from({ length: days }, (_, k) => {
    const day = addDays(today, -(days - 1 - k));
    const from = day.getTime();
    const to = addDays(day, 1).getTime();
    const list = sales.filter((s) => s.ts >= from && s.ts < to);
    return {
      name: days > 7
        ? day.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })
        : day.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' }),
      revenue: list.reduce((a, s) => a + s.amount, 0),
      orders: list.length,
    };
  });
}

/** Costo de la mercadería vendida (CMV) de un conjunto de ventas, según receta actual. */
export function cogs(sales: Sale[], d: Data): number {
  let total = 0;
  for (const s of sales) {
    for (const it of s.items) {
      const p = d.products.find((x) => x.id === it.productId) ?? d.products.find((x) => x.name === it.name);
      if (p) total += unitCost(p, d.ingredients) * it.quantity;
    }
  }
  return total;
}

export function topProducts(sales: Sale[], n = 3) {
  const m = new Map<string, number>();
  sales.forEach((s) => s.items.forEach((i) => m.set(i.name, (m.get(i.name) ?? 0) + i.quantity)));
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, n);
}
