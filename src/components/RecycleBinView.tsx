import React, { useState, useEffect } from 'react';
import { 
  Trash2, 
  RotateCcw, 
  Search, 
  Filter, 
  Calendar, 
  User, 
  FileText, 
  Box, 
  Coins, 
  AlertCircle,
  Archive,
  Wrench,
  Clock,
  Briefcase,
  ShieldAlert,
  History,
  Undo2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface RecycleBinItem {
  id: string; // collectionName-id
  originalId: string;
  collectionName: string;
  deletedAt: string; // ISO String
  itemTitle: string;
  originalData: any;
  deletedBy?: string;
  associatedData?: any[];
}

interface RecycleBinViewProps {
  recycleBin: RecycleBinItem[];
  onRestore: (item: RecycleBinItem) => Promise<void>;
  onDeletePermanently: (item: RecycleBinItem, skipConfirm?: boolean) => Promise<void>;
  notify: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  currentUserRole?: string;
  ordersBackups?: any[];
  onRestoreBackup?: (backup: any) => Promise<void>;
}

export const RecycleBinView = ({
  recycleBin = [],
  onRestore,
  onDeletePermanently,
  notify,
  currentUserRole,
  ordersBackups = [],
  onRestoreBackup
}: RecycleBinViewProps) => {
  const [activeSubTab, setActiveSubTab] = useState<'recycle' | 'backups'>('recycle');
  const [searchTerm, setSearchTerm] = useState('');
  const [backupSearchTerm, setBackupSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Auto-purge expired items (older than 30 days) on load
  useEffect(() => {
    const autoPurge = async () => {
      const now = new Date();
      const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
      const expiredItems = recycleBin.filter(item => {
        if (!item.deletedAt) return false;
        const ageMs = now.getTime() - new Date(item.deletedAt).getTime();
        return ageMs > thirtyDaysMs;
      });

      if (expiredItems.length > 0) {
        console.log(`[Auto-Purge] Foram encontrados ${expiredItems.length} itens expirados (mais de 30 dias na lixeira). Expurgando...`);
        for (const item of expiredItems) {
          try {
            await onDeletePermanently(item, true); // silent deletion without confirm
          } catch (e) {
            console.error(`Falha ao expurgar item ${item.id} do lixo:`, e);
          }
        }
      }
    };
    if (recycleBin && recycleBin.length > 0) {
      autoPurge();
    }
  }, [recycleBin, onDeletePermanently]);

  const getDaysRemaining = (deletedAtStr: string) => {
    try {
      const deletedDate = new Date(deletedAtStr);
      const expireDate = new Date(deletedDate.getTime() + (30 * 24 * 60 * 60 * 1000));
      const now = new Date();
      const diffMs = expireDate.getTime() - now.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      return diffDays > 0 ? diffDays : 0;
    } catch {
      return 30;
    }
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return 'Data indefinida';
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const getCategoryIcon = (colName: string) => {
    switch (colName) {
      case 'clients':
        return <User className="text-indigo-600" size={18} />;
      case 'orders':
        return <FileText className="text-blue-600" size={18} />;
      case 'products':
        return <Box className="text-emerald-700" size={18} />;
      case 'finance':
      case 'payments':
      case 'costs':
        return <Coins className="text-amber-600" size={18} />;
      case 'quotes':
        return <Briefcase className="text-purple-600" size={18} />;
      case 'reminders':
        return <Clock className="text-sky-500" size={18} />;
      default:
        return <Wrench className="text-slate-500" size={18} />;
    }
  };

  const getCategoryLabel = (colName: string) => {
    switch (colName) {
      case 'clients':
        return 'Cliente';
      case 'orders':
        return 'Pedido';
      case 'products':
        return 'Produto';
      case 'finance':
        return 'Financeiro';
      case 'payments':
        return 'Pagamento';
      case 'costs':
        return 'Custo';
      case 'quotes':
        return 'Orçamento';
      case 'reminders':
        return 'Lembrete';
      case 'pricing_groups':
        return 'Precificação';
      case 'profiles':
        return 'Usuário';
      case 'boletos':
        return 'Boleto';
      case 'invoices':
        return 'Nota Fiscal';
      case 'delivery_notes':
        return 'Expedido';
      case 'labels':
        return 'Etiquetas';
      case 'production':
        return 'Produção';
      default:
        return colName;
    }
  };

  const getDescriptiveTitle = (item: RecycleBinItem) => {
    const title = item.itemTitle || '';
    if (title.toLowerCase().includes('exclui')) {
      return title;
    }
    const cat = item.collectionName;
    const data = item.originalData || {};
    const id = item.originalId || item.id;
    
    switch (cat) {
      case 'clients':
        return `Cadastro do cliente '${title || data.name || data.corporateName || id}' excluído`;
      case 'orders':
        return `Pedido Nº ${id} (Cliente: ${data.clientName || 'Cliente sem nome'}) excluído`;
      case 'products':
        return `Cadastro do produto '${title || data.name || data.description || id}' excluído`;
      case 'quotes':
        return `Orçamento Nº ${id} (Cliente: ${data.clientName || 'Sem nome'}) excluído`;
      case 'finance':
        return `Financeiro: Lançamento '${data.description || 'Lançamento'}' de R$ ${(data.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} excluído`;
      case 'costs':
        return `Financeiro: Lançamento de Custo '${data.description || 'Custo'}' de R$ ${(data.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} excluído`;
      case 'payments':
        return `Financeiro: Pagamento Nº ${id} de R$ ${(data.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} excluído`;
      case 'pricing_groups':
        return `Grupo de Precificação '${data.name || id}' excluído`;
      case 'profiles':
        return `Cadastro de Usuário '${data.name || id}' excluído`;
      case 'reminders':
        return `Lembrete '${data.text || data.title || id}' excluído`;
      case 'boletos':
        return `Boleto Nº ${id} do Pedido #${data.orderId || ''} excluído`;
      case 'invoices':
        return `Nota Fiscal Nº ${id} do Pedido #${data.orderId || ''} excluído`;
      case 'delivery_notes':
        const deliveryCode = data.deliveryCode ? data.deliveryCode.replace('/', '-') : id;
        return `Nota de Entrega #${deliveryCode} do Pedido #${data.orderId || ''} excluída`;
      case 'labels':
        return `Lote de Etiquetas #${id} do Pedido #${data.orderId || ''} excluído`;
      case 'production':
        return `Ordem de Produção #${id} excluída`;
      default:
        return `${getCategoryLabel(cat)} #${id} da lixeira excluído`;
    }
  };

  const sortedRecycleBin = [...recycleBin].sort((a, b) => {
    return new Date(b.deletedAt || 0).getTime() - new Date(a.deletedAt || 0).getTime();
  });

  // Human friendly search filters
  const filteredItems = sortedRecycleBin.filter(item => {
    const rawTitle = (item.itemTitle || '').toLowerCase();
    const rawDescriptive = getDescriptiveTitle(item).toLowerCase();
    const rawCol = getCategoryLabel(item.collectionName).toLowerCase();
    const rawBy = (item.deletedBy || '').toLowerCase();
    const search = searchTerm.toLowerCase();

    const matchesSearch = 
      rawTitle.includes(search) || 
      rawDescriptive.includes(search) || 
      rawCol.includes(search) || 
      rawBy.includes(search);
      
    const matchesCategory = selectedCategory === 'all' || item.collectionName === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const sortedBackups = [...ordersBackups].sort((a, b) => {
    return new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime();
  });

  // Filter backup list
  const filteredBackups = sortedBackups.filter(bk => {
    const search = backupSearchTerm.toLowerCase();
    return (
      String(bk.orderId).toLowerCase().includes(search) ||
      String(bk.clientName || '').toLowerCase().includes(search) ||
      String(bk.action || '').toLowerCase().includes(search) ||
      String(bk.user || '').toLowerCase().includes(search) ||
      String(bk.userEmail || '').toLowerCase().includes(search)
    );
  });

  // Extract unique categories in trash for advanced filtering
  const availableCategories = Array.from(new Set(recycleBin.map(i => i.collectionName)));

  // Master Empty Trash action for Administrator role
  const handleEmptyTrash = async () => {
    if (recycleBin.length === 0) return;
    if (!window.confirm(`ATENÇÃO: Você está prestes a apagar todos os ${recycleBin.length} itens desta lixeira definitivamente do banco de dados. Esta operação é irreversível!\n\nDeseja prosseguir mesmo assim?`)) {
      return;
    }
    try {
      setIsRefreshing(true);
      notify("Iniciando purga total da lixeira...", "info");
      for (const item of recycleBin) {
        await onDeletePermanently(item, true);
      }
      notify("Sua lixeira protegida foi esvaziada com sucesso!", "success");
    } catch (e: any) {
      notify(`Erro ao esvaziar lixeira: ${e.message || e}`, 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div id="recycle-bin-container" className="space-y-6">
      {/* Header info */}
      <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span className="bg-slate-100 text-slate-800 font-extrabold text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border border-slate-200 inline-block mb-2">
            Central de Recuperação e Auditoria
          </span>
          <h2 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            🛡️ Central de Segurança e Integridade Souplastic
          </h2>
          <p className="text-xs font-semibold text-slate-500 mt-1 max-w-xl leading-relaxed">
            Consulte a lixeira protegida temporária ou restaure qualquer versão modificada de seus pedidos com nosso log do histórico contínuo automático.
          </p>
        </div>

        {activeSubTab === 'recycle' && currentUserRole === 'Administrador' && recycleBin.length > 0 && (
          <button
            type="button"
            disabled={isRefreshing}
            onClick={handleEmptyTrash}
            className="px-5 py-3 bg-rose-50 text-rose-700 hover:bg-rose-100/85 text-xs font-black uppercase tracking-wider rounded-xl transition-all border border-rose-200/50 flex items-center gap-2"
          >
            <Trash2 size={16} /> Esvaziar Lixeira ({recycleBin.length})
          </button>
        )}
      </div>

      {/* Tabs navigation for Lixeira vs Histórico de Backups */}
      <div className="flex border-b border-slate-150">
        <button
          type="button"
          onClick={() => setActiveSubTab('recycle')}
          className={`px-6 py-3.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'recycle'
              ? 'border-blue-600 text-blue-600 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Trash2 size={16} /> 🗑️ Lixeira de Registros ({recycleBin.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('backups')}
          className={`px-6 py-3.5 text-xs font-bold uppercase tracking-wider flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'backups'
              ? 'border-blue-600 text-blue-600 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-805'
          }`}
        >
          <History size={16} /> 🛡️ Backup Automático e Histórico de Pedidos ({ordersBackups.length})
        </button>
      </div>

      {activeSubTab === 'recycle' ? (
        <>
          {/* Control filters bar for Trash */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <input
                type="text"
                placeholder="Buscar por título, tipo de item ou quem excluiu..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-12 pl-11 pr-4 bg-white border border-slate-200 rounded-2xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 shadow-sm transition-all"
              />
              <Search className="absolute left-4 top-3.5 text-slate-400" size={18} />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`h-12 px-5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap border ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-900/10'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Todos ({recycleBin.length})
              </button>

              {availableCategories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`h-12 px-5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap border ${
                    selectedCategory === cat
                      ? 'bg-blue-600 text-white border-blue-600 shadow-lg shadow-blue-500/10'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {getCategoryLabel(cat)} ({recycleBin.filter(i => i.collectionName === cat).length})
                </button>
              ))}
            </div>
          </div>

          {/* Table grid area */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-md overflow-hidden">
            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                <div className="mx-auto w-16 h-16 bg-slate-50 border border-slate-100 rounded-full flex items-center justify-center text-slate-300 mb-4 animate-bounce">
                  <Archive size={28} />
                </div>
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">Nenhum item encontrado</h3>
                <p className="text-xs font-semibold text-slate-400 mt-1 max-w-[280px]">
                  {recycleBin.length === 0 
                    ? "Sua lixeira está vazia de momento. Deletar algo enviará o item para cá!" 
                    : "Nenhum item deletado corresponde aos filtros do termo buscado."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-100 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      <th className="px-6 py-4">TIPO</th>
                      <th className="px-6 py-4">REGISTRO EXCLUÍDO</th>
                      <th className="px-6 py-4">DATA DE EXCLUSÃO</th>
                      <th className="px-6 py-4">DIAS RESTANTES</th>
                      <th className="px-6 py-4">EXCLUÍDO POR</th>
                      <th className="px-6 py-4 text-center">AÇÕES DE RECUPERAÇÃO</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence>
                      {filteredItems.map((item) => {
                        const daysRemaining = getDaysRemaining(item.deletedAt);
                        const isUrgent = daysRemaining <= 5;
                        const isGrouped = item.collectionName === 'orders' && item.associatedData && item.associatedData.length > 0;

                        return (
                          <motion.tr
                            key={item.id}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="border-b border-slate-50 last:border-b-0 hover:bg-slate-50/40 transition-colors"
                          >
                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 bg-slate-50 border border-slate-100 rounded-lg flex items-center justify-center shadow-inner">
                                  {getCategoryIcon(item.collectionName)}
                                </div>
                                <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                                  {getCategoryLabel(item.collectionName)}
                                </span>
                              </div>
                            </td>

                            <td className="px-6 py-4.5">
                              <div>
                                <p className="text-xs font-black text-slate-900 uppercase tracking-tight break-all">
                                  {getDescriptiveTitle(item)}
                                </p>
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                                  ID Original: {item.originalId}
                                  {isGrouped && (
                                    <span className="ml-2 bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded text-[8px] border border-blue-100">
                                      + {item.associatedData?.length} vinculados (Multi-op, OPs, Boleto, etc)
                                    </span>
                                  )}
                                </p>
                              </div>
                            </td>

                            <td className="px-6 py-4.5 whitespace-nowrap text-xs font-bold text-slate-600">
                              {formatDate(item.deletedAt)}
                            </td>

                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                                isUrgent 
                                  ? 'bg-rose-50 text-rose-700 border-rose-150 animate-pulse' 
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isUrgent ? 'bg-rose-500' : 'bg-slate-400'}`} />
                                {daysRemaining} {daysRemaining === 1 ? 'dia restante' : 'dias restantes'}
                              </span>
                            </td>

                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <span className="text-xs font-black text-slate-700 uppercase tracking-wide">
                                {item.deletedBy || 'Sistema'}
                              </span>
                            </td>

                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRestore(item);
                                  }}
                                  title="Restaurar item para o sistema"
                                  className="px-3.5 py-2 bg-blue-100 hover:bg-blue-600 text-blue-700 hover:text-white rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm shadow-blue-50 animate-none"
                                >
                                  <RotateCcw size={14} /> Restaurar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeletePermanently(item)}
                                  title="Apagar permanentemente do banco"
                                  className="w-8.5 h-8.5 bg-slate-50 hover:bg-rose-100 border border-slate-200 hover:border-rose-300 text-slate-400 hover:text-rose-600 rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Backups View filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <input
                type="text"
                placeholder="Buscar backups por código do pedido, cliente, ação ou usuário que executou..."
                value={backupSearchTerm}
                onChange={(e) => setBackupSearchTerm(e.target.value)}
                className="w-full h-12 pl-11 pr-4 bg-white border border-slate-200 rounded-2xl text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 shadow-sm transition-all"
              />
              <Search className="absolute left-4 top-3.5 text-slate-400" size={18} />
            </div>
          </div>

          <div className="bg-blue-50/60 rounded-2xl p-4 border border-blue-100 flex items-start gap-3">
            <ShieldAlert className="text-blue-700 flex-shrink-0 mt-0.5" size={18} />
            <div>
              <h4 className="text-xs font-extrabold text-blue-900 uppercase tracking-wider">Histórico de Versões à prova de perdas</h4>
              <p className="text-[11px] font-bold text-blue-800 mt-0.5 leading-relaxed">
                Cada cadastro, modificação ou exclusão de pedidos dispara instantaneamente um snapshot de backup. Se algum pedido sumir por equívoco humano ou modificação inadequada, você pode restaurar a versão exata do registro com um clique, preservando todo o histórico financeiro e itens do pedido local.
              </p>
            </div>
          </div>

          {/* Table list of backups */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-md overflow-hidden">
            {filteredBackups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                <div className="mx-auto w-16 h-16 bg-slate-50 border border-slate-100 rounded-full flex items-center justify-center text-slate-300 mb-4">
                  <History size={28} />
                </div>
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">Sem pontos de restauração</h3>
                <p className="text-xs font-semibold text-slate-400 mt-1 max-w-[280px]">
                  Nenhum registro de backup automático de segurança gerado de momento ou nenhum item bate com os filtros descritos.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border-spacing-0">
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-100 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      <th className="px-6 py-4">REVISÃO</th>
                      <th className="px-6 py-4">PEDIDO / CLIENTE</th>
                      <th className="px-6 py-4">AÇÃO EXECUTADA</th>
                      <th className="px-6 py-4">VALOR COPIADO</th>
                      <th className="px-6 py-4">USUÁRIO AUTOR</th>
                      <th className="px-6 py-4 text-center">INTEGRIDADE / AÇÃO</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence>
                      {filteredBackups.map((bk) => {
                        let actionBadgeClass = 'bg-slate-50 text-slate-600 border-slate-200';
                        if (String(bk.action).includes('Criação')) {
                          actionBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-150';
                        } else if (String(bk.action).includes('Exclusão')) {
                          actionBadgeClass = 'bg-rose-50 text-rose-700 border-rose-150';
                        } else if (String(bk.action).includes('Restauração') || String(bk.action).includes('Ponto')) {
                          actionBadgeClass = 'bg-cyan-50 text-cyan-700 border-cyan-150';
                        } else if (String(bk.action).includes('Edição') || String(bk.action).includes('Antes')) {
                          actionBadgeClass = 'bg-amber-50 text-amber-700 border-amber-150';
                        }

                        return (
                          <motion.tr
                            key={bk.id}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="border-b border-slate-50 last:border-b-0 hover:bg-slate-50/40 transition-colors"
                          >
                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <span className="font-mono text-xs font-black text-slate-600 block">
                                {formatDate(bk.timestamp)}
                              </span>
                              <span className="text-[9px] font-semibold text-slate-400 block mt-0.5">
                                REVISÃO: {String(bk.id).split('_')[2] || bk.id}
                              </span>
                            </td>

                            <td className="px-6 py-4.5">
                              <div>
                                <span className="bg-slate-100 text-slate-800 font-extrabold text-[10px] uppercase tracking-widest px-2 py-0.5 rounded border border-slate-200">
                                  Pedido #{bk.orderId}
                                </span>
                                <p className="text-xs font-black text-slate-900 uppercase tracking-tight mt-1">
                                  {bk.clientName || 'Cliente sem nome'}
                                </p>
                              </div>
                            </td>

                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <span className={`inline-block text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded border ${actionBadgeClass}`}>
                                {bk.action || 'Modificação'}
                              </span>
                            </td>

                            <td className="px-6 py-4.5 whitespace-nowrap font-mono text-xs font-bold text-slate-800">
                              R$ {(Number(bk.totalValue) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </td>

                            <td className="px-6 py-4.5">
                              <div className="text-xs font-black text-slate-800 uppercase tracking-wide">
                                {bk.user || 'Sistema'}
                              </div>
                              <div className="text-[10px] font-semibold text-slate-400 tracking-tight">
                                {bk.userEmail}
                              </div>
                            </td>

                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <div className="flex items-center justify-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onRestoreBackup) onRestoreBackup(bk);
                                  }}
                                  title="Restaurar esta versão exata do pedido"
                                  className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-md shadow-emerald-500/10"
                                >
                                  <Undo2 size={14} /> Restaurar Versão
                                </button>
                              </div>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {isRefreshing && (
        <div className="flex items-center justify-center p-4 gap-2 bg-slate-50 rounded-2xl border border-slate-100 text-xs font-bold text-slate-500 uppercase tracking-widest">
          <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"></div>
          Processando alterações...
        </div>
      )}
    </div>
  );
};
