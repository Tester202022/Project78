import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Search, 
  ScanLine, 
  CheckCircle2, 
  AlertTriangle, 
  Play, 
  Trash2, 
  Volume2, 
  VolumeX, 
  Plus, 
  Minus,
  RefreshCw,
  Box,
  User,
  PackageCheck
} from 'lucide-react';

interface SeparationItem {
  productId: string;
  productName: string;
  productCode: string;
  requiredQty: number; // in pacotes/fardos
  scannedQty: number;  // scanned during session
  unit: string;
  billingType: string;
}

interface SeparationHelperProps {
  isOpen: boolean;
  onClose: () => void;
  orders: any[];
  products: any[];
  labels: any[];
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const SeparationHelper = ({
  isOpen,
  onClose,
  orders,
  products,
  labels,
  notify
}: SeparationHelperProps) => {
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [searchOrderTerm, setSearchOrderTerm] = useState<string>('');
  const [scannedInput, setScannedInput] = useState<string>('');
  const [scannedHistory, setScannedHistory] = useState<Array<{
    time: string;
    text: string;
    productName: string;
    success: boolean;
    msg: string;
  }>>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  
  // Custom manual tracking of scanned item quantities
  const [scannedQuantities, setScannedQuantities] = useState<Record<string, number>>({});
  
  const inputRef = useRef<HTMLInputElement>(null);

  // Play a synth beep using Web Audio API
  const playSound = (type: 'success' | 'error') => {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      if (type === 'success') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, ctx.currentTime); // Low buzz
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch (e) {
      console.warn("Audio Context blocked or not supported:", e);
    }
  };

  // Keep input focused automatically
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 300);
    }
  }, [isOpen, selectedOrderId]);

  // Reset progress when selecting a different order
  useEffect(() => {
    setScannedQuantities({});
    setScannedHistory([]);
  }, [selectedOrderId]);

  // List of active orders (status is not 'Faturado', 'Cancelado' or 'Entregue')
  const activeOrders = useMemo(() => {
    return orders.filter(o => {
      const status = String(o.status || '').toLowerCase();
      return status !== 'faturado' && status !== 'cancelado' && status !== 'entregue';
    });
  }, [orders]);

  // Filtered active orders for lookup
  const filteredOrders = useMemo(() => {
    const term = searchOrderTerm.toLowerCase().trim();
    if (!term) return activeOrders.slice(0, 15);
    return activeOrders.filter(o => 
      String(o.clientName || '').toLowerCase().includes(term) ||
      String(o.id || '').toLowerCase().includes(term) ||
      String(o.gestaoClickId || '').toLowerCase().includes(term)
    );
  }, [activeOrders, searchOrderTerm]);

  // Currently active selected Order
  const currentOrder = useMemo(() => {
    return orders.find(o => o.id === selectedOrderId);
  }, [orders, selectedOrderId]);

  // Helper to count stock packages for a specific productId
  const getProductStockStats = (productId: string, productName?: string, productCode?: string) => {
    // Look up the actual product in the system to resolve potential ID differences (e.g., GC-xxx vs Firestore ID)
    let prod = products.find(p => p.id === productId);
    if (!prod && productId && String(productId).startsWith('GC-')) {
      const gcId = productId.replace('GC-', '');
      prod = products.find(p => String(p.gestaoClickId) === gcId);
    }
    const targetCode = (productCode || prod?.productCode || '').toString().toLowerCase().trim();
    
    const normalizeNameSimple = (name: string) => {
      if (!name) return "";
      return name.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]/g, "").trim();
    };
    const targetNormName = normalizeNameSimple(productName || prod?.name || '');

    const productLabels = (labels || []).filter((l: any) => {
      const matchesType = l.type === 'Estoque';
      if (!matchesType) return false;
      
      const isStock = !l.clientName || l.clientName === 'ESTOQUE';
      if (!isStock) return false;

      const matchesId = l.productId && productId && String(l.productId).trim() === String(productId).trim();
      const matchesIdProd = prod && l.productId && String(l.productId).trim() === String(prod.id).trim();
      const matchesCode = targetCode && l.productCode && String(l.productCode).toLowerCase().trim() === targetCode;
      
      const labelNormName = l.productName ? normalizeNameSimple(l.productName) : '';
      const matchesName = targetNormName && labelNormName && labelNormName === targetNormName;

      return matchesId || matchesIdProd || matchesCode || matchesName;
    });
    return productLabels.length; // Count of physical fardo/package labels in stock
  };

  // Convert order items to Separation Items
  const separationItems = useMemo<SeparationItem[]>(() => {
    if (!currentOrder || !currentOrder.items) return [];
    
    return currentOrder.items.map((item: any) => {
      const product = products.find(p => p.id === item.productId);
      const prodCode = product?.productCode || '---';
      
      // Calculate required packages
      // If billingType is pacote, required quantity is item.quantity
      // If billingType is unidade, divide item.quantity by unitsPerPackage
      let reqQty = Number(item.quantity) || 0;
      const isKg = item.billingType === 'kg' || String(item.unit || '').toUpperCase() === 'KG';
      const isPackage = !isKg && (item.billingType === 'pacote' || item.unit?.toUpperCase() === 'PCT' || item.isConvertedFromPackage);
      
      if (!isPackage && !isKg && item.unitsPerPackage && item.unitsPerPackage > 0) {
        reqQty = Math.ceil(Number(item.quantity) / item.unitsPerPackage);
      }

      return {
        productId: item.productId || '',
        productName: item.productName || item.name || '',
        productCode: String(prodCode),
        requiredQty: Math.max(1, reqQty),
        scannedQty: scannedQuantities[item.productId || ''] || 0,
        unit: item.unit || 'UN',
        billingType: item.billingType || (isKg ? 'kg' : isPackage ? 'pacote' : 'unidade')
      };
    });
  }, [currentOrder, products, scannedQuantities]);

  // Overall separation percentage
  const overallProgress = useMemo(() => {
    if (separationItems.length === 0) return 0;
    const totalRequired = separationItems.reduce((acc, item) => acc + item.requiredQty, 0);
    const totalScanned = separationItems.reduce((acc, item) => acc + item.scannedQty, 0);
    return Math.min(100, Math.round((totalScanned / totalRequired) * 100));
  }, [separationItems]);

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = scannedInput.trim();
    if (!input) return;

    setScannedInput('');

    // If no order is selected, we try to automatically find which order needs this product!
    if (!selectedOrderId) {
      // Find matching product
      let matchedProd = products.find(p => 
        String(p.productCode) === input || 
        String(p.name).toLowerCase().includes(input.toLowerCase())
      );

      // If not found in products directly, search in labels
      if (!matchedProd) {
        const foundLabel = labels.find(l => l.serial === input || l.qrCode === input || l.id === input);
        if (foundLabel) {
          matchedProd = products.find(p => p.id === foundLabel.productId);
        }
      }

      if (!matchedProd) {
        playSound('error');
        notify("Nenhum produto correspondente encontrado para o código bipado.", "error");
        return;
      }

      // Find active orders containing this product
      const ordersWithProd = activeOrders.filter(o => 
        (o.items || []).some((item: any) => item.productId === matchedProd?.id)
      );

      if (ordersWithProd.length === 0) {
        playSound('error');
        notify(`Nenhum pedido pendente precisa do produto "${matchedProd.name}".`, "error");
        return;
      }

      // If only one order needs it, automatically select it!
      if (ordersWithProd.length === 1) {
        setSelectedOrderId(ordersWithProd[0].id);
        notify(`Pedido de ${ordersWithProd[0].clientName} selecionado automaticamente!`, "success");
        playSound('success');
        
        // Push scan after selection
        setTimeout(() => {
          processScannedProduct(matchedProd!.id, matchedProd!.name, input);
        }, 100);
      } else {
        // Show options to select
        playSound('success');
        notify(`Vários pedidos precisam de "${matchedProd.name}". Selecione um cliente abaixo.`, "info");
        setSearchOrderTerm(matchedProd.name);
      }
      return;
    }

    // Process scanning within selected order
    // 1. Find product matching input
    let matchedProdId = '';
    let matchedProdName = '';

    // Search in labels first
    const foundLabel = labels.find(l => l.serial === input || l.qrCode === input || l.id === input);
    if (foundLabel) {
      matchedProdId = foundLabel.productId;
      matchedProdName = foundLabel.productName;
    } else {
      // Search in products by code
      const foundProd = products.find(p => String(p.productCode) === input || p.name.toLowerCase().includes(input.toLowerCase()));
      if (foundProd) {
        matchedProdId = foundProd.id || '';
        matchedProdName = foundProd.name;
      }
    }

    if (!matchedProdId) {
      playSound('error');
      notify("Código não reconhecido. Certifique-se de bipar uma etiqueta de fardo válida.", "error");
      addHistoryLog(input, "Desconhecido", false, "Código não reconhecido");
      return;
    }

    processScannedProduct(matchedProdId, matchedProdName, input);
  };

  const processScannedProduct = (productId: string, productName: string, rawInput: string) => {
    // Check if this product is in our separation list
    const separationIdx = separationItems.findIndex(item => item.productId === productId);
    if (separationIdx === -1) {
      playSound('error');
      notify(`Atenção: O produto "${productName}" NÃO pertence a este pedido!`, "error");
      addHistoryLog(rawInput, productName, false, "NÃO PERTENCE AO PEDIDO");
      return;
    }

    const item = separationItems[separationIdx];
    if (item.scannedQty >= item.requiredQty) {
      playSound('error');
      notify(`Alerta: Quantidade necessária de "${productName}" já foi totalmente separada!`, "info");
      addHistoryLog(rawInput, productName, false, "QUANTIDADE JÁ ATINGIDA");
      return;
    }

    // Success! Increment scanned quantity
    setScannedQuantities(prev => ({
      ...prev,
      [productId]: (prev[productId] || 0) + 1
    }));

    playSound('success');
    addHistoryLog(rawInput, productName, true, `Bipado com sucesso (${item.scannedQty + 1}/${item.requiredQty})`);
  };

  const addHistoryLog = (text: string, productName: string, success: boolean, msg: string) => {
    const time = new Date().toLocaleTimeString('pt-BR');
    setScannedHistory(prev => [
      { time, text, productName, success, msg },
      ...prev.slice(0, 25) // Keep last 25 scans
    ]);
  };

  const handleManualAdjust = (productId: string, adjust: number) => {
    setScannedQuantities(prev => {
      const current = prev[productId] || 0;
      const next = Math.max(0, current + adjust);
      if (next > 0) {
        return { ...prev, [productId]: next };
      } else {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
    });
    playSound('success');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto" onClick={onClose}>
          <motion.div 
            initial={{ scale: 0.95, opacity: 0, y: 15 }} 
            animate={{ scale: 1, opacity: 1, y: 0 }} 
            exit={{ scale: 0.95, opacity: 0, y: 15 }} 
            transition={{ duration: 0.2 }}
            className="bg-slate-900 rounded-3xl p-6 md:p-8 w-[98%] max-w-7xl shadow-2xl border border-slate-800 my-8 relative max-h-[92vh] flex flex-col overflow-hidden text-slate-100"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex justify-between items-center pb-4 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="bg-blue-500/10 text-blue-400 p-2.5 rounded-2xl border border-blue-500/20">
                  <PackageCheck size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-black tracking-tight text-white leading-tight">Auxiliar de Separação de Pedido</h3>
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Auxiliar visual de packing por bipagem • Sem baixa no estoque</p>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setSoundEnabled(!soundEnabled)} 
                  className={`p-2.5 rounded-xl border transition-all ${soundEnabled ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20' : 'bg-slate-800 text-slate-500 border-slate-700 hover:bg-slate-700'}`}
                  title={soundEnabled ? "Sons ativados" : "Sons desativados"}
                >
                  {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                </button>
                <button onClick={onClose} className="text-slate-400 hover:text-white p-2.5 hover:bg-slate-800 rounded-xl transition-all">
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Split Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 overflow-hidden flex-1">
              
              {/* Left Column (Selector & Scan panel) */}
              <div className="lg:col-span-5 flex flex-col gap-5 overflow-y-auto pr-1">
                
                {/* 1. Select Client/Order */}
                <div className="bg-slate-950/60 p-5 rounded-3xl border border-slate-800/80">
                  <label className="block text-[10px] font-black tracking-wider text-slate-400 uppercase mb-2">1. Escolher Pedido</label>
                  
                  {currentOrder ? (
                    <div className="bg-slate-900/80 p-4 rounded-2xl border border-blue-500/20 flex flex-col gap-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="text-[10px] font-black tracking-widest text-blue-400 uppercase">PEDIDO ATIVO</p>
                          <h4 className="font-extrabold text-white text-base leading-tight mt-0.5">{currentOrder.clientName}</h4>
                          <p className="text-xs text-slate-400 mt-1 font-semibold">
                            Código Click: <strong className="text-slate-200">#{currentOrder.gestaoClickId || '---'}</strong> • Data: {currentOrder.date ? new Date(currentOrder.date).toLocaleDateString('pt-BR') : 'S/D'}
                          </p>
                        </div>
                        <button 
                          onClick={() => setSelectedOrderId('')}
                          className="text-xs font-bold text-rose-400 hover:text-rose-300 bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 rounded-xl transition-all"
                        >
                          Trocar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                        <input 
                          type="text"
                          placeholder="Pesquisar por cliente ou ID de pedido..."
                          value={searchOrderTerm}
                          onChange={(e) => setSearchOrderTerm(e.target.value)}
                          className="w-full pl-10 pr-4 py-3 bg-slate-900 border border-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none rounded-xl text-sm font-bold text-white transition-all placeholder:text-slate-500"
                        />
                      </div>
                      
                      <div className="max-h-[180px] overflow-y-auto space-y-2 rounded-xl border border-slate-800/50 bg-slate-900/30 p-2">
                        {filteredOrders.length === 0 ? (
                          <p className="text-xs text-slate-500 text-center py-4 italic">Nenhum pedido pendente encontrado.</p>
                        ) : (
                          filteredOrders.map((o: any) => (
                            <button
                              key={o.id}
                              onClick={() => {
                                setSelectedOrderId(o.id);
                                setSearchOrderTerm('');
                              }}
                              className="w-full text-left p-3 hover:bg-slate-800/60 rounded-xl transition-all flex justify-between items-center border border-transparent hover:border-slate-800 group"
                            >
                              <div className="truncate">
                                <h5 className="font-bold text-sm text-slate-200 group-hover:text-white truncate">{o.clientName}</h5>
                                <p className="text-[10px] text-slate-500 font-semibold mt-0.5">GestãoClick: #{o.gestaoClickId || 'S/ID'} • Itens: {o.items?.length || 0}</p>
                              </div>
                              <Play size={12} className="text-slate-600 group-hover:text-blue-400 transition-colors" />
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Scan Gun Field */}
                <div className="bg-slate-950/60 p-5 rounded-3xl border border-slate-800/80 flex flex-col gap-3">
                  <label className="block text-[10px] font-black tracking-wider text-slate-400 uppercase">2. Bipar Etiqueta (QRCode/Serial)</label>
                  
                  <form onSubmit={handleScanSubmit} className="relative">
                    <ScanLine className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-400" size={18} />
                    <input 
                      ref={inputRef}
                      type="text"
                      placeholder={selectedOrderId ? "Bipe o QRCode do fardo ou digite o serial..." : "Aponte o leitor (ou bipe para autodetectar pedido)..."}
                      value={scannedInput}
                      onChange={(e) => setScannedInput(e.target.value)}
                      className="w-full pl-11 pr-4 py-3 bg-slate-900 border border-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500 outline-none rounded-xl text-sm font-black text-white transition-all placeholder:text-slate-500 tracking-wider font-mono"
                    />
                  </form>
                  <p className="text-[10px] text-slate-500 font-semibold italic text-center">O leitor de mão (pistola de bipagem) funciona automaticamente ao focar no campo.</p>
                </div>

                {/* 3. Real-time scanning log */}
                <div className="flex-1 min-h-[150px] bg-slate-950/40 border border-slate-800/50 p-4 rounded-3xl flex flex-col overflow-hidden">
                  <div className="flex justify-between items-center mb-2 shrink-0">
                    <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Histórico de Bipagem Recente</span>
                    {scannedHistory.length > 0 && (
                      <button 
                        onClick={() => setScannedHistory([])}
                        className="text-[9px] font-bold text-slate-500 hover:text-slate-300"
                      >
                        Limpar
                      </button>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-1.5 text-xs">
                    {scannedHistory.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-600 py-6 italic">
                        <ScanLine size={24} className="mb-1 opacity-40 text-slate-500" />
                        <p className="text-[10px]">Aguardando leituras...</p>
                      </div>
                    ) : (
                      scannedHistory.map((log, idx) => (
                        <div 
                          key={idx} 
                          className={`p-2 rounded-xl flex items-center justify-between border ${
                            log.success 
                              ? 'bg-emerald-500/5 border-emerald-500/10 text-emerald-400' 
                              : 'bg-rose-500/5 border-rose-500/10 text-rose-400'
                          }`}
                        >
                          <div className="truncate">
                            <span className="font-mono text-[9px] font-bold bg-slate-900 px-1 py-0.5 rounded text-slate-400 mr-1.5">{log.time}</span>
                            <strong className="text-slate-200">{log.productName}</strong>
                            <p className="text-[10px] text-slate-400 mt-0.5 font-medium">{log.msg}</p>
                          </div>
                          <span className="font-mono font-bold text-[9px] bg-slate-950/40 px-1.5 py-0.5 rounded border border-slate-800 text-slate-400 uppercase tracking-widest">{log.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

              {/* Right Column (Separation List & Client Display) */}
              <div className="lg:col-span-7 flex flex-col gap-5 overflow-hidden">
                
                {/* HUGE Client Header Card */}
                <div className="bg-gradient-to-r from-slate-950 to-slate-900 p-6 rounded-3xl border border-slate-800 flex flex-col justify-center shrink-0 min-h-[140px]">
                  <span className="text-[10px] font-black tracking-widest text-blue-400 uppercase">DESTINATÁRIO DO MATERIAL</span>
                  {currentOrder ? (
                    <div className="mt-2">
                      <h2 className="text-3xl md:text-4xl font-black text-white leading-none tracking-tight uppercase break-words">
                        {currentOrder.clientName}
                      </h2>
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3 items-center">
                        <span className="bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg">
                          OPs Vinculadas: <strong className="text-white">#{currentOrder.gestaoClickId || '---'}</strong>
                        </span>
                        
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Progresso Geral:</span>
                          <span className="text-xs font-black text-emerald-400">{overallProgress}%</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-2">
                      <h2 className="text-2xl font-black text-slate-500 leading-none tracking-tight italic uppercase">
                        NENHUM PEDIDO SELECIONADO
                      </h2>
                      <p className="text-xs text-slate-400 mt-2 font-medium">Bipe um código ou escolha na lista para iniciar a conferência visual.</p>
                    </div>
                  )}

                  {/* Visual global progress bar */}
                  {currentOrder && (
                    <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden mt-4 border border-slate-700">
                      <div 
                        className="bg-gradient-to-r from-blue-500 to-emerald-400 h-full rounded-full transition-all duration-300"
                        style={{ width: `${overallProgress}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Items to pack/separate */}
                <div className="flex-1 bg-slate-950/30 border border-slate-800/80 rounded-3xl p-5 flex flex-col overflow-hidden">
                  <div className="flex justify-between items-center mb-4 shrink-0">
                    <span className="text-[11px] font-black tracking-wider text-slate-400 uppercase">Conferência dos Itens do Pedido</span>
                    {currentOrder && (
                      <button 
                        onClick={() => setScannedQuantities({})}
                        className="text-xs font-bold text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                        title="Zerar progresso"
                      >
                        <RefreshCw size={12} /> Reiniciar Contagem
                      </button>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
                    {!currentOrder ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-500 py-16 text-center space-y-3">
                        <Box size={48} className="text-slate-700 animate-pulse" />
                        <p className="text-sm italic font-medium">Selecione um pedido para visualizar os itens e fardos pendentes de separação.</p>
                      </div>
                    ) : separationItems.length === 0 ? (
                      <p className="text-xs text-slate-500 italic text-center py-12">Nenhum item encontrado neste pedido.</p>
                    ) : (
                      separationItems.map((item) => {
                        const isComplete = item.scannedQty >= item.requiredQty;
                        const stockCount = getProductStockStats(item.productId, item.productName, item.productCode);
                        const progressPercent = Math.min(100, Math.round((item.scannedQty / item.requiredQty) * 100));

                        return (
                          <div 
                            key={item.productId}
                            className={`p-4 rounded-2xl border transition-all ${
                              isComplete 
                                ? 'bg-emerald-950/10 border-emerald-500/30' 
                                : item.scannedQty > 0 
                                  ? 'bg-blue-950/10 border-blue-500/20' 
                                  : 'bg-slate-900/40 border-slate-800'
                            }`}
                          >
                            <div className="flex justify-between items-start gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[9px] font-black tracking-wider text-slate-400 bg-slate-800 px-2 py-0.5 rounded font-mono">
                                    #{item.productCode}
                                  </span>
                                  <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                                    item.billingType === 'kg' 
                                      ? 'bg-amber-500/10 text-amber-400' 
                                      : item.billingType === 'pacote' 
                                        ? 'bg-emerald-500/10 text-emerald-400' 
                                        : 'bg-indigo-500/10 text-indigo-400'
                                  }`}>
                                    {item.billingType === 'kg' ? 'Quilo (KG)' : item.billingType === 'pacote' ? 'Pacote (PCT)' : 'Unidade (UN)'}
                                  </span>
                                </div>
                                <h4 className="font-extrabold text-sm text-slate-100 mt-1 truncate">{item.productName}</h4>
                                
                                {/* Stock Availability Banner */}
                                <div className="flex items-center gap-2 mt-2">
                                  <span className="text-[10px] text-slate-400 font-bold">Disponível em Estoque:</span>
                                  <span className={`text-[10px] font-black px-1.5 py-0.5 rounded font-mono ${
                                    stockCount >= (item.requiredQty - item.scannedQty)
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : stockCount > 0
                                        ? 'bg-amber-500/15 text-amber-400'
                                        : 'bg-rose-500/15 text-rose-400'
                                  }`}>
                                    {stockCount} fardos/pct
                                  </span>
                                </div>
                              </div>

                              {/* Live Counters */}
                              <div className="flex flex-col items-end shrink-0 gap-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-slate-400 text-xs font-semibold">Separados:</span>
                                  <span className={`text-base font-black px-2.5 py-0.5 rounded-lg ${
                                    isComplete 
                                      ? 'bg-emerald-500 text-slate-950' 
                                      : item.scannedQty > 0 
                                        ? 'bg-blue-500 text-white' 
                                        : 'bg-slate-800 text-slate-300'
                                  }`}>
                                    {item.scannedQty} / {item.requiredQty} fardos
                                  </span>
                                </div>

                                {/* Manual Adjustment Buttons */}
                                <div className="flex gap-1">
                                  <button 
                                    onClick={() => handleManualAdjust(item.productId, -1)}
                                    className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors border border-slate-700 cursor-pointer"
                                    title="Remover 1 fardo"
                                  >
                                    <Minus size={12} />
                                  </button>
                                  <button 
                                    onClick={() => handleManualAdjust(item.productId, 1)}
                                    className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors border border-slate-700 cursor-pointer"
                                    title="Adicionar 1 fardo"
                                  >
                                    <Plus size={12} />
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Custom progress bar and checkmark */}
                            <div className="flex items-center gap-3 mt-3">
                              <div className="flex-1 bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-800">
                                <div 
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isComplete 
                                      ? 'bg-emerald-400' 
                                      : progressPercent > 50 
                                        ? 'bg-blue-400' 
                                        : 'bg-slate-500'
                                  }`}
                                  style={{ width: `${progressPercent}%` }}
                                />
                              </div>
                              <span className="font-mono text-[10px] font-black text-slate-400 w-8 text-right shrink-0">{progressPercent}%</span>
                              {isComplete && (
                                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

              </div>

            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
