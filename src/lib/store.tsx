import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type {
  Budget, BudgetStatus, Client, Data, Expense, Ingredient, Order, OrderStatus, PaymentMethod,
  Product, Recipe, Sale, SaleItem,
} from './types';
import { buildSeed } from './seed';
import { r2, uid } from './format';

/**
 * Store en memoria. Reemplaza a la base de datos: todo vive en el estado de React
 * y se pierde al recargar la página (a propósito: es una demo).
 */

// ───────── Reglas de negocio (funciones puras, fáciles de testear) ─────────

/** Costo de un producto por unidad: (ingredientes + packaging) / rendimiento + gastos extra. */
export function unitCost(p: Product, ingredients: Ingredient[]): number {
  const price = (id: string) => ingredients.find((i) => i.id === id)?.cost ?? 0;
  const batch =
    p.recipe.reduce((s, l) => s + price(l.ingredientId) * l.quantity, 0) +
    p.packagingItems.reduce((s, l) => s + price(l.ingredientId) * l.quantity, 0);
  return batch / Math.max(1, p.recipeYield) + p.otherExpenses;
}

/** Precio sugerido para lograr un margen sobre el precio de venta: costo / (1 − margen). */
export function targetPrice(cost: number, marginPct: number): number {
  return marginPct >= 100 ? 0 : cost / (1 - marginPct / 100);
}

/** Cantidad de cada ingrediente que consume vender/producir `qty` unidades de un producto. */
export function consumption(p: Product, qty: number): { ingredientId: string; amount: number }[] {
  const y = Math.max(1, p.recipeYield);
  return [...p.recipe, ...p.packagingItems].map((l) => ({ ingredientId: l.ingredientId, amount: (l.quantity / y) * qty }));
}

function deduct(ingredients: Ingredient[], uses: { ingredientId: string; amount: number }[]): Ingredient[] {
  const map = new Map<string, number>();
  uses.forEach((u) => map.set(u.ingredientId, (map.get(u.ingredientId) ?? 0) + u.amount));
  return ingredients.map((i) => (map.has(i.id) ? { ...i, stock: r2(Math.max(0, i.stock - map.get(i.id)!)) } : i));
}

// ───────── Contexto ─────────

type NewSaleInput = { items: SaleItem[]; paymentMethod: PaymentMethod; client?: Client };

interface Store {
  data: Data;
  resetDemo: () => void;
  addSale: (i: NewSaleInput) => void;
  confirmPayment: (saleId: string, method: Exclude<PaymentMethod, 'pendiente'>) => void;
  saveProduct: (p: Omit<Product, 'id'> & { id?: string }) => void;
  patchProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  saveIngredient: (i: Omit<Ingredient, 'id'> & { id?: string }) => void;
  deleteIngredient: (id: string) => void;
  saveClient: (c: Omit<Client, 'id'> & { id?: string }) => string;
  deleteClient: (id: string) => void;
  addOrder: (o: Omit<Order, 'id' | 'status' | 'createdAt'>) => void;
  setOrderStatus: (id: string, s: OrderStatus) => void;
  addBudget: (b: Omit<Budget, 'id' | 'status' | 'createdAt'>) => void;
  setBudgetStatus: (id: string, s: BudgetStatus) => void;
  deleteBudget: (id: string) => void;
  convertBudget: (id: string) => void;
  addExpense: (e: Omit<Expense, 'id' | 'createdAt'>, stockUpdates: { id: string; qty: number }[]) => void;
  deleteExpense: (id: string) => void;
  produce: (productId: string, qty: number, sold: number) => void;
  saveRecipe: (r: Omit<Recipe, 'id'> & { id?: string }) => string;
  deleteRecipe: (id: string) => void;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore fuera de <StoreProvider>');
  return s;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(() => buildSeed());
  const up = useCallback((fn: (d: Data) => Partial<Data>) => setData((d) => ({ ...d, ...fn(d) })), []);

  const store = useMemo<Store>(() => ({
    data,
    resetDemo: () => setData(buildSeed()),

    addSale: ({ items, paymentMethod, client }) =>
      up((d) => {
        const pending = paymentMethod === 'pendiente';
        const sale: Sale = {
          id: uid('s'),
          amount: items.reduce((s, i) => s + i.price * i.quantity, 0),
          items,
          ts: Date.now(),
          status: pending ? 'pending' : 'completed',
          paymentMethod,
          ...(client && { clientId: client.id, clientName: client.name }),
        };
        // Regla: toda venta descuenta del stock los insumos de la receta (y el packaging)
        const uses = items.flatMap((it) => {
          const p = d.products.find((x) => x.id === it.productId);
          return p ? consumption(p, it.quantity) : [];
        });
        return { sales: [...d.sales, sale], ingredients: deduct(d.ingredients, uses) };
      }),

    confirmPayment: (saleId, method) =>
      up((d) => ({ sales: d.sales.map((s) => (s.id === saleId ? { ...s, status: 'completed', paymentMethod: method } : s)) })),

    saveProduct: (p) =>
      up((d) => ({
        products: p.id
          ? d.products.map((x) => (x.id === p.id ? { ...x, ...p, id: x.id } : x))
          : [...d.products, { ...p, id: uid('p') }],
      })),
    patchProduct: (id, patch) => up((d) => ({ products: d.products.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
    deleteProduct: (id) => up((d) => ({ products: d.products.filter((x) => x.id !== id) })),

    saveIngredient: (i) =>
      up((d) => ({
        ingredients: i.id
          ? d.ingredients.map((x) => (x.id === i.id ? { ...x, ...i, id: x.id } : x))
          : [...d.ingredients, { ...i, id: uid('i') }],
      })),
    deleteIngredient: (id) => up((d) => ({ ingredients: d.ingredients.filter((x) => x.id !== id) })),

    saveClient: (c) => {
      const id = c.id ?? uid('c');
      up((d) => ({
        clients: c.id ? d.clients.map((x) => (x.id === c.id ? { ...x, ...c, id } : x)) : [...d.clients, { ...c, id }],
      }));
      return id;
    },
    deleteClient: (id) => up((d) => ({ clients: d.clients.filter((x) => x.id !== id) })),

    addOrder: (o) => up((d) => ({ orders: [...d.orders, { ...o, id: uid('o'), status: 'pending', createdAt: Date.now() }] })),
    setOrderStatus: (id, s) => up((d) => ({ orders: d.orders.map((o) => (o.id === id ? { ...o, status: s } : o)) })),

    addBudget: (b) => up((d) => ({ budgets: [{ ...b, id: uid('b'), status: 'draft', createdAt: Date.now() }, ...d.budgets] })),
    setBudgetStatus: (id, s) => up((d) => ({ budgets: d.budgets.map((b) => (b.id === id ? { ...b, status: s } : b)) })),
    deleteBudget: (id) => up((d) => ({ budgets: d.budgets.filter((b) => b.id !== id) })),
    // Regla: un presupuesto aceptado se convierte en un pedido pendiente y queda vinculado.
    convertBudget: (id) =>
      up((d) => {
        const b = d.budgets.find((x) => x.id === id);
        if (!b || b.convertedOrderId) return {};
        const order: Order = {
          id: uid('o'),
          clientName: b.clientName,
          clientPhone: b.clientPhone,
          deliveryDate: b.eventDate,
          items: b.items.map((i) => ({ productId: i.productId, name: i.productName, price: i.unitPrice, quantity: i.quantity })),
          totalAmount: b.total,
          deposit: 0,
          status: 'pending',
          notes: `Presupuesto: ${b.eventName}${b.notes ? ` — ${b.notes}` : ''}`,
          createdAt: Date.now(),
        };
        return {
          orders: [...d.orders, order],
          budgets: d.budgets.map((x) => (x.id === id ? { ...x, status: 'accepted', convertedOrderId: order.id } : x)),
        };
      }),

    // Regla: un gasto de Ingredientes/Packaging puede sumar stock a los insumos vinculados.
    addExpense: (e, stockUpdates) =>
      up((d) => ({
        expenses: [{ ...e, id: uid('e'), createdAt: Date.now() }, ...d.expenses],
        ingredients: d.ingredients.map((i) => {
          const add = stockUpdates.filter((u) => u.id === i.id).reduce((s, u) => s + u.qty, 0);
          return add > 0 ? { ...i, stock: r2(i.stock + add) } : i;
        }),
      })),
    deleteExpense: (id) => up((d) => ({ expenses: d.expenses.filter((e) => e.id !== id) })),

    produce: (productId, qty, sold) =>
      up((d) => {
        const p = d.products.find((x) => x.id === productId);
        if (!p) return {};
        const out: Partial<Data> = {
          ingredients: deduct(d.ingredients, consumption(p, qty)),
          productionLogs: [
            { id: uid('l'), productId, productName: p.name, quantityProduced: qty, quantitySold: sold, ts: Date.now() },
            ...d.productionLogs,
          ],
        };
        if (sold > 0 && p.price > 0) {
          out.sales = [
            ...d.sales,
            {
              id: uid('s'), amount: sold * p.price, ts: Date.now(), status: 'completed', paymentMethod: 'efectivo',
              items: [{ productId: p.id, name: p.name, price: p.price, quantity: sold }],
            },
          ];
        }
        return out;
      }),

    saveRecipe: (r) => {
      const id = r.id ?? uid('r');
      up((d) => ({
        recipes: r.id ? d.recipes.map((x) => (x.id === r.id ? { ...x, ...r, id } : x)) : [...d.recipes, { ...r, id }],
      }));
      return id;
    },
    deleteRecipe: (id) => up((d) => ({ recipes: d.recipes.filter((r) => r.id !== id) })),
  }), [data, up]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
