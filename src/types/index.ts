import type { Timestamp } from 'firebase/firestore';

/** Supported Payment Methods in POS and Sales */
export type PaymentMethod = 'efectivo' | 'transferencia' | 'mercadopago' | 'pendiente';

/** Sale Status */
export type SaleStatus = 'completed' | 'pending' | 'cancelled';

/** Item in a Sale */
export interface SaleItem {
    productId?: string;
    name: string;
    price: number;
    quantity: number;
}

/** Record of a Sale in Firestore */
export interface SaleRecord {
    id: string;
    amount: number;
    items: SaleItem[];
    timestamp: Timestamp | Date | string | number | null;
    status: SaleStatus | string;
    paymentMethod?: PaymentMethod | string;
    clientId?: string;
    clientName?: string;
    account?: string;
    type?: string;
}

/** Product Catalog Item */
export interface Product {
    id: string;
    name: string;
    description: string;
    price: number;
    image: string;
    category: string;
    recipe?: { ingredientId: string; quantity: number }[];
    packagingItems?: { ingredientId: string; quantity: number }[];
    targetMargin?: number;
    recipeYield?: number;
    packagingCost?: number;
    otherExpenses?: number;
}

/** Ingredient in Inventory */
export type IngredientCategory = 'Secos' | 'Verduras' | 'Lácteos' | 'Carnes' | 'Packaging' | 'Otro';

export interface Ingredient {
    id: string;
    name: string;
    description?: string;
    cost: number;
    unit: string;
    stock: number;
    category: IngredientCategory;
}

/** Client Record */
export interface Client {
    id: string;
    name: string;
    phone?: string;
    email?: string;
    notes?: string;
    createdAt?: Timestamp | Date | null;
}

/** Order Item */
export interface OrderItem {
    name: string;
    quantity: number;
    price: number;
    productId?: string;
}

/** Order Status */
export type OrderStatus = 'pending' | 'ready' | 'delivered' | 'cancelled';

/** Order Record */
export interface Order {
    id: string;
    clientName: string;
    clientPhone: string;
    deliveryDate: Timestamp;
    items: OrderItem[];
    totalAmount: number;
    deposit: number;
    status: OrderStatus;
    notes: string;
    createdAt?: Timestamp | null;
}

/** Budget Item */
export interface BudgetItem {
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
}

/** Budget Status */
export type BudgetStatus = 'draft' | 'accepted' | 'rejected';

/** Budget Record */
export interface Budget {
    id: string;
    eventName: string;
    clientName: string;
    clientPhone: string;
    eventDate: Timestamp;
    items: BudgetItem[];
    subtotal: number;
    discount: number;
    total: number;
    notes: string;
    status: BudgetStatus;
    convertedOrderId?: string;
    createdAt?: Timestamp | null;
}

/** Expense Category */
export type ExpenseCategory = 'Ingredientes' | 'Packaging' | 'Servicios' | 'Personal' | 'Alquiler' | 'Otro';

/** Expense Record */
export interface Expense {
    id: string;
    amount: number;
    category: ExpenseCategory;
    description: string;
    date: string; // ISO "YYYY-MM-DD"
    createdAt?: Timestamp | null;
}

/** Recipe Book Item */
export interface Recipe {
    id: string;
    name: string;
    description?: string;
    image?: string;
    prepTime: number;
    cookTime: number;
    servings: number;
    category: string;
    ingredients: string[];
    packaging?: string[];
    procedure: { stepNumber: number; title: string; description: string }[];
    servicesCost?: number;
    allergenInfo?: string;
}
