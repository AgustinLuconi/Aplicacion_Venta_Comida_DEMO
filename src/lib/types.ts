export type PaymentMethod = 'efectivo' | 'transferencia' | 'mercadopago' | 'pendiente';
export type SaleStatus = 'completed' | 'pending';

export interface RecipeLine { ingredientId: string; quantity: number }

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  emoji: string;
  category: string;
  recipe: RecipeLine[];
  packagingItems: RecipeLine[];
  recipeYield: number;
  targetMargin: number;
  otherExpenses: number;
}

export type IngredientCategory = 'Secos' | 'Verduras' | 'Lácteos' | 'Carnes' | 'Packaging' | 'Otro';
export interface Ingredient {
  id: string;
  name: string;
  cost: number; // por unidad
  unit: string;
  stock: number;
  category: IngredientCategory;
  minStock: number;
}

export interface Client { id: string; name: string; phone: string; email: string; notes: string }

export interface SaleItem { productId?: string; name: string; price: number; quantity: number }
export interface Sale {
  id: string;
  amount: number;
  items: SaleItem[];
  ts: number;
  status: SaleStatus;
  paymentMethod: PaymentMethod;
  clientId?: string;
  clientName?: string;
}

export type OrderStatus = 'pending' | 'ready' | 'delivered';
export interface Order {
  id: string;
  clientName: string;
  clientPhone: string;
  deliveryDate: string; // YYYY-MM-DD
  items: SaleItem[];
  totalAmount: number;
  deposit: number;
  status: OrderStatus;
  notes: string;
  createdAt: number;
}

export type BudgetStatus = 'draft' | 'accepted' | 'rejected';
export interface Budget {
  id: string;
  eventName: string;
  clientName: string;
  clientPhone: string;
  eventDate: string;
  items: { productId: string; productName: string; quantity: number; unitPrice: number }[];
  subtotal: number;
  discount: number;
  total: number;
  notes: string;
  status: BudgetStatus;
  convertedOrderId?: string;
  createdAt: number;
}

export type ExpenseCategory = 'Ingredientes' | 'Packaging' | 'Servicios' | 'Personal' | 'Alquiler' | 'Otro';
export interface Expense { id: string; amount: number; category: ExpenseCategory; description: string; date: string; createdAt: number }

export interface Recipe {
  id: string;
  name: string;
  description: string;
  emoji: string;
  category: string;
  prepTime: number;
  cookTime: number;
  servings: number;
  ingredients: string[];
  packaging: string[];
  procedure: { title: string; description: string }[];
  allergens: string;
}

export interface ProductionLog {
  id: string;
  productId: string;
  productName: string;
  quantityProduced: number;
  quantitySold: number;
  ts: number;
}

export interface Data {
  products: Product[];
  ingredients: Ingredient[];
  clients: Client[];
  sales: Sale[];
  orders: Order[];
  budgets: Budget[];
  expenses: Expense[];
  recipes: Recipe[];
  productionLogs: ProductionLog[];
}

export const PRODUCT_CATEGORIES = ['Burgers', 'Salads', 'Beverages', 'Sides', 'Desserts'] as const;
export const CATEGORY_LABEL: Record<string, string> = {
  Todos: 'Todos',
  Burgers: 'Hamburguesas',
  Salads: 'Ensaladas',
  Beverages: 'Bebidas',
  Sides: 'Guarniciones',
  Desserts: 'Postres',
};
export const INGREDIENT_CATEGORIES: IngredientCategory[] = ['Secos', 'Verduras', 'Lácteos', 'Carnes', 'Packaging', 'Otro'];
export const UNITS = ['kg', 'g', 'L', 'ml', 'un', 'pack', 'bolsa', 'lata'];
export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['Ingredientes', 'Packaging', 'Servicios', 'Personal', 'Alquiler', 'Otro'];
export const PAYMENT_LABEL: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  mercadopago: 'MercadoPago',
  pendiente: 'Pendiente de cobro',
};
