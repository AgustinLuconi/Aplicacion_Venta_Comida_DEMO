import { useState, useEffect, useMemo } from 'react';
import { onSnapshot, query, orderBy, where, limit, deleteDoc } from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { Users, Search, Trash2, ArrowLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatCurrency, toDate } from '../utils/formatting';
import type { Client, SaleRecord, Order as OrderRecord } from '../types';

export default function Clients() {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const [clients, setClients] = useState<Client[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; clientId: string; clientName: string }>({ open: false, clientId: '', clientName: '' });

    // History state
    const [selectedClient, setSelectedClient] = useState<Client | null>(null);
    const [clientSales, setClientSales] = useState<SaleRecord[]>([]);
    const [clientOrders, setClientOrders] = useState<OrderRecord[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    useEffect(() => {
        const q = query(userCol('clients'), orderBy('name', 'asc'));
        const unsubscribe = onSnapshot(
            q,
            (snapshot) => {
                const fetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Client[];
                setClients(fetched);
                setLoading(false);
            },
            (error) => {
                console.error("Error loading clients in Clients.tsx:", error);
                setLoading(false);
            }
        );
        return () => unsubscribe();
    }, []);

    const handleSelectClient = (client: Client | null) => {
        setSelectedClient(client);
        if (client) {
            setHistoryLoading(true);
            setClientSales([]);
            setClientOrders([]);
        }
    };

    // On-demand load of client history
    useEffect(() => {
        if (!selectedClient) return;

        let salesLoaded = false;
        let ordersLoaded = false;
        const checkDone = () => { if (salesLoaded && ordersLoaded) setHistoryLoading(false); };

        const q1 = query(
            userCol('sales'),
            where('clientId', '==', selectedClient.id),
            orderBy('timestamp', 'desc'),
            limit(20)
        );
        const unsub1 = onSnapshot(q1, (snap) => {
            setClientSales(snap.docs.map(d => ({ id: d.id, ...d.data() } as SaleRecord)));
            salesLoaded = true;
            checkDone();
        }, () => { salesLoaded = true; checkDone(); });

        const q2 = query(
            userCol('orders'),
            where('clientName', '==', selectedClient.name),
            orderBy('deliveryDate', 'desc'),
            limit(20)
        );
        const unsub2 = onSnapshot(q2, (snap) => {
            setClientOrders(snap.docs.map(d => ({ id: d.id, ...d.data() } as OrderRecord)));
            ordersLoaded = true;
            checkDone();
        }, () => { ordersLoaded = true; checkDone(); });

        return () => { unsub1(); unsub2(); };
    }, [selectedClient]);

    const filteredClients = useMemo(() => clients.filter(c =>
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.phone?.includes(searchTerm) ||
        c.email?.toLowerCase().includes(searchTerm.toLowerCase())
    ), [clients, searchTerm]);

    const handleDelete = (id: string, name: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setConfirmDelete({ open: true, clientId: id, clientName: name });
    };

    const confirmDeleteClient = async () => {
        try {
            await deleteDoc(userDoc('clients', confirmDelete.clientId));
        } catch (error) {
            console.error("Error eliminando cliente: ", error);
        }
        setConfirmDelete({ open: false, clientId: '', clientName: '' });
    };

    const statusColors: Record<string, string> = {
        pending: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
        ready: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
        delivered: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
    };

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark font-sans flex flex-col pb-safe">
            <header className="sticky top-0 z-50 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm px-6 pt-safe pb-4 flex items-center shadow-sm">
                <button
                    onClick={() => navigate(-1)}
                    className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors text-slate-800 dark:text-white"
                >
                    <ArrowLeft size={24} />
                </button>
                <div className="flex-1 ml-2">
                    <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">{t('clients.directory')}</h1>
                    <p className="text-xs font-medium text-text-sub-light dark:text-text-sub-dark">{t('clients.subtitle')}</p>
                </div>
                <button
                    onClick={() => navigate('/create-entry')}
                    className="w-10 h-10 flex items-center justify-center bg-primary text-white rounded-xl shadow-lg shadow-primary/20 active:scale-95 transition-transform"
                >
                    <span className="material-symbols-outlined">person_add</span>
                </button>
            </header>

            <main className="flex-1 px-4 py-4">
                <div className="relative flex items-center w-full mb-6">
                    <span className="absolute left-3 text-slate-400"><Search size={20} /></span>
                    <input
                        className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl py-3 pl-10 pr-4 focus:ring-2 focus:ring-primary/50 text-sm"
                        placeholder={t('clients.searchPlaceholder')}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                {loading ? (
                    <div className="flex justify-center p-10"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
                ) : filteredClients.length === 0 ? (
                    <div className="text-center p-10 bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark">
                        <Users className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
                        <h3 className="text-base font-bold mb-1">{t('clients.noClients')}</h3>
                        <p className="text-sm text-text-sub-light dark:text-text-sub-dark mb-4">{t('clients.noClientsText')}</p>
                        <button onClick={() => navigate('/create-entry')} className="text-primary font-semibold text-sm">{t('clients.createClient')}</button>
                    </div>
                ) : (
                    <div className="space-y-3 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-3 md:space-y-0 md:items-start md:content-start">
                        {filteredClients.map(client => (
                            <div
                                key={client.id}
                                onClick={() => handleSelectClient(client)}
                                className="p-4 bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark flex flex-col gap-2 cursor-pointer hover:border-primary/30 transition-all active:scale-[0.99]"
                            >
                                <div className="flex items-start justify-between">
                                    <div className="flex-1">
                                        <h3 className="font-bold text-lg mb-0.5">{client.name}</h3>
                                        {client.phone && <p className="text-sm text-text-sub-light dark:text-text-sub-dark flex items-center gap-1"><span className="material-symbols-outlined text-[14px]">phone</span> {client.phone}</p>}
                                        {client.email && <p className="text-sm text-text-sub-light dark:text-text-sub-dark flex items-center gap-1 mt-0.5"><span className="material-symbols-outlined text-[14px]">mail</span> {client.email}</p>}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={(e) => handleDelete(client.id, client.name, e)}
                                            className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                        <ChevronRight size={18} className="text-slate-400" />
                                    </div>
                                </div>
                                {client.notes && (
                                    <div className="mt-2 p-3 bg-slate-50 dark:bg-white/5 rounded-xl border border-slate-100 dark:border-white/5">
                                        <p className="text-xs text-slate-600 dark:text-slate-300 italic">"{client.notes}"</p>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </main>

            {/* Client History Bottom Sheet */}
            {selectedClient && (
                <>
                    <div className="fixed inset-0 bg-black/50 z-40" onClick={() => handleSelectClient(null)} />
                    <div className="fixed bottom-0 left-0 right-0 z-50 bg-background-light dark:bg-background-dark rounded-t-3xl shadow-2xl max-h-[80vh] flex flex-col animate-fade-in">
                        {/* Drag handle */}
                        <div className="flex justify-center pt-3 pb-2 shrink-0">
                            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                        </div>

                        {/* Header */}
                        <div className="px-6 pb-3 shrink-0 border-b border-border-light dark:border-border-dark">
                            <h2 className="text-lg font-black text-text-main-light dark:text-text-main-dark">{selectedClient.name}</h2>
                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{t('clients.history')}</p>
                        </div>

                        {/* Content */}
                        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
                            {historyLoading ? (
                                <div className="flex justify-center py-8">
                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                                </div>
                            ) : (
                                <>
                                    {/* Sales section */}
                                    <div>
                                        <h3 className="text-sm font-bold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider mb-3">
                                            {t('clients.purchases')} ({clientSales.length})
                                        </h3>
                                        {clientSales.length === 0 ? (
                                            <p className="text-sm text-text-sub-light dark:text-text-sub-dark text-center py-4">{t('clients.noPurchases')}</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {clientSales.map(sale => {
                                                    const date = toDate(sale.timestamp);
                                                    const itemSummary = sale.items?.map(i => `${i.quantity}× ${i.name}`).join(', ') || '';
                                                    return (
                                                        <div key={sale.id} className="p-3 bg-surface-light dark:bg-surface-dark rounded-xl border border-border-light dark:border-border-dark">
                                                            <div className="flex items-center justify-between mb-1">
                                                                <span className="text-xs text-text-sub-light dark:text-text-sub-dark">
                                                                    {date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                                </span>
                                                                <span className="text-sm font-bold text-green-600 dark:text-green-400">+{formatCurrency(sale.amount)}</span>
                                                            </div>
                                                            {itemSummary && <p className="text-xs text-text-main-light dark:text-text-main-dark truncate">{itemSummary}</p>}
                                                            {sale.paymentMethod && (
                                                                <p className="text-xs text-text-sub-light dark:text-text-sub-dark mt-0.5">{sale.paymentMethod}</p>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    {/* Orders section */}
                                    <div>
                                        <h3 className="text-sm font-bold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider mb-3">
                                            {t('orders.title')} ({clientOrders.length})
                                        </h3>
                                        {clientOrders.length === 0 ? (
                                            <p className="text-sm text-text-sub-light dark:text-text-sub-dark text-center py-4">{t('clients.noOrderHistory')}</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {clientOrders.map(order => {
                                                    const date = toDate(order.deliveryDate);
                                                    const balance = order.totalAmount - (order.deposit || 0);
                                                    return (
                                                        <div key={order.id} className="p-3 bg-surface-light dark:bg-surface-dark rounded-xl border border-border-light dark:border-border-dark">
                                                            <div className="flex items-center justify-between mb-1">
                                                                <span className="text-xs text-text-sub-light dark:text-text-sub-dark">
                                                                    {date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                                </span>
                                                                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${statusColors[order.status] || statusColors.pending}`}>
                                                                    {t(`orders.status.${order.status}`)}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center justify-between">
                                                                <p className="text-xs text-text-main-light dark:text-text-main-dark">
                                                                    {t('orders.total')}: <span className="font-bold">{formatCurrency(order.totalAmount)}</span>
                                                                </p>
                                                                {balance > 0 && (
                                                                    <p className="text-xs text-amber-600 dark:text-amber-400">{t('orders.balance')}: {formatCurrency(balance)}</p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Close button */}
                        <div className="p-4 pb-8 shrink-0 border-t border-border-light dark:border-border-dark">
                            <button
                                onClick={() => handleSelectClient(null)}
                                className="w-full py-3 rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-sm font-bold text-text-main-light dark:text-text-main-dark"
                            >
                                {t('calc.cancel')}
                            </button>
                        </div>
                    </div>
                </>
            )}

            <ConfirmDialog
                open={confirmDelete.open}
                title={t('clients.deleteConfirm')}
                message={confirmDelete.clientName}
                onConfirm={confirmDeleteClient}
                onCancel={() => setConfirmDelete({ open: false, clientId: '', clientName: '' })}
            />
        </div>
    );
}
