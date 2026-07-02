import React, { useState, useRef } from 'react';
import { 
  Database, 
  DownloadCloud, 
  UploadCloud, 
  AlertTriangle, 
  CheckCircle2, 
  X, 
  Loader2, 
  FileJson, 
  RefreshCw, 
  Info,
  ShieldAlert,
  ChevronDown,
  Trash2,
  WifiOff,
  Cloud,
  FileUp,
  FileDown,
  Server
} from 'lucide-react';
import { collection, getDocs, doc, setDoc, deleteDoc, writeBatch } from '../local_firestore';
import { db } from '../firebase';

// Lista das 24 coleções principais do sistema SouPlastic
const COLLECTIONS_TO_BACKUP = [
  { id: 'stock', label: 'Estoque de Materiais' },
  { id: 'clients', label: 'Clientes' },
  { id: 'products', label: 'Produtos' },
  { id: 'labels', label: 'Etiquetas de Lote' },
  { id: 'orders', label: 'Pedidos' },
  { id: 'finance', label: 'Lançamentos Financeiros' },
  { id: 'production', label: 'Ordens de Produção (OP)' },
  { id: 'users', label: 'Usuários' },
  { id: 'system_logs', label: 'Logs de Auditoria' },
  { id: 'daily_production', label: 'Produção Diária' },
  { id: 'quotes', label: 'Orçamentos' },
  { id: 'delivery_notes', label: 'Notas de Entrega' },
  { id: 'reminders', label: 'Lembretes' },
  { id: 'costs', label: 'Custos Operacionais' },
  { id: 'production_logs', label: 'Logs detalhados de Produção' },
  { id: 'boletos', label: 'Histórico de Boletos' },
  { id: 'invoices', label: 'Histórico de Notas Fiscais (NF-e)' },
  { id: 'payments', label: 'Pagamentos Recebidos' },
  { id: 'pricing_groups', label: 'Grupos de Precificação' },
  { id: 'profiles', label: 'Perfis de Usuários' },
  { id: 'activities', label: 'Histórico de Atividades por Perfil' },
  { id: 'connections', label: 'Ligações de Sócios/Telefones' },
  { id: 'stock_lot_codes', label: 'QR Codes de Estoque' },
  { id: 'recycle_bin', label: 'Estoque Lixeira' }
];

// Documentos individuais de configuração na coleção "settings"
const SETTINGS_DOCUMENTS = [
  'reminders',
  'email',
  'operation',
  'connections_data'
];

interface BackupData {
  backupVersion: number;
  exportedAt: string;
  system: string;
  collections: Record<string, any[]>;
  settings: Record<string, any>;
}

interface BackupManagerProps {
  notify: (msg: string, type: 'success' | 'error' | 'info' | 'warning') => void;
  isContingencyMode?: boolean;
  setIsContingencyMode?: (val: boolean) => void;
  loadAllDataFromLocalServer?: () => Promise<void>;
  getLoadedDataSnapshot?: () => any;
}

export const BackupManager: React.FC<BackupManagerProps> = ({ 
  notify,
  isContingencyMode = false,
  setIsContingencyMode,
  loadAllDataFromLocalServer,
  getLoadedDataSnapshot
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [parsedBackup, setParsedBackup] = useState<BackupData | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'clear'>('merge'); // 'merge' ou 'clear' (limpar antes de salvar)
  const [showConfirmationModel, setShowConfirmationModel] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const serverFileInputRef = useRef<HTMLInputElement>(null);

  // States para Contingência Local do Servidor Railway
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState('');
  const [isDownloadingServer, setIsDownloadingServer] = useState(false);
  const [isUploadingServer, setIsUploadingServer] = useState(false);
  const [uploadServerProgress, setUploadServerProgress] = useState('');

  // Sincronizar dados locais salvos no servidor Railway de volta para o Firebase Cloud
  const handleSyncLocalToFirebase = async () => {
    if (isSyncing) return;
    const confirmed = window.confirm("Isso enviará todos os dados armazenados localmente no servidor Railway de volta para o Firebase Cloud, sobrescrevendo os documentos correspondentes na nuvem. Deseja prosseguir?");
    if (!confirmed) return;

    setIsSyncing(true);
    setSyncProgress('Lendo dados do servidor local...');
    try {
      const res = await fetch('/api/offline/all-data');
      if (!res.ok) throw new Error('Erro ao buscar dados do servidor local');
      const allData = await res.json();

      for (const [colName, docs] of Object.entries(allData)) {
        if (Array.isArray(docs)) {
          setSyncProgress(`Sincronizando tabela: ${colName} (${docs.length} itens)...`);
          let count = 0;
          for (const item of docs) {
            if (item.id) {
              await setDoc(doc(db, colName, item.id), item, { merge: true });
              count++;
              if (count % 20 === 0 || count === docs.length) {
                setSyncProgress(`Sincronizando ${colName}: ${count} de ${docs.length} itens salvos no Firebase...`);
              }
            }
          }
        }
      }
      notify('Sincronização com o Firebase concluída com sucesso absoluto!', 'success');
      setSyncProgress('');
    } catch (err: any) {
      console.error('Erro de sincronização:', err);
      notify('Erro durante sincronização: ' + (err.message || err), 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  // Baixar um backup de snapshot diretamente dos arquivos locais do servidor Railway
  const handleDownloadServerDb = async () => {
    setIsDownloadingServer(true);
    try {
      const res = await fetch('/api/offline/all-data');
      if (!res.ok) throw new Error('Erro ao baixar os dados do servidor');
      const allData = await res.json();
      
      const backupWrapper = {
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        system: 'SouPlastic ERP',
        collections: allData,
        settings: {}
      };

      const jsonStr = JSON.stringify(backupWrapper, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = `backup_servidor_offline_souplastic_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      notify('Backup físico do servidor local baixado com sucesso!', 'success');
    } catch (e: any) {
      console.error('Erro ao baixar backup do servidor:', e);
      notify('Falha ao exportar do servidor: ' + e.message, 'error');
    } finally {
      setIsDownloadingServer(false);
    }
  };

  // Restaurar / Importar arquivos de banco de dados offline diretamente no servidor Railway
  const handleServerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    const file = files[0];
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        
        let finalDataToUpload: any = null;
        if (parsed.system === 'SouPlastic ERP' && parsed.collections) {
          finalDataToUpload = { ...parsed.collections };
          if (parsed.settings) {
            finalDataToUpload.settings = Object.keys(parsed.settings).map(key => ({
              id: key,
              ...parsed.settings[key]
            }));
          }
        } else if (parsed && typeof parsed === 'object') {
          finalDataToUpload = parsed;
        }

        if (!finalDataToUpload) {
          notify('Arquivo de backup inválido para o servidor.', 'error');
          return;
        }

        const confirmed = window.confirm(`Deseja realmente carregar estes dados no servidor local Railway? Isso irá sobrescrever todas as informações salvas offline.`);
        if (!confirmed) return;

        setIsUploadingServer(true);
        setUploadServerProgress('Enviando dados para o servidor...');

        const res = await fetch('/api/offline/backup-snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(finalDataToUpload)
        });

        if (!res.ok) throw new Error('Falha no upload do snapshot de backup para o servidor');
        
        notify('Base do servidor local atualizada com absoluto sucesso!', 'success');
        if (loadAllDataFromLocalServer) {
          await loadAllDataFromLocalServer();
        }
      } catch (err: any) {
        console.error('Erro no upload de backup do servidor:', err);
        notify('Erro ao restaurar banco de dados local do servidor: ' + err.message, 'error');
      } finally {
        setIsUploadingServer(false);
        setUploadServerProgress('');
        if (serverFileInputRef.current) serverFileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Exporta o backup usando os dados carregados na memória do navegador (instantâneo e sem cota)
  const handleExportLoadedBackup = () => {
    if (!getLoadedDataSnapshot) {
      notify('Função de captura de dados da memória não disponível.', 'error');
      return;
    }
    
    try {
      const backup = getLoadedDataSnapshot();
      
      const jsonStr = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const hoursStr = String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');
      
      link.href = url;
      link.download = `backup_instantaneo_souplastic_${dateStr}_${hoursStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      URL.revokeObjectURL(url);
      notify('Backup instantâneo (dados da memória) gerado e baixado com sucesso!', 'success');
    } catch (err: any) {
      console.error('Erro na exportação do Backup instantâneo:', err);
      notify(`Falha ao gerar o backup instantâneo: ${err.message || err}`, 'error');
    }
  };

  // 1. Executa o Backup Completo do Sistema
  const handleExportBackup = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportProgress('Iniciando exportação...');
    
    try {
      const backup: BackupData = {
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        system: 'SouPlastic ERP',
        collections: {},
        settings: {}
      };

      // Exporta as coleções principais
      for (const coll of COLLECTIONS_TO_BACKUP) {
        setExportProgress(`Lendo coleção: ${coll.label}...`);
        try {
          const qSnap = await getDocs(collection(db, coll.id));
          const docsList: any[] = [];
          qSnap.forEach((doc) => {
            docsList.push({
              _id: doc.id, // Chave interna para recriar o documento com o mesmo ID
              ...doc.data()
            });
          });
          backup.collections[coll.id] = docsList;
        } catch (collectionErr: any) {
          console.error(`Erro ao ler coleção "${coll.id}":`, collectionErr);
          throw new Error(`Erro ao ler tabela "${coll.label}" (${coll.id}): ${collectionErr.message || collectionErr}`);
        }
      }

      // Exporta os documentos de configurações individuais
      setExportProgress('Lendo configurações globais do sistema...');
      try {
        const settingsSnap = await getDocs(collection(db, 'settings'));
        settingsSnap.forEach((doc) => {
          if (SETTINGS_DOCUMENTS.includes(doc.id)) {
            backup.settings[doc.id] = doc.data();
          }
        });
      } catch (settingsErr: any) {
        console.error('Erro ao ler coleção "settings":', settingsErr);
        throw new Error(`Erro ao ler tabela "Configurações" (settings): ${settingsErr.message || settingsErr}`);
      }

      // Transforma tudo em JSON formatado e gera o arquivo para download
      const jsonStr = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const hoursStr = String(now.getHours()).padStart(2, '0') + 'h' + String(now.getMinutes()).padStart(2, '0');
      
      link.href = url;
      link.download = `backup_completo_souplastic_${dateStr}_${hoursStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      URL.revokeObjectURL(url);
      setExportProgress('');
      notify('Backup do banco de dados gerado e baixado com sucesso!', 'success');
    } catch (err: any) {
      console.error('Erro na exportação do Backup: ', err);
      notify(`Falha ao gerar o backup: ${err.message || err}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // 2. Lê e valida o arquivo JSON de Backup selecionado pelo usuário
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    const file = files[0];
    const reader = new FileReader();
    
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        
        if (!parsed || parsed.system !== 'SouPlastic ERP' || !parsed.collections) {
          notify('Arquivo de backup inválido. Por favor envie um arquivo gerado por este sistema.', 'error');
          if (fileInputRef.current) fileInputRef.current.value = '';
          return;
        }
        
        setParsedBackup(parsed);
        notify('Backup carregado e validado com sucesso! Confira o resumo abaixo para prosseguir.', 'success');
      } catch (err) {
        notify('Erro ao analisar o JSON do arquivo. Verifique se o arquivo não está corrompido.', 'error');
      }
    };
    
    reader.readAsText(file);
  };

  // 3. Executa a restauração (Update ou Clear + Insert) de todos os dados
  const handleRestoreBackup = async () => {
    if (!parsedBackup) return;
    setIsImporting(true);
    setShowConfirmationModel(false);
    
    try {
      if (isContingencyMode) {
        setImportProgress('Enviando dados de backup para o servidor local...');
        
        const snapshot: Record<string, any[]> = { ...parsedBackup.collections };
        if (parsedBackup.settings) {
          snapshot.settings = Object.keys(parsedBackup.settings).map(key => ({
            id: key,
            ...parsedBackup.settings[key]
          }));
        }

        const res = await fetch('/api/offline/backup-snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(snapshot)
        });

        if (!res.ok) throw new Error('Falha no upload do backup para o servidor local');

        setImportProgress('');
        setParsedBackup(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        
        notify('Backup restaurado e gravado com absoluto sucesso no servidor local Railway! A página será recarregada para aplicar.', 'success');
        
        if (loadAllDataFromLocalServer) {
          await loadAllDataFromLocalServer();
        }
        setTimeout(() => {
          window.location.reload();
        }, 2500);
        return;
      }

      // Processa cada coleção que está presente no backup
      for (const collKey of Object.keys(parsedBackup.collections)) {
        const items = parsedBackup.collections[collKey] || [];
        setImportProgress(`Restaurando: ${collKey} (${items.length} itens)...`);
        
        // Se o modo for "clear", primeiro limpamos a coleção do banco atual
        if (restoreMode === 'clear') {
          setImportProgress(`Limpando dados antigos da coleção: ${collKey}...`);
          const currentSnap = await getDocs(collection(db, collKey));
          for (const currentDoc of currentSnap.docs) {
            await deleteDoc(doc(db, collKey, currentDoc.id));
          }
        }

        // Adiciona cada item com o seu ID original
        let processedCount = 0;
        for (const item of items) {
          const { _id, ...cleanData } = item;
          const targetId = _id || item.id;
          if (targetId) {
            await setDoc(doc(db, collKey, targetId), cleanData);
            processedCount++;
            if (processedCount % 20 === 0 || processedCount === items.length) {
              setImportProgress(`Gravando ${collKey}: ${processedCount} de ${items.length} itens salvos...`);
            }
          }
        }
      }

      // Restaura as configurações da coleção "settings"
      if (parsedBackup.settings) {
        setImportProgress('Restaurando configurações do sistema...');
        for (const settingKey of Object.keys(parsedBackup.settings)) {
          const settingData = parsedBackup.settings[settingKey];
          if (settingData) {
            await setDoc(doc(db, 'settings', settingKey), settingData);
          }
        }
      }

      setImportProgress('');
      setParsedBackup(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      
      notify('Dados do sistema restaurados com sucesso absoluto! A página será recarregada para aplicar.', 'success');
      
      // Força recarregamento em 2.5s para forçar recarregamento do firebase state local
      setTimeout(() => {
        window.location.reload();
      }, 2500);
    } catch (err: any) {
      console.error('Erro na restauração do backup:', err);
      notify(`Erro durante a restauração: ${err.message || err}`, 'error');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div id="backup-manager-container" className="bg-white rounded-[40px] border border-slate-100 p-6 md:p-8 shadow-sm space-y-8 select-none">
      
      {/* Cabeçalho */}
      <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
        <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center">
          <Database size={24} />
        </div>
        <div>
          <h2 className="text-xl font-black text-slate-800 uppercase tracking-tighter leading-tight">Backup & Restauração</h2>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-0.5">Gestão de salvar e restaurar banco de dados completo</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Seção de Exportação (Gerar arquivo) */}
        <div className="bg-slate-50/50 p-6 sm:p-8 rounded-[32px] border border-slate-100 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <DownloadCloud size={18} className="text-blue-500" />
              1. Gerar Cópia de Segurança (Backup)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed font-sans font-medium">
              Gere um arquivo contendo todas as tabelas e dados do sistema para segurança. Selecione o método de download instantâneo para evitar limites de cota do Firebase.
            </p>
          </div>

          <div className="space-y-3 pt-2">
            {/* Opção 1: Backup Instantâneo da Memória */}
            <button
              id="btn-export-backup-loaded"
              type="button"
              onClick={handleExportLoadedBackup}
              className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-black uppercase tracking-widest active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 shadow-lg shadow-blue-100"
            >
              <DownloadCloud size={16} /> Baixar Backup Instantâneo (Recomendado)
            </button>
            <p className="text-[10px] text-center text-slate-500 font-bold uppercase tracking-wider">
              ⚡ Rápido, completo e sem consumir cota diária do Firebase
            </p>

            <div className="border-t border-slate-200/60 my-3 pt-3">
              {isExporting ? (
                <div className="flex flex-col gap-2 p-4 bg-blue-50 border border-blue-100 rounded-2xl text-blue-700">
                  <div className="flex items-center gap-3">
                    <Loader2 className="animate-spin" size={18} />
                    <span className="text-xs font-black uppercase tracking-wider">Consultando Firebase Cloud...</span>
                  </div>
                  <p className="text-[10px] text-blue-600 font-bold uppercase tracking-widest pl-7 italic font-mono">{exportProgress}</p>
                </div>
              ) : (
                <button
                  id="btn-export-backup-now"
                  type="button"
                  onClick={handleExportBackup}
                  className="w-full py-3 bg-white border border-slate-200 text-slate-600 rounded-2xl text-xs font-bold uppercase tracking-widest hover:bg-slate-50 hover:text-slate-800 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                >
                  Consultar Nuvem Firebase (Lento)
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Seção de Restauração (Enviar arquivo) */}
        <div className="bg-slate-50/50 p-6 sm:p-8 rounded-[32px] border border-slate-100 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <UploadCloud size={18} className="text-indigo-500" />
              2. Restaurar Dados de Backup
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed font-sans font-medium">
              Selecione um arquivo de backup previamente baixado (`.json`) para restaurar a base de dados inteira do sistema para aquele exato ponto temporal. Você poderá escolher mesclar os itens ou substituir a base antiga completamente.
            </p>
          </div>

          <div className="pt-2">
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileChange} 
              accept=".json" 
              className="hidden" 
            />
            
            <button
              id="btn-trigger-upload-backup"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="w-full py-4 bg-white border border-slate-200 text-slate-700 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 shadow-sm"
            >
              <UploadCloud size={16} className="text-slate-400" /> 
              {parsedBackup ? 'Alterar Arquivo Selecionado' : 'Selecionar Arquivo de Backup'}
            </button>
          </div>
        </div>
      </div>

      {/* Visualizador de Configurações Carregadas do Backup antes de confirmar */}
      {parsedBackup && (
        <div className="border border-slate-200 rounded-[32px] overflow-hidden bg-rose-50/5 p-6 md:p-8 space-y-6">
          <div className="flex justify-between items-start">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 mt-0.5">
                <FileJson size={20} />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-800 uppercase tracking-tight">Cópia Selecionada com Sucesso!</h4>
                <p className="text-xs text-slate-400 font-medium font-mono">Gerado em: {new Date(parsedBackup.exportedAt).toLocaleString('pt-BR')}</p>
              </div>
            </div>
            
            <button 
              onClick={() => {
                setParsedBackup(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="p-1 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Resumo visual rápido */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 space-y-4">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1 leading-none">Conteúdo Encontrado na Cópia:</span>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[160px] overflow-y-auto pr-1">
              {Object.keys(parsedBackup.collections).map((key) => {
                const count = parsedBackup.collections[key]?.length || 0;
                const collName = COLLECTIONS_TO_BACKUP.find(c => c.id === key)?.label || key;
                return (
                  <div key={key} className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex flex-col justify-center">
                    <span className="text-[9px] font-black text-slate-700 uppercase leading-snug line-clamp-1">{collName}</span>
                    <span className="text-xs font-black text-blue-600 mt-0.5">{count.toLocaleString()} registros</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Escolha do Método de Gravação */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setRestoreMode('merge')}
              className={`p-5 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                restoreMode === 'merge'
                  ? 'border-blue-600 bg-blue-50/10 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
              }`}
            >
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-800 tracking-tight leading-none">Modo Seguro: Mesclar e Atualizar</span>
                <p className="text-[10px] text-slate-400 font-medium leading-relaxed font-sans">
                  Insere ou atualiza os registros contidos no backup usando seu ID nativo. Itens criados originalmente após a cópia serão mantidos preservados.
                </p>
              </div>
              <span className={`text-[10px] font-black uppercase tracking-wider mt-4 ${restoreMode === 'merge' ? 'text-blue-600' : 'text-slate-400'}`}>
                {restoreMode === 'merge' ? '✓ Selecionado (Recomendado)' : 'Escolher Mesclagem'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRestoreMode('clear')}
              className={`p-5 rounded-2xl border text-left flex flex-col justify-between transition-all ${
                restoreMode === 'clear'
                  ? 'border-rose-600 bg-rose-50/10 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
              }`}
            >
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase text-slate-800 tracking-tight leading-none">Modo Absoluto: Limpar e Substituir</span>
                <p className="text-[10px] text-slate-400 font-medium leading-relaxed font-sans">
                  Limpa inteiramente todas as coleções que estão descritas no backup antes de inseri-las. Qualquer alteração ou inserção feita após a exportação do backup será apagada.
                </p>
              </div>
              <span className={`text-[10px] font-black uppercase tracking-wider mt-4 ${restoreMode === 'clear' ? 'text-rose-600' : 'text-slate-400'}`}>
                {restoreMode === 'clear' ? '⚠️ Selecionado (Destrutivo)' : 'Escolher Limpeza Total'}
              </span>
            </button>
          </div>

          {/* Botão de Confirmação */}
          <div className="pt-2">
            {isImporting ? (
              <div className="flex flex-col gap-2 p-4 bg-amber-50 border border-amber-100 rounded-2xl text-amber-700">
                <div className="flex items-center gap-3">
                  <Loader2 className="animate-spin" size={18} />
                  <span className="text-xs font-black uppercase tracking-wider">Restaurando dados... POR FAVOR NÃO FECHE O NAVEGADOR</span>
                </div>
                <p className="text-[10px] text-amber-600 font-bold uppercase tracking-widest pl-7 italic font-mono">{importProgress}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirmationModel(true)}
                className={`w-full py-4 text-white rounded-2xl text-xs font-black uppercase tracking-widest active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 shadow-lg ${
                  restoreMode === 'clear' 
                    ? 'bg-rose-600 hover:bg-rose-700 hover:shadow-rose-100' 
                    : 'bg-emerald-600 hover:bg-emerald-700 hover:shadow-emerald-100'
                }`}
              >
                <RefreshCw size={16} /> Restaurar Cópia de Segurança Agora
              </button>
            )}
          </div>
        </div>
      )}

      {/* SEÇÃO EXTRA: BANCO DE DADOS LOCAL DO SERVIDOR RAILWAY */}
      <div className="border-t border-slate-100 pt-8 space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-emerald-50 text-emerald-600">
            <Server size={24} />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-800 uppercase tracking-tight leading-tight">Servidor de Banco de Dados Interno (Railway)</h3>
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-0.5">Operando 100% localmente de forma autônoma e segura</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Status do Servidor Interno */}
          <div className="bg-slate-50/50 p-6 rounded-[32px] border border-slate-100 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Estrutura Ativa</span>
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-black uppercase text-slate-700 tracking-tight">
                  Servidor Railway 100% Ativo
                </span>
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed font-sans">
                O sistema foi migrado com sucesso e está salvando e consultando todas as informações exclusivamente na memória física do seu próprio servidor local na Railway. O Firebase Cloud foi desativado para novas operações, evitando limites de cota e lentidão.
              </p>
            </div>

            <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-800 flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider">✓ Banco de dados local ativo</span>
            </div>
          </div>

          {/* Card 2: Snapshots e Gerenciamento Físico */}
          <div className="bg-slate-50/50 p-6 rounded-[32px] border border-slate-100 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Importação & Exportação Física</span>
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight">Gestão de Snapshots Offline</h4>
              <p className="text-[10px] text-slate-500 leading-relaxed font-sans">
                Para fazer uma cópia de segurança dos dados salvos no servidor local da Railway, baixe o snapshot JSON. Para restaurar ou carregar novos dados no servidor, utilize o botão de carregamento.
              </p>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={handleDownloadServerDb}
                disabled={isDownloadingServer}
                className="flex-1 py-3.5 bg-white border border-slate-200 text-slate-700 rounded-2xl text-[10px] font-black uppercase tracking-wider hover:bg-slate-50 active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-xs"
              >
                {isDownloadingServer ? <Loader2 className="animate-spin" size={14} /> : <FileDown size={14} />}
                Baixar Snapshot Local
              </button>

              <input 
                type="file" 
                ref={serverFileInputRef} 
                onChange={handleServerFileChange} 
                accept=".json" 
                className="hidden" 
              />
              <button
                type="button"
                onClick={() => serverFileInputRef.current?.click()}
                disabled={isUploadingServer}
                className="flex-1 py-3.5 bg-slate-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-wider hover:bg-slate-850 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                {isUploadingServer ? <Loader2 className="animate-spin" size={14} /> : <FileUp size={14} />}
                Carregar Snapshot Local
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Caixa de Aviso de Responsabilidade */}
      <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl flex items-start gap-3">
        <Info className="text-blue-500 shrink-0 mt-0.5" size={18} />
        <div className="space-y-1">
          <h5 className="text-[10px] font-black uppercase text-blue-800 tracking-wider">Aviso de Segurança & Cuidados</h5>
          <p className="text-xs text-blue-700 leading-relaxed font-sans font-medium">
            Seu ERP está operando de forma autônoma no servidor Railway. As alterações são persistidas diretamente no armazenamento físico do servidor. Recomendamos baixar cópias de segurança (Snapshot Local) regularmente e armazená-las de forma segura no seu computador ou nuvem externa.
          </p>
        </div>
      </div>

      {/* Modal de Dupla Confirmação de Segurança */}
      {showConfirmationModel && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[999999]">
          <div className="bg-white rounded-[40px] p-8 max-w-md w-full border border-slate-100 shadow-2xl relative flex flex-col gap-6">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <ShieldAlert size={24} />
            </div>

            <div className="text-center space-y-2">
              <h4 className="text-lg font-black text-slate-800 uppercase tracking-tight">Restauração de Segurança</h4>
              <p className="text-xs text-slate-500 font-medium font-sans leading-relaxed">
                Você escolheu restaurar os dados no modo <strong className="text-slate-800 uppercase">{restoreMode === 'clear' ? 'Limpar e Substituir' : 'Mesclar e Atualizar'}</strong>. 
                {restoreMode === 'clear' ? ' Isso irá exluir todas as faturas, OPs, clientes e registros criados após essa cópia de segurança.' : ' Isso atualizará os registros existentes e criará os ausentes.'} 
                Esta ação é final e irreversível.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowConfirmationModel(false)}
                className="flex-1 py-3 text-xs font-black text-slate-500 bg-slate-100 hover:bg-slate-200 rounded-xl uppercase tracking-wider transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRestoreBackup}
                className={`flex-1 py-3 text-xs font-black text-white rounded-xl uppercase tracking-wider transition-all ${
                  restoreMode === 'clear' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                Sim, Restaurar Dados
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
