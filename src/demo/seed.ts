import { Timestamp, loadCollections } from './firestore';
import { DEMO_UID } from './auth';
import type { Budget, Client, Expense, Ingredient, Order, Product, Recipe, SaleItem, SaleRecord } from '../types';

const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Foto de producto: la demo no usa imágenes reales, se dibuja un emoji sobre un fondo cálido. */
const emojiImage = (e: string) =>
    'data:image/svg+xml,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde5d6"/><stop offset="1" stop-color="#fbd0a8"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><text x="100" y="128" font-size="96" text-anchor="middle">${e}</text></svg>`,
    );

/** PRNG determinista para que la demo siempre arranque con la misma "historia". */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Carga el negocio ficticio (relativo a la fecha de hoy) como si fuera la base de datos del usuario demo. */
export function seedDemoData() {
  const now = new Date();
  const rand = rng(2026);

  const ing = (id: string, name: string, category: Ingredient['category'], unit: string, cost: number, stock: number, _minStock: number): Ingredient =>
    ({ id, name, category, unit, cost, stock });

  const ingredients: Ingredient[] = [
    ing('i_carne', 'Carne molida especial', 'Carnes', 'kg', 9200, 14, 5),
    ing('i_pollo', 'Pechuga de pollo', 'Carnes', 'kg', 6800, 6, 4),
    ing('i_bacon', 'Panceta ahumada', 'Carnes', 'kg', 11500, 2.2, 2),
    ing('i_pan', 'Pan de hamburguesa', 'Secos', 'un', 380, 60, 30),
    ing('i_harina', 'Harina 000', 'Secos', 'kg', 1100, 18, 6),
    ing('i_azucar', 'Azúcar', 'Secos', 'kg', 1300, 9, 3),
    ing('i_cacao', 'Cacao amargo', 'Secos', 'kg', 9800, 1.4, 1),
    ing('i_papa', 'Papa', 'Verduras', 'kg', 1400, 25, 10),
    ing('i_lechuga', 'Lechuga', 'Verduras', 'un', 900, 5, 6),
    ing('i_tomate', 'Tomate', 'Verduras', 'kg', 2400, 6, 3),
    ing('i_cebolla', 'Cebolla', 'Verduras', 'kg', 1200, 8, 3),
    ing('i_palta', 'Palta', 'Verduras', 'un', 1500, 12, 6),
    ing('i_cheddar', 'Queso cheddar (feta)', 'Lácteos', 'un', 260, 90, 40),
    ing('i_mozza', 'Queso mozzarella', 'Lácteos', 'kg', 7800, 3, 2),
    ing('i_manteca', 'Manteca', 'Lácteos', 'kg', 8900, 2.5, 1),
    ing('i_huevo', 'Huevos', 'Otro', 'un', 220, 48, 24),
    ing('i_gaseosa', 'Gaseosa 500 ml', 'Otro', 'un', 900, 36, 24),
    ing('i_limon', 'Limón', 'Verduras', 'kg', 2100, 3, 2),
    ing('i_caja', 'Caja para hamburguesa', 'Packaging', 'un', 210, 120, 50),
    ing('i_bolsa', 'Bolsa de papel', 'Packaging', 'un', 90, 150, 60),
    ing('i_vaso', 'Vaso descartable', 'Packaging', 'un', 70, 18, 40),
  ];

  const prod = (
    id: string, name: string, category: string, emoji: string, price: number, description: string,
    recipe: [string, number][], packaging: [string, number][] = [], recipeYield = 1, targetMargin = 55, otherExpenses = 0,
  ): Product => ({
    id, name, category, image: emojiImage(emoji), price, description,
    recipe: recipe.map(([ingredientId, quantity]) => ({ ingredientId, quantity })),
    packagingItems: packaging.map(([ingredientId, quantity]) => ({ ingredientId, quantity })),
    recipeYield, targetMargin, otherExpenses,
  });

  const products: Product[] = [
    prod('p_clasica', 'Clásica', 'Burgers', '🍔', 7800, 'Carne 150 g, cheddar, lechuga, tomate y salsa de la casa.',
      [['i_carne', 0.15], ['i_pan', 1], ['i_cheddar', 1], ['i_lechuga', 0.1], ['i_tomate', 0.04]], [['i_caja', 1]], 1, 55, 150),
    prod('p_doble', 'Doble Cheddar', 'Burgers', '🍔', 10200, 'Doble carne, doble cheddar y cebolla caramelizada.',
      [['i_carne', 0.3], ['i_pan', 1], ['i_cheddar', 2], ['i_cebolla', 0.05]], [['i_caja', 1]], 1, 55, 150),
    prod('p_bacon', 'Bacon Smash', 'Burgers', '🥓', 10900, 'Smash de carne con panceta crocante y cheddar.',
      [['i_carne', 0.18], ['i_pan', 1], ['i_cheddar', 1], ['i_bacon', 0.04]], [['i_caja', 1]], 1, 55, 150),
    prod('p_crispy', 'Crispy Chicken', 'Burgers', '🍗', 9400, 'Pollo rebozado, lechuga y mayonesa suave.',
      [['i_pollo', 0.16], ['i_pan', 1], ['i_lechuga', 0.08], ['i_harina', 0.03], ['i_huevo', 0.5]], [['i_caja', 1]], 1, 55, 150),
    prod('p_veggie', 'Veggie Palta', 'Burgers', '🥑', 9100, 'Medallón de legumbres, palta y tomate.',
      [['i_pan', 1], ['i_palta', 0.5], ['i_tomate', 0.05], ['i_lechuga', 0.08], ['i_harina', 0.05]], [['i_caja', 1]], 1, 55, 150),
    prod('p_cesar', 'Ensalada César', 'Salads', '🥗', 7200, 'Lechuga, pollo grillado, crutones y parmesano.',
      [['i_lechuga', 0.5], ['i_pollo', 0.1], ['i_pan', 0.5], ['i_huevo', 0.5]], [['i_bolsa', 1]], 1, 60, 100),
    prod('p_caprese', 'Ensalada Caprese', 'Salads', '🍅', 6800, 'Tomate, mozzarella y albahaca fresca.',
      [['i_tomate', 0.2], ['i_mozza', 0.1]], [['i_bolsa', 1]], 1, 60, 100),
    prod('p_papas', 'Papas rústicas', 'Sides', '🍟', 4200, 'Porción generosa con piel y especias.',
      [['i_papa', 1.2], ['i_manteca', 0.02]], [['i_bolsa', 4]], 4, 65, 80),
    prod('p_aros', 'Aros de cebolla', 'Sides', '🧅', 4600, 'Rebozado crocante, 8 unidades.',
      [['i_cebolla', 0.8], ['i_harina', 0.3], ['i_huevo', 3]], [['i_bolsa', 4]], 4, 65, 80),
    prod('p_cola', 'Gaseosa 500 ml', 'Beverages', '🥤', 2400, 'Línea cola, bien fría.', [['i_gaseosa', 1]], [], 1, 40, 0),
    prod('p_limonada', 'Limonada casera', 'Beverages', '🍋', 3100, 'Limón, menta y jengibre.',
      [['i_limon', 0.4], ['i_azucar', 0.1]], [['i_vaso', 4]], 4, 70, 40),
    prod('p_brownie', 'Brownie con helado', 'Desserts', '🍫', 5400, 'Brownie tibio con bocha de crema americana.',
      [['i_cacao', 0.12], ['i_harina', 0.25], ['i_azucar', 0.3], ['i_manteca', 0.2], ['i_huevo', 6]], [['i_caja', 6]], 12, 65, 120),
  ];

  const clients: Client[] = [
    { id: 'c_1', name: 'Lucía Fernández', phone: '+54 9 11 5555-0101', email: 'lucia@ejemplo.com', notes: 'Prefiere sin cebolla.' },
    { id: 'c_2', name: 'Martín Gómez', phone: '+54 9 11 5555-0102', email: 'martin@ejemplo.com', notes: 'Pedidos grandes para la oficina.' },
    { id: 'c_3', name: 'Sofía Ramírez', phone: '+54 9 11 5555-0103', email: '', notes: 'Cumpleaños el 14 de marzo.' },
    { id: 'c_4', name: 'Club Atlético Demo', phone: '+54 9 11 5555-0104', email: 'eventos@ejemplo.com', notes: 'Catering para partidos.' },
    { id: 'c_5', name: 'Tomás Herrera', phone: '+54 9 11 5555-0105', email: '', notes: '' },
    { id: 'c_6', name: 'Valentina Paz', phone: '+54 9 11 5555-0106', email: 'vale@ejemplo.com', notes: 'Alérgica a frutos secos.' },
  ];

  // ---- Ventas: últimos 30 días (más movimiento viernes/sábado) ----
  const sales: SaleRecord[] = [];
  const weights = [0.8, 0.6, 0.7, 0.8, 1.0, 1.5, 1.6]; // dom..sáb
  const methods = ['efectivo', 'efectivo', 'transferencia', 'mercadopago'] as const;
  let n = 0;
  for (let back = 29; back >= 0; back--) {
    const day = addDays(now, -back);
    const count = Math.round((3 + rand() * 4) * weights[day.getDay()] * 1.4) + (back === 0 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      const lines = 1 + Math.floor(rand() * 3);
      const items: SaleItem[] = [];
      for (let l = 0; l < lines; l++) {
        const p = products[Math.floor(rand() * products.length)];
        const ex = items.find((i) => i.productId === p.id);
        const q = 1 + Math.floor(rand() * 2);
        if (ex) ex.quantity += q;
        else items.push({ productId: p.id, name: p.name, price: p.price, quantity: q });
      }
      const when = new Date(day);
      when.setHours(12 + Math.floor(rand() * 10), Math.floor(rand() * 60), 0, 0);
      if (when.getTime() > Date.now() - 60000) when.setTime(Date.now() - (k + 1) * 25 * 60000);
      const client = rand() < 0.35 ? clients[Math.floor(rand() * clients.length)] : null;
      sales.push({
        id: `s_${++n}`,
        amount: items.reduce((s, i) => s + i.price * i.quantity, 0),
        items,
        timestamp: Timestamp.fromDate(when),
        status: 'completed',
        paymentMethod: methods[Math.floor(rand() * methods.length)],
        ...(client && { clientId: client.id, clientName: client.name }),
      });
    }
  }
  // Una venta pendiente de cobro (flujo "confirmar pago")
  sales.push({
    id: `s_${++n}`, amount: 10200 * 2 + 2400 * 2,
    items: [
      { productId: 'p_doble', name: 'Doble Cheddar', price: 10200, quantity: 2 },
      { productId: 'p_cola', name: 'Gaseosa 500 ml', price: 2400, quantity: 2 },
    ],
    timestamp: Timestamp.fromMillis(Date.now() - 50 * 60000), status: 'pending', paymentMethod: 'pendiente',
    clientId: 'c_2', clientName: 'Martín Gómez',
  });
  
  const ago = (ms: number) => Timestamp.fromMillis(Date.now() - ms);
  const d = (off: number) => { const x = addDays(now, off); x.setHours(12, 0, 0, 0); return Timestamp.fromDate(x); };
  const orders: (Omit<Order, 'id'> & { id: string })[] = [
    {
      id: 'o_1', clientName: 'Martín Gómez', clientPhone: '+54 9 11 5555-0102', deliveryDate: d(-1),
      items: [{ productId: 'p_clasica', name: 'Clásica', price: 7800, quantity: 6 }, { productId: 'p_papas', name: 'Papas rústicas', price: 4200, quantity: 3 }],
      totalAmount: 7800 * 6 + 4200 * 3, deposit: 20000, status: 'pending' as const, notes: 'Entrega en oficina, piso 4.', createdAt: ago(3 * 864e5),
    },
    {
      id: 'o_2', clientName: 'Sofía Ramírez', clientPhone: '+54 9 11 5555-0103', deliveryDate: d(0),
      items: [{ productId: 'p_brownie', name: 'Brownie con helado', price: 5400, quantity: 8 }],
      totalAmount: 5400 * 8, deposit: 15000, status: 'ready' as const, notes: 'Cumple sorpresa, no tocar timbre.', createdAt: ago(2 * 864e5),
    },
    {
      id: 'o_3', clientName: 'Club Atlético Demo', clientPhone: '+54 9 11 5555-0104', deliveryDate: d(0),
      items: [{ productId: 'p_doble', name: 'Doble Cheddar', price: 10200, quantity: 12 }, { productId: 'p_cola', name: 'Gaseosa 500 ml', price: 2400, quantity: 12 }],
      totalAmount: 10200 * 12 + 2400 * 12, deposit: 50000, status: 'pending' as const, notes: '', createdAt: ago(864e5),
    },
    {
      id: 'o_4', clientName: 'Lucía Fernández', clientPhone: '+54 9 11 5555-0101', deliveryDate: d(3),
      items: [{ productId: 'p_cesar', name: 'Ensalada César', price: 7200, quantity: 4 }, { productId: 'p_limonada', name: 'Limonada casera', price: 3100, quantity: 4 }],
      totalAmount: 7200 * 4 + 3100 * 4, deposit: 0, status: 'pending' as const, notes: 'Sin crutones en dos de ellas.', createdAt: ago(36e5),
    },
    {
      id: 'o_5', clientName: 'Valentina Paz', clientPhone: '+54 9 11 5555-0106', deliveryDate: d(-4),
      items: [{ productId: 'p_veggie', name: 'Veggie Palta', price: 9100, quantity: 3 }],
      totalAmount: 9100 * 3, deposit: 9100 * 3, status: 'delivered' as const, notes: '', createdAt: ago(6 * 864e5),
    },
  ];

  const budgets: (Omit<Budget, 'id'> & { id: string })[] = [
    {
      id: 'b_1', eventName: 'Cumpleaños de 15', clientName: 'Sofía Ramírez', clientPhone: '+54 9 11 5555-0103', eventDate: d(21),
      items: [
        { productId: 'p_clasica', productName: 'Clásica', quantity: 40, unitPrice: 7800 },
        { productId: 'p_papas', productName: 'Papas rústicas', quantity: 20, unitPrice: 4200 },
        { productId: 'p_brownie', productName: 'Brownie con helado', quantity: 40, unitPrice: 5400 },
      ],
      subtotal: 40 * 7800 + 20 * 4200 + 40 * 5400, discount: 30000, total: 40 * 7800 + 20 * 4200 + 40 * 5400 - 30000,
      notes: 'Incluye entrega y armado en el salón.', status: 'draft' as const, createdAt: ago(2 * 864e5),
    },
    {
      id: 'b_2', eventName: 'Torneo de verano', clientName: 'Club Atlético Demo', clientPhone: '+54 9 11 5555-0104', eventDate: d(35),
      items: [
        { productId: 'p_doble', productName: 'Doble Cheddar', quantity: 60, unitPrice: 10200 },
        { productId: 'p_cola', productName: 'Gaseosa 500 ml', quantity: 60, unitPrice: 2400 },
      ],
      subtotal: 60 * 10200 + 60 * 2400, discount: 0, total: 60 * 10200 + 60 * 2400,
      notes: '', status: 'draft' as const, createdAt: ago(864e5),
    },
    {
      id: 'b_3', eventName: 'Desayuno de equipo', clientName: 'Tomás Herrera', clientPhone: '+54 9 11 5555-0105', eventDate: d(-10),
      items: [{ productId: 'p_limonada', productName: 'Limonada casera', quantity: 15, unitPrice: 3100 }],
      subtotal: 15 * 3100, discount: 0, total: 15 * 3100, notes: '', status: 'rejected' as const, createdAt: ago(14 * 864e5),
    },
  ];

  // Fechas dentro del mes actual / anterior (nunca en el futuro)
  const md = (monthOffset: number, day: number) => {
    const x = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(day, last));
    return iso(x > now ? now : x);
  };
  const exp = (id: string, amount: number, category: Expense['category'], description: string, monthOffset: number, day: number) =>
    ({ id, amount, category, description, date: md(monthOffset, day), createdAt: ago((monthOffset * -30 + (31 - day)) * 864e5) });
  const expenses: (Omit<Expense, 'id'> & { id: string })[] = [
    exp('e_1', 62000, 'Ingredientes', 'Carnes y panificados — proveedor mayorista', 0, 2),
    exp('e_2', 36500, 'Packaging', 'Cajas y bolsas de papel', 0, 3),
    exp('e_3', 28000, 'Servicios', 'Gas y electricidad', 0, 4),
    exp('e_4', 85000, 'Personal', 'Sueldo ayudante de cocina', 0, 1),
    exp('e_5', 120000, 'Alquiler', 'Alquiler del local', 0, 1),
    exp('e_6', 98000, 'Ingredientes', 'Verduras y lácteos', -1, 18),
    exp('e_7', 18500, 'Otro', 'Mantenimiento de freidora', -1, 22),
    exp('e_8', 142000, 'Ingredientes', 'Reposición mensual de carne', -1, 6),
    exp('e_9', 310000, 'Alquiler', 'Alquiler del local', -1, 1),
    exp('e_10', 47000, 'Servicios', 'Internet y gas', -1, 10),
  ];

  const recipes: (Omit<Recipe, 'id'> & { id: string })[] = [
    {
      id: 'r_1', name: 'Medallón smash de la casa', description: 'Base de todas nuestras hamburguesas.', image: emojiImage('🍔'), category: 'Burgers',
      prepTime: 15, cookTime: 6, servings: 8,
      ingredients: ['1 kg Carne molida especial', '8 un Pan de hamburguesa', '8 un Queso cheddar (feta)', '40 g Sal gruesa'],
      packaging: ['8 un Caja para hamburguesa'],
      procedure: [

        { stepNumber: 1, title: 'Armar las bolitas', description: 'Dividir la carne en bolitas de 125 g sin amasar de más y reservar en frío.' },
        { stepNumber: 2, title: 'Plancha a fuego fuerte', description: 'Aplastar cada bolita 10 segundos sobre la plancha caliente y salar.' },
        { stepNumber: 3, title: 'Dar vuelta y gratinar', description: 'Al dorar los bordes, girar, sumar el cheddar y tapar 20 segundos.' },
        { stepNumber: 4, title: 'Montar', description: 'Tostar el pan, armar con salsa y entregar enseguida.' },
      ],
      allergenInfo: 'Gluten, lácteos.',
    },
    {
      id: 'r_2', name: 'Brownie de cacao', description: 'Húmedo por dentro, borde crocante.', image: emojiImage('🍫'), category: 'Desserts',
      prepTime: 20, cookTime: 30, servings: 12,
      ingredients: ['120 g Cacao amargo', '250 g Harina 000', '300 g Azúcar', '200 g Manteca', '6 un Huevos'],
      packaging: ['6 un Caja para hamburguesa'],
      procedure: [

        { stepNumber: 1, title: 'Derretir', description: 'Fundir la manteca con el cacao a baño María.' },
        { stepNumber: 2, title: 'Mezclar', description: 'Sumar azúcar, huevos y por último la harina tamizada.' },
        { stepNumber: 3, title: 'Hornear', description: 'Horno a 180 °C por 30 minutos y dejar enfriar antes de cortar.' },
      ],
      allergenInfo: 'Gluten, lácteos, huevo.',
    },
    {
      id: 'r_3', name: 'Papas rústicas', description: 'Con piel, horneadas y fritas.', image: emojiImage('🍟'), category: 'Sides',
      prepTime: 10, cookTime: 25, servings: 4,
      ingredients: ['1.2 kg Papa', '20 g Manteca'],
      packaging: ['4 un Bolsa de papel'],
      procedure: [

        { stepNumber: 1, title: 'Cortar', description: 'Cortar en gajos gruesos sin pelar y lavar bien.' },
        { stepNumber: 2, title: 'Precocer', description: 'Hervir 8 minutos, escurrir y secar.' },
        { stepNumber: 3, title: 'Freír', description: 'Freír a 180 °C hasta dorar y condimentar.' },
      ],
      allergenInfo: 'Lácteos.',
    },
  ];

  const byId = <T extends { id: string }>(rows: T[]) =>
    Object.fromEntries(rows.map(({ id, ...rest }) => [id, rest as Record<string, unknown>]));
  const base = `users/${DEMO_UID}`;
  loadCollections({
    [`${base}/products`]: byId(products),
    [`${base}/ingredients`]: byId(ingredients),
    [`${base}/clients`]: byId(clients),
    [`${base}/sales`]: byId(sales),
    [`${base}/orders`]: byId(orders),
    [`${base}/budgets`]: byId(budgets),
    [`${base}/expenses`]: byId(expenses),
    [`${base}/recipes`]: byId(recipes),
    [`${base}/productionLogs`]: {},
  });
}
