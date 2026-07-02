import React, { useState, useEffect } from 'react';
import { 
  Phone, 
  Search, 
  Building2, 
  UserCheck, 
  Copy, 
  Trash2, 
  Plus, 
  Loader2, 
  CheckCircle, 
  Users, 
  ExternalLink,
  Smartphone,
  Mail,
  MapPin,
  ClipboardCheck,
  Building,
  Settings,
  Key,
  Lock,
  Clock,
  History,
  AlertTriangle,
  Check,
  X,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { db } from '../firebase';
import { doc, getDoc, setDoc, onSnapshot } from '../local_firestore';
import { systemConfirm } from '../App';

interface Connection {
  id?: string;
  cnpj: string;
  companyName: string;
  fantasyName: string;
  ownerName: string;
  ownerCpf: string;
  phones: string[];
  emails?: string[];
  address?: string;
  createdAt: string;
}

interface ContactHistoryItem {
  id: string;
  companyName: string;
  cnpj: string;
  ownerName: string;
  contactedPhone: string;
  status: 'SUCCESS' | 'FAILED'; // SUCCESS = Conseguiu Contato, FAILED = Não Conseguiu Contato
  notes: string;
  date: string;
  operator: string;
}

interface ConnectionsManagerProps {
  connections: Connection[];
  onAddConnection: (collectionName: string, data: any) => Promise<any>;
  onDeleteConnection: (collectionName: string, id: string) => Promise<any>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  currentProfile: any;
}

export const ConnectionsManager: React.FC<ConnectionsManagerProps> = ({
  connections,
  onAddConnection,
  onDeleteConnection,
  notify,
  currentProfile
}) => {
  const [cnpjInput, setCnpjInput] = useState('');
  const [isCnpjLoading, setIsCnpjLoading] = useState(false);
  const [cnpjResult, setCnpjResult] = useState<any | null>(null);

  const [isCpfLoading, setIsCpfLoading] = useState(false);
  const [cpfResult, setCpfResult] = useState<any | null>(null);
  const [selectedSocio, setSelectedSocio] = useState<any | null>(null);
  const [phonesFound, setPhonesFound] = useState<string[]>([]);
  const [emailsFound, setEmailsFound] = useState<string[]>([]);

  // FDX Token configuration states
  const [fdxToken, setFdxToken] = useState('afd5fa3e13ac917abeef377f2acb5f6c');
  const [isTokenEditing, setIsTokenEditing] = useState(false);
  const [isSavingToken, setIsSavingToken] = useState(false);

  // ESTADOS DO NOVO FLUXO (CRONÔMETRO, ABAS, HISTÓRICO E OBSERVAÇÕES)
  const [activeSubTab, setActiveSubTab] = useState<'calls' | 'history'>('calls');
  const [activeObservation, setActiveObservation] = useState('');
  const [activeSelectedPhone, setActiveSelectedPhone] = useState('');

  // Histórico de contatos
  const [contactsHistory, setContactsHistory] = useState<ContactHistoryItem[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  // Histórico existente do CNPJ consultado
  const [previousLogsForCnpj, setPreviousLogsForCnpj] = useState<ContactHistoryItem[]>([]);
  const [showHistoryMatchModal, setShowHistoryMatchModal] = useState(false);

  // Variáveis para as regras do Cronômetro de 30 minutos (das 9h às 17h)
  const [remainingSeconds, setRemainingSeconds] = useState<number>(1800);
  const [isExpired, setIsExpired] = useState(false);
  const [currentHourText, setCurrentHourText] = useState('');
  const [isWithinWorkHours, setIsWithinWorkHours] = useState(false);

  // Reset do Cronômetro Geral Compartilhado
  const resetTimerShared = async () => {
    try {
      await setDoc(doc(db, 'settings', 'connections_timer'), {
        last_activity_time: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.error('Erro ao resetar cronômetro geral no Firestore:', err);
    }
  };

  // Carrega histórico de contatos em tempo real com onSnapshot do Firestore (para ser geral!)
  useEffect(() => {
    setIsHistoryLoading(true);
    const unsub = onSnapshot(doc(db, 'settings', 'connections_history'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data && Array.isArray(data.list)) {
          setContactsHistory(data.list);
          
          // Se houver um CNPJ selecionado ou digitado no input, re-atualiza logs correspondentes
          const cleanCnpj = cnpjInput.replace(/\D/g, '');
          if (cleanCnpj.length === 14) {
            const matchedLogs = data.list.filter((item: ContactHistoryItem) => 
              item.cnpj && item.cnpj.replace(/\D/g, '') === cleanCnpj
            );
            setPreviousLogsForCnpj(matchedLogs);
          }
        }
      }
      setIsHistoryLoading(false);
    }, (err) => {
      console.error('Erro ao escutar histórico de ligações:', err);
      setIsHistoryLoading(false);
    });
    return () => unsub();
  }, [cnpjInput]);

  // Monitor de Horário Comercial e ticks do Cronômetro Compartilhado
  useEffect(() => {
    let lastActivityStr: string | null = null;
    
    const unsub = onSnapshot(doc(db, 'settings', 'connections_timer'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data && data.last_activity_time) {
          lastActivityStr = data.last_activity_time;
        }
      }
    });

    const intervalRef = setInterval(() => {
      const now = new Date();
      const currentHour = now.getHours();
      const currentMin = now.getMinutes();
      const currentSec = now.getSeconds();
      const isCommercial = currentHour >= 9 && currentHour < 17;
      
      setIsWithinWorkHours(isCommercial);
      
      const fH = String(currentHour).padStart(2, '0');
      const fM = String(currentMin).padStart(2, '0');
      const fS = String(currentSec).padStart(2, '0');
      setCurrentHourText(`${fH}:${fM}:${fS}`);

      if (isCommercial) {
        if (lastActivityStr) {
          const lastTime = new Date(lastActivityStr).getTime();
          const elapsed = Math.floor((Date.now() - lastTime) / 1000);
          const remain = Math.max(0, 1800 - elapsed);
          setRemainingSeconds(remain);
          setIsExpired(remain <= 0);
        } else {
          setRemainingSeconds(1800);
          setIsExpired(false);
        }
      } else {
        setIsExpired(false); // Fora do expediente comercial não fica vermelho de atraso
      }
    }, 1000);

    return () => {
      unsub();
      clearInterval(intervalRef);
    };
  }, []);

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Salvar registro de contato no Histórico cooperado (Firestore)
  const handleRegisterContactLog = async (status: 'SUCCESS' | 'FAILED') => {
    const companyName = cnpjResult?.razao_social || '';
    const cnpj = cnpjResult?.cnpj || cnpjInput || '';
    const ownerName = selectedSocio?.nome || 'Não identificado';
    
    if (!companyName && !cnpj) {
      notify('Por favor, consulte um CNPJ primeiro para efetuar o registro de observações.', 'error');
      return;
    }

    if (!activeObservation.trim()) {
      notify('Por favor, descreva em Observações como foi o contato com o cliente.', 'error');
      return;
    }

    const phoneToLog = activeSelectedPhone || (phonesFound.length > 0 ? phonesFound[0] : 'Não informado');

    const newLogItem: ContactHistoryItem = {
      id: 'log_' + Math.random().toString(36).substring(2, 11).toUpperCase(),
      companyName: companyName || `CNPJ: ${cnpj}`,
      cnpj,
      ownerName,
      contactedPhone: phoneToLog,
      status, 
      notes: activeObservation.trim(),
      date: new Date().toISOString(),
      operator: currentProfile?.name || 'Operador'
    };

    try {
      const updatedList = [newLogItem, ...contactsHistory];
      await setDoc(doc(db, 'settings', 'connections_history'), { list: updatedList }, { merge: true });
      
      // Limpa os campos de observação
      setActiveObservation('');
      setActiveSelectedPhone('');
      
      // Reseta o cronômetro central compartilhado
      await resetTimerShared();
      
      notify(`Contato registrado com sucesso! O cronômetro geral de 30 min foi reiniciado para toda a equipe.`, 'success');
    } catch (err: any) {
      console.error(err);
      notify('Erro ao salvar no Histórico do Firestore: ' + err.message, 'error');
    }
  };

  // Excluir log do histórico
  const handleDeleteHistoryItem = async (logId: string) => {
    if (!await systemConfirm('Tem certeza que deseja remover este item de histórico permanentemente?')) return;
    try {
      const updatedList = contactsHistory.filter(item => item.id !== logId);
      await setDoc(doc(db, 'settings', 'connections_history'), { list: updatedList }, { merge: true });
      setContactsHistory(updatedList);
      notify('Log de histórico excluído com sucesso.', 'info');
    } catch (err) {
      notify('Erro ao excluir do histórico.', 'error');
    }
  };

  

  // Filtra e limpa números, mantendo apenas números móveis/celulares brasileiros
  const isBrazilianMobile = (p: string) => {
    const digits = p.replace(/\D/g, '');
    let localDigits = digits;
    if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
      localDigits = digits.slice(2);
    }
    
    if (localDigits.length === 11 && localDigits[2] === '9') {
      return true;
    }
    if (localDigits.length === 9 && localDigits[0] === '9') {
      return true;
    }
    return false;
  };

  const getDddByUf = (uf: string): string => {
    const ddds: { [key: string]: string } = {
      SP: '11', RJ: '21', MG: '31', ES: '27',
      PR: '41', SC: '48', RS: '51',
      DF: '61', GO: '62', MT: '65', MS: '67',
      BA: '71', SE: '79', AL: '82', PE: '81', PB: '83', RN: '84', CE: '85', PI: '86', MA: '98',
      TO: '63', PA: '91', AP: '96', AM: '92', RR: '95', AC: '68', RO: '69'
    };
    return ddds[uf?.toUpperCase()] || '11';
  };

  useEffect(() => {
    fetchFdxConfig();
  }, []);

  const fetchFdxConfig = async () => {
    try {
      const res = await fetch('/api/fdx/config');
      if (res.ok) {
        const data = await res.json();
        if (data.token) {
          setFdxToken(data.token);
        }
      }
    } catch (err) {
      console.error('Error fetching FDX config:', err);
    }
  };

  const handleSaveFdxToken = async () => {
    setIsSavingToken(true);
    try {
      const res = await fetch('/api/fdx/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: fdxToken })
      });
      if (res.ok) {
        notify('Token da API FDX atualizado com sucesso!', 'success');
        setIsTokenEditing(false);
      } else {
        throw new Error('Falha ao salvar');
      }
    } catch (err) {
      console.error(err);
      notify('Erro ao salvar token da API FDX.', 'error');
    } finally {
      setIsSavingToken(false);
    }
  };

  // Formata o CNPJ digitado
  const formatCNPJ = (value: string) => {
    const raw = value.replace(/\D/g, '');
    if (raw.length <= 14) {
      setCnpjInput(
        raw
          .replace(/^(\d{2})(\d)/, '$1.$2')
          .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
          .replace(/\.(\d{3})(\d)/, '.$1/$2')
          .replace(/(\d{4})(\d)/, '$1-$2')
      );
    }
  };

  // Função auxiliar de tratamento e extração de contatos (telefones/emails)
  const parseTelephonesAndEmails = (data: any) => {
    let foundPhones: string[] = [];
    let foundEmails: string[] = [];

    if (!data) return { phones: foundPhones, emails: foundEmails };

    const actualData = data.response ? data.response : data;

    if (actualData.HISTORICO_TELEFONE && Array.isArray(actualData.HISTORICO_TELEFONE)) {
      actualData.HISTORICO_TELEFONE.forEach((t: any) => {
        if (typeof t === 'string' && t.trim()) {
          foundPhones.push(t);
        } else if (t && typeof t === 'object') {
          const ddd = String(t.DDD || t.ddd || '').trim();
          const fone = String(t.TELEFONE || t.telefone || t.numero || '').trim();
          if (fone) {
            foundPhones.push(ddd ? `${ddd}${fone}` : fone);
          }
        }
      });
    }

    if (actualData.ULTIMO_TELEFONE && Array.isArray(actualData.ULTIMO_TELEFONE)) {
      actualData.ULTIMO_TELEFONE.forEach((t: any) => {
        if (typeof t === 'string' && t.trim()) {
          foundPhones.push(t);
        } else if (t && typeof t === 'object') {
          const ddd = String(t.DDD || t.ddd || '').trim();
          const fone = String(t.TELEFONE || t.telefone || t.numero || '').trim();
          if (fone) {
            foundPhones.push(ddd ? `${ddd}${fone}` : fone);
          }
        }
      });
    }

    if (actualData.telefones && Array.isArray(actualData.telefones)) {
      actualData.telefones.forEach((t: any) => {
        if (typeof t === 'string') foundPhones.push(t);
        else foundPhones.push(t.numero || t.telefone || (t.ddd ? `${t.ddd}${t.numero || t.fone || ''}` : '') || '');
      });
    }

    if (actualData.contatos && Array.isArray(actualData.contatos)) {
      actualData.contatos.forEach((c: any) => {
        const type = String(c.tipo || '').toLowerCase();
        if (type.includes('tel') || type.includes('cel') || type.includes('fone')) {
          foundPhones.push(c.contato || c.valor || c.numero || '');
        }
      });
    }

    const directKeys = ['telefone', 'celular', 'fone', 'telefone1', 'telefone2', 'whatsapp', 'tel', 'cel', 'TELEFONE', 'CELULAR', 'TELEFONE1', 'TELEFONE2'];
    directKeys.forEach(key => {
      if (actualData[key]) {
        if (typeof actualData[key] === 'string' && actualData[key].trim()) {
          foundPhones.push(actualData[key]);
        } else if (typeof actualData[key] === 'object') {
          if (Array.isArray(actualData[key])) {
            actualData[key].forEach((item: any) => {
              if (typeof item === 'string') foundPhones.push(item);
              else if (item && (item.numero || item.telefone || item.TELEFONE)) {
                foundPhones.push(item.numero || item.telefone || item.TELEFONE);
              }
            });
          } else if (actualData[key].numero || actualData[key].telefone || actualData[key].TELEFONE) {
            foundPhones.push(actualData[key].numero || actualData[key].telefone || actualData[key].TELEFONE);
          }
        }
      }
    });

    if (actualData.EMAILS && Array.isArray(actualData.EMAILS)) {
      actualData.EMAILS.forEach((e: any) => {
        if (typeof e === 'string' && e.trim()) {
          foundEmails.push(e);
        } else if (e && typeof e === 'object') {
          const emailStr = e.EMAIL || e.email || e.endereco || '';
          if (emailStr) foundEmails.push(emailStr);
        }
      });
    }

    if (actualData.emails && Array.isArray(actualData.emails)) {
      actualData.emails.forEach((e: any) => {
        if (typeof e === 'string') foundEmails.push(e);
        else foundEmails.push(e.email || e.endereco || '');
      });
    }

    const emailKeys = ['email', 'email1', 'email2', 'email_principal', 'EMAIL', 'EMAIL1', 'EMAIL2', 'CORREIO_ELETRONICO'];
    emailKeys.forEach(key => {
      if (actualData[key] && typeof actualData[key] === 'string' && actualData[key].trim()) {
        foundEmails.push(actualData[key]);
      }
    });

    const cleanPhones = [...new Set(foundPhones.map(p => String(p).trim()))]
      .filter(p => !!p && isBrazilianMobile(p));

    const cleanEmails = [...new Set(foundEmails.map(e => String(e).trim().toLowerCase()).filter(e => e.includes('@')))];

    return { phones: cleanPhones, emails: cleanEmails };
  };

  // Consulta CNPJ na API e obtém sócios / telefones
  const handleCnpjSearch = async () => {
    const cleanCnpj = cnpjInput.replace(/\D/g, '');
    if (cleanCnpj.length !== 14) {
      notify('Por favor, digite um CNPJ válido com 14 dígitos.', 'error');
      return;
    }

    setIsCnpjLoading(true);
    setCnpjResult(null);
    setCpfResult(null);
    setSelectedSocio(null);
    setPhonesFound([]);
    setEmailsFound([]);

    // Verifica duplicações no histórico de contatos antes de buscar na API fdx
    const matchedLogs = contactsHistory.filter(item => 
      item.cnpj && item.cnpj.replace(/\D/g, '') === cleanCnpj
    );
    if (matchedLogs.length > 0) {
      setPreviousLogsForCnpj(matchedLogs);
      setShowHistoryMatchModal(true);
      notify(`Aviso: Este CNPJ já possui ${matchedLogs.length} registro(s) no Histórico de ligações!`, 'warning');
    } else {
      setPreviousLogsForCnpj([]);
      setShowHistoryMatchModal(false);
    }

    try {
      const res = await fetch(`/api/fdx/cnpj/${cleanCnpj}`);
      
      if (!res.ok) {
        throw new Error('Falha ao buscar dados do CNPJ');
      }

      const data = await res.json();
      const hasEmpresa = data && (data.EMPRESA || data.ESTABELECIMENTO || data.razao_social);
      if (!hasEmpresa || data.status === false || data.response === 'Not exist') {
        notify('CNPJ não encontrado ou indisponível.', 'error');
        setIsCnpjLoading(false);
        return;
      }

      const situacaoRaw = data.ESTABELECIMENTO?.[0]?.SITUACAO_CADASTRAL || data.situacao || data.status_cadastral || 'ATIVA';
      const situacaoMap: { [key: string]: string } = {
        '01': 'NULA',
        '02': 'ATIVA',
        '03': 'SUSPENSA',
        '04': 'INAPTA',
        '08': 'BAIXADA'
      };
      const normalizedSituacao = situacaoMap[situacaoRaw] || situacaoRaw;

      const rawSocios = data.SOCIOS || data.socios || data.qsa || data.quadro_socios_administradores || [];
      const normalizedSocios = rawSocios.map((s: any) => {
        const qualRaw = s.QUALIFICACAO_SOCIO || s.qualificacao || s.funcao || 'Sócio';
        const qualMap: { [key: string]: string } = {
          '49': 'Sócio-Administrador',
          '22': 'Sócio',
          '10': 'Diretor',
          '16': 'Presidente'
        };
        const qual = qualMap[qualRaw] || qualRaw;
        
        return {
          nome: s.NOME_SOCIO || s.nome || s.nome_socio || 'Sócio',
          cpf: s.CNPJ_CPF || s.cpf || s.cnpj || s.cnpj_cpf || '',
          qualificacao: qual
        };
      });

      const logradouroPrefix = data.ESTABELECIMENTO?.[0]?.TIPO_LOGRADOURO ? `${data.ESTABELECIMENTO[0].TIPO_LOGRADOURO} ` : '';
      const normalizedData = {
        razao_social: data.EMPRESA?.[0]?.RAZAO_SOCIAL || data.razao_social || data.nome || data.razao_social_empresa || 'Empresa não identificada',
        nome_fantasia: data.ESTABELECIMENTO?.[0]?.NOME_FANTASIA || data.nome_fantasia || data.fantasia || 'Sem nome fantasia',
        cnpj: data.EMPRESA?.[0]?.CNPJ || data.cnpj || cleanCnpj,
        situacao: normalizedSituacao,
        socios: normalizedSocios,
        logradouro: logradouroPrefix + (data.ESTABELECIMENTO?.[0]?.LOGRADOURO || data.logradouro || data.endereco_logradouro || ''),
        numero: data.ESTABELECIMENTO?.[0]?.NUMERO || data.numero || data.endereco_numero || '',
        bairro: data.ESTABELECIMENTO?.[0]?.BAIRRO || data.bairro || data.endereco_bairro || '',
        municipio: data.ESTABELECIMENTO?.[0]?.MUNICIPIO || data.municipio || data.cidade || '',
        uf: data.ESTABELECIMENTO?.[0]?.UF || data.uf || data.estado || ''
      };

      setCnpjResult(normalizedData);
      
      let extractedCnpjCpf = '';
      if (normalizedSocios.length > 0) {
        const withDoc = normalizedSocios.find((s: any) => s.cpf && s.cpf.replace(/\D/g, '').length >= 11);
        if (withDoc) {
          extractedCnpjCpf = String(withDoc.cpf).replace(/\D/g, '');
        } else {
          extractedCnpjCpf = String(normalizedSocios[0].cpf || '').replace(/\D/g, '');
        }
      }

      if (extractedCnpjCpf) {
        setIsCpfLoading(true);
        notify('CNPJ encontrado! Consultando telefones e sócios administradores...', 'info');

        try {
          const res2 = await fetch(`/api/fdx/cpf/${extractedCnpjCpf}`);
          if (!res2.ok) {
            throw new Error('Falha ao buscar telefones do responsável');
          }

          const data2 = await res2.json();
          const { phones, emails } = parseTelephonesAndEmails(data2);
          setPhonesFound(phones);
          setEmailsFound(emails);
          setCpfResult({ ...data2, matchedCpf: extractedCnpjCpf });

          const partnerName = data2.response?.DADOS?.NOME || data2.nome || data2.razao_social || (normalizedData.socios[0] ? (normalizedData.socios[0].nome || normalizedData.socios[0].nome_socio) : 'Responsável');
          setSelectedSocio({
            nome: partnerName,
            cpf: extractedCnpjCpf,
            qualificacao: normalizedData.socios[0]?.qualificacao || 'Sócio Administrador'
          });

          // Reinicia cronômetro central de 30 min em tempo real para todos na equipe!
          await resetTimerShared();
          notify('Cadastro e telefones consultados! Cronômetro de 30 min reiniciado com sucesso.', 'success');
        } catch (err2: any) {
          console.error('Error in second API:', err2);
          notify('CNPJ localizado, mas houve um erro ao cruzar telefones.', 'warning');
        } finally {
          setIsCpfLoading(true); // Wait, make sure we set isCpfLoading to false
          setIsCpfLoading(false);
        }
      } else {
        notify('CNPJ consultado! Selecione um sócio abaixo para obter contatos.', 'info');
      }

    } catch (err: any) {
      console.error(err);
      notify('Erro de conexão ao buscar o CNPJ na API FDX.', 'error');
    } finally {
      setIsCnpjLoading(false);
    }
  };

  // Faz a chamada manual de outro sócio escolhido
  const handleCpfSearch = async (socio: any) => {
    const cpfRaw = String(socio.cpf || socio.cnpj || '').replace(/\D/g, '');
    let cpfQuery = cpfRaw;
    if (!cpfQuery) {
      const userCpf = window.prompt(`Informe o CPF completo do sócio ${socio.nome || socio.nome_socio}:`);
      if (!userCpf) return;
      cpfQuery = userCpf.replace(/\D/g, '');
    }

    if (cpfQuery.length !== 11) {
      notify('CPF deve conter exatamente 11 dígitos.', 'error');
      return;
    }

    setIsCpfLoading(true);
    setSelectedSocio(socio);
    setPhonesFound([]);
    setEmailsFound([]);

    try {
      const res = await fetch(`/api/fdx/cpf/${cpfQuery}`);
      if (!res.ok) {
        throw new Error('Falha ao buscar dados do responsável');
      }

      const data = await res.json();
      if (data.status === false || !data) {
        notify('Contato não localizado ou consulta sem retorno.', 'info');
        setIsCpfLoading(false);
        return;
      }

      const { phones, emails } = parseTelephonesAndEmails(data);
      setPhonesFound(phones);
      setEmailsFound(emails);
      setCpfResult({ ...data, matchedCpf: cpfQuery });
      
      await resetTimerShared();
      notify('Telefones localizados! Cronômetro reiniciado com sucesso para toda a equipe.', 'success');
    } catch (err: any) {
      console.error(err);
      notify('Erro de conexão ao buscar telefones do sócio.', 'error');
    } finally {
      setIsCpfLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    notify('Copiado para a área de transferência!', 'success');
  };

  const isRedAlertActive = isExpired && isWithinWorkHours;

  return (
    <div className={`space-y-8 p-6 rounded-[36px] transition-all duration-500 overflow-hidden ${isRedAlertActive ? 'bg-red-50 border-4 border-red-500 animate-pulse' : 'bg-transparent border border-transparent'}`}>
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <Phone className="text-blue-600 animate-bounce" size={28} /> Cadastro & Histórico de Ligações
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            Plataforma corporativa de enriquecimento cadastral, ligações supervisionadas a cada 30 minutos e controle de observações.
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsTokenEditing(!isTokenEditing)}
            className="flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:border-blue-300 hover:bg-blue-50/20 rounded-xl text-xs font-black text-slate-600 hover:text-blue-600 transition-all active:scale-95 shrink-0"
          >
            <Settings size={14} className={isTokenEditing ? "rotate-45 transition-transform" : ""} />
            {isTokenEditing ? 'Ocultar Token API' : 'Token API FDX'}
          </button>
        </div>
      </div>

      {/* Abas Superiores dentro de Ligações */}
      <div className="flex border-b border-slate-200 gap-2">
        <button
          onClick={() => setActiveSubTab('calls')}
          className={`flex items-center gap-2 px-6 py-3.5 text-xs font-black uppercase tracking-wider border-b-2 transition-all ${activeSubTab === 'calls' ? 'border-blue-600 text-blue-600 bg-blue-50/10' : 'border-transparent text-slate-500 hover:text-slate-850'}`}
        >
          <Phone size={14} /> Consultas & Contatos Ativos
        </button>
        <button
          onClick={() => {
            setActiveSubTab('history');
          }}
          className={`flex items-center gap-2 px-6 py-3.5 text-xs font-black uppercase tracking-wider border-b-2 transition-all relative ${activeSubTab === 'history' ? 'border-blue-600 text-blue-600 bg-blue-50/10' : 'border-transparent text-slate-500 hover:text-slate-850'}`}
        >
          <ClipboardCheck size={14} /> Histórico de Contatos ({contactsHistory.length})
          {contactsHistory.length > 0 && (
            <span className="absolute top-2 right-2 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
            </span>
          )}
        </button>
      </div>

      <AnimatePresence>
        {isTokenEditing && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-slate-50 border border-slate-200 rounded-3xl p-5 md:p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-700">
                <Key size={16} className="text-blue-600" />
                <span className="font-extrabold text-xs uppercase tracking-wider">Configurar Token FDX</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                Modifique a chave da API FDX que é usada para obter as sociedades e os telefones cruzados pelo CPF.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 max-w-3xl">
                <div className="relative flex-1">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    placeholder="Cole seu token FDX aqui..."
                    className="w-full pl-11 pr-4 h-12 bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-100 transition-all font-mono text-xs font-bold text-slate-800"
                    value={fdxToken}
                    onChange={(e) => setFdxToken(e.target.value)}
                  />
                </div>
                <button
                  onClick={handleSaveFdxToken}
                  disabled={isSavingToken}
                  className="h-12 px-6 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 shadow-sm"
                >
                  {isSavingToken ? <Loader2 className="animate-spin" size={14} /> : 'Salvar Token'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CONTEÚDO PRINCIPAL DE ACORDO COM A ABA SELECIONADA */}
      {activeSubTab === 'calls' ? (
        <div className={`max-w-4xl mx-auto space-y-6 transition-all duration-500 p-6 rounded-[40px] ${isRedAlertActive ? 'bg-rose-605/5 border border-rose-200/50 shadow-2xl ring-8 ring-rose-200/20' : 'bg-transparent'}`}>
          
          {/* BANNER DE ALERTA GERAL DE ATRASO DO SISTEMA */}
          {isRedAlertActive && (
            <div className="bg-white text-rose-700 p-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 border border-rose-200 shadow-md">
              <div className="flex items-center gap-3">
                <AlertTriangle className="text-rose-600 animate-bounce" size={28} />
                <div className="text-left">
                  <h4 className="text-xs font-black uppercase tracking-wider text-rose-800">⚠️ ALERTA GERAL: LIGAÇÕES ATRASADAS!</h4>
                  <p className="text-[11px] font-bold text-rose-600 uppercase leading-normal">
                    Nenhuma ligação ou consulta foi efetuada nos últimos 30 minutos no horário de atendimento (09h - 17h).
                  </p>
                </div>
              </div>
              <span className="text-xs font-black text-rose-700 bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-100 uppercase tracking-widest animate-pulse">ATRASO ATIVO</span>
            </div>
          )}

          {/* ALERTA DE CNPJ DUPLICADO EM TEMPO REAL */}
          <AnimatePresence>
            {showHistoryMatchModal && previousLogsForCnpj.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="bg-amber-50 border-2 border-amber-300 p-6 rounded-[28px] space-y-4 shadow-md relative text-left"
              >
                <button 
                  onClick={() => setShowHistoryMatchModal(false)}
                  className="absolute top-4 right-4 p-1 rounded-full hover:bg-amber-100 text-amber-700 transition-all"
                  title="Ocultar Alerta"
                >
                  <X size={18} />
                </button>
                <div className="flex items-start gap-3">
                  <AlertTriangle className="text-amber-600 shrink-0 mt-0.5 animate-bounce" size={24} />
                  <div>
                    <h4 className="text-sm font-black text-amber-900 uppercase tracking-wider">⚠️ EMPRESA JÁ CONSULTADA NESTE SISTEMA!</h4>
                    <p className="text-xs text-amber-700 font-semibold leading-tight mt-0.5">
                      Este CNPJ já possui {previousLogsForCnpj.length} registro(s) no histórico de contatos das Ligações. Veja os detalhes abaixo para não ligar duplicado:
                    </p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 gap-3 max-h-60 overflow-y-auto pr-1">
                  {previousLogsForCnpj.map((log) => {
                    const isSuccess = log.status === 'SUCCESS';
                    return (
                      <div key={log.id} className="bg-white p-4 rounded-xl border border-amber-200/60 shadow-xs space-y-2 text-xs text-left">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`px-2.5 py-1 text-[9px] font-black uppercase rounded ${isSuccess ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100'}`}>
                            {isSuccess ? '✔ Contato Concluído com Sucesso' : '✖ Não Conseguiu Contato / Deu Errado'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono font-bold">{new Date(log.date).toLocaleString()}</span>
                        </div>
                        <p className="font-bold text-slate-800">
                          Sócio: <span className="text-slate-650 font-extrabold uppercase">{log.ownerName}</span> ({log.contactedPhone})
                        </p>
                        <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 text-slate-705 font-medium whitespace-pre-line leading-relaxed">
                          {log.notes}
                        </div>
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Registrado por: {log.operator}</p>
                      </div>
                    );
                  })}
                </div>
                
                <div className="flex justify-end gap-2 pt-1 border-t border-amber-200/50">
                  <button
                    onClick={() => setShowHistoryMatchModal(false)}
                    className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black uppercase tracking-wider rounded-lg transition-all active:scale-95 shadow-sm"
                  >
                    Prosseguir mesmo assim
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-6">

            {/* CRONÔMETRO DE LIGAÇÕES DE 30 MINUTOS */}
            <div className={`p-6 rounded-[32px] border flex flex-col sm:flex-row items-center justify-between gap-4 transition-all ${isRedAlertActive ? 'bg-red-600 border-red-700 text-white animate-pulse shadow-lg' : 'bg-blue-50 border-blue-100 text-blue-900 shadow-xs'}`}>
              <div className="flex items-center gap-3">
                <Clock size={24} className={isRedAlertActive ? "text-white" : "text-blue-600 animate-spin-slow"} />
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider">Monitor de Ligações Regulares</h4>
                  <p className="text-xs font-semibold opacity-90 leading-tight">
                    {isWithinWorkHours 
                      ? "Uma ligação ou consulta deve ser feita a cada 30 min no horário comercial (9h às 17h)." 
                      : `Fora do horário de serviço (09h às 17h) • Hora local: ${currentHourText || '--:--:--'}`
                    }
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {isWithinWorkHours ? (
                  <div className={`px-5 py-2 rounded-xl text-lg font-mono font-black border flex items-center gap-2 ${isRedAlertActive ? 'bg-white text-red-600 border-white' : 'bg-blue-600 text-white border-blue-700'}`}>
                    <span>{formatTime(remainingSeconds)}</span>
                  </div>
                ) : (
                  <span className="px-3.5 py-1.5 bg-slate-100 text-slate-500 rounded-lg text-[10px] font-black uppercase tracking-wider border border-slate-200">Pausado</span>
                )}
              </div>
            </div>

            {/* ALERTA DE VENCIMENTO */}
            {isRedAlertActive && (
              <div className="bg-red-500 text-white p-4 rounded-2xl flex items-center gap-2 text-xs font-extrabold uppercase animate-bounce shadow-md">
                <AlertTriangle size={16} />
                <span>Atenção: Faça uma consulta de CNPJ ou registre observações imediatamente para redefinir o alerta!</span>
              </div>
            )}

            {/* CONSULTAR CNPJ EXTERNO */}
            <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
              <h3 className="text-base font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Building size={18} className="text-blue-600" /> Consultar CNPJ Externo
              </h3>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -transparent -translate-y-1/2 text-slate-400" size={20} />
                  <input 
                    type="text"
                    placeholder="00.000.000/0000-00"
                    className="w-full pl-12 pr-4 h-14 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold text-sm tracking-wide text-slate-800"
                    value={cnpjInput}
                    disabled={isCnpjLoading || isCpfLoading}
                    onChange={(e) => formatCNPJ(e.target.value)}
                  />
                </div>
                <button 
                  onClick={handleCnpjSearch}
                  disabled={isCnpjLoading || isCpfLoading || !cnpjInput}
                  className="h-14 px-8 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl flex items-center justify-center gap-2 transition-all hover:scale-[1.02] active:scale-95 shadow-md shadow-blue-100 disabled:opacity-50"
                >
                  {isCnpjLoading || isCpfLoading ? (
                    <Loader2 className="animate-spin" size={20} />
                  ) : (
                    <>Consultar Cadastro</>
                  )}
                </button>
              </div>

              {/* Status Loader */}
              <AnimatePresence>
                {(isCnpjLoading || isCpfLoading) && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="bg-blue-50/50 border border-blue-100 p-6 rounded-2xl flex flex-col items-center justify-center text-center space-y-4"
                  >
                    <Loader2 className="animate-spin text-blue-600" size={32} />
                    <div className="space-y-1">
                      <h4 className="font-extrabold text-blue-950 text-sm">Estruturando dados da sociedade...</h4>
                      <p className="text-xs text-blue-700 max-w-md">
                        Buscando sócios e enriquecendo telefones na base FDX. Isso pode levar alguns segundos.
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Resultado do CNPJ */}
              <AnimatePresence mode="wait">
                {cnpjResult && (
                  <motion.div 
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -15 }}
                    className="space-y-6 pt-4 border-t border-slate-100"
                  >
                    <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest leading-none">Razão Social / Nome</span>
                        <p className="font-extrabold text-slate-800 text-xs uppercase leading-tight truncate">{cnpjResult.razao_social}</p>
                        <p className="text-slate-500 font-medium text-[10px] truncate">{cnpjResult.nome_fantasia}</p>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest leading-none">Situação / Documento</span>
                        <p className="font-mono text-xs font-bold text-slate-700">{cnpjResult.cnpj}</p>
                        <span className={`inline-flex items-center text-[9px] font-black px-2 py-0.5 rounded uppercase ${cnpjResult.situacao.toLowerCase().includes('ativa') ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                          {cnpjResult.situacao}
                        </span>
                      </div>

                      {(cnpjResult.logradouro || cnpjResult.municipio) && (
                        <div className="col-span-1 md:col-span-2 space-y-1 flex items-start gap-2 text-slate-650">
                          <MapPin size={14} className="shrink-0 mt-0.5 text-slate-400" />
                          <p className="text-[11px] font-bold leading-tight uppercase">
                            {cnpjResult.logradouro}, {cnpjResult.numero} • {cnpjResult.bairro} • {cnpjResult.municipio}/{cnpjResult.uf}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Lista de sócio vinculados para consulta extra */}
                    {cnpjResult.socios && cnpjResult.socios.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Sócios Administradores Encontrados (Clique para cruzar telefones):</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {cnpjResult.socios.map((socio: any, sIdx: number) => (
                            <button
                              key={`socio-${sIdx}`}
                              onClick={() => handleCpfSearch(socio)}
                              className={`p-3 border rounded-xl flex items-center justify-between text-left transition-all active:scale-95 ${selectedSocio?.nome === socio.nome ? 'bg-blue-50 border-blue-300 text-blue-900' : 'bg-white border-slate-200 hover:border-slate-350 text-slate-750'}`}
                            >
                              <div>
                                <h5 className="text-xs font-black uppercase leading-tight">{socio.nome}</h5>
                                <span className="text-[9px] font-semibold text-slate-450 uppercase">{socio.qualificacao} {socio.cpf ? `• CPF ${socio.cpf}` : ''}</span>
                              </div>
                              <UserCheck size={14} className="text-blue-500" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Dossiê de Telefones / Contatos do Sócio com botão de excluir individualmente */}
            <AnimatePresence>
              {selectedSocio && (cpfResult || phonesFound.length > 0) && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6"
                >
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-1">Telefones Encontrados</span>
                      <h3 className="text-base font-black text-slate-800 uppercase tracking-tighter">{selectedSocio.nome}</h3>
                      <p className="text-xs font-semibold text-slate-400 mt-0.5">Clique nos botões de cópia ou WhatsApp. Você também pode excluir individualmente.</p>
                    </div>
                  </div>

                  {/* Telefones localizados */}
                  <div className="space-y-4">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Smartphone size={14} className="text-blue-500" /> Números Celulares Ativos ({phonesFound.length})
                    </h4>

                    {phonesFound.length === 0 ? (
                      <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl text-slate-400 text-center italic text-xs font-semibold">
                        Nenhum telefone celular ativo encontrado com o CPF associado de {selectedSocio.nome}.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {phonesFound.map((phone, idx) => (
                          <div 
                            key={`phone-${idx}`} 
                            className="flex items-center justify-between p-3 bg-slate-50 border border-slate-100 rounded-xl hover:bg-blue-50/20 transition-all"
                          >
                            <span className="font-mono text-xs font-extrabold text-slate-700 select-all">{phone}</span>
                            <div className="flex gap-1 shrink-0">
                              <button 
                                onClick={() => copyToClipboard(phone)}
                                className="p-1.5 bg-white border border-slate-200 text-slate-500 hover:text-blue-600 hover:border-blue-200 rounded-lg transition-all"
                                title="Copiar"
                              >
                                <Copy size={11} />
                              </button>
                              <a 
                                href={`https://wa.me/55${phone.replace(/\D/g, '')}`} 
                                target="_blank" 
                                referrerPolicy="no-referrer"
                                className="p-1.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-150 rounded-lg transition-all"
                                title="WhatsApp"
                              >
                                <ExternalLink size={11} />
                              </a>
                              <button
                                onClick={() => {
                                  // Exclui individualmente da listagem atual antes de salvar
                                  setPhonesFound(prev => prev.filter((_, pIdx) => pIdx !== idx));
                                  notify('Telefone ignorado com sucesso.', 'info');
                                }}
                                className="p-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-lg transition-all"
                                title="Ignorar número"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* SEÇÃO REGISTRAR OBSERVAÇÕES E CONTATO (CONSEGUIU OU NÃO CONTATO) */}
            {cnpjResult && (
              <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
                <div>
                  <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest block mb-0.5">Anotações da Ligação</span>
                  <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                    <FileText size={16} className="text-blue-600" /> Registrar Observações do Contato
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Insira as anotações sobre como correu a conversa com a empresa <strong>{cnpjResult.razao_social}</strong>.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10px] font-black uppercase text-slate-400 tracking-wider">Selecione o telefone ligado</label>
                  <div className="flex flex-wrap gap-2">
                    {phonesFound.map((ph) => (
                      <button
                        key={`sel-ph-${ph}`}
                        type="button"
                        onClick={() => setActiveSelectedPhone(ph)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all border flex items-center gap-1.5 ${activeSelectedPhone === ph ? 'bg-blue-600 text-white border-blue-700 shadow-xs' : 'bg-slate-50 hover:bg-slate-100 text-slate-750 border-slate-200'}`}
                      >
                        <Smartphone size={10} />
                        {ph}
                      </button>
                    ))}
                    {phonesFound.length === 0 && (
                      <p className="text-xs italic text-slate-450 font-bold uppercase">Nenhum telefone disponível para ligar.</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10px] font-black uppercase text-slate-400 tracking-wider">Como foi o contato com o cliente?</label>
                  <textarea
                    placeholder="Escreva como foi o contato (Ex: Conversou com o sócio, já tem fornecedor, pediu para retornar na quarta-feira...)"
                    className="w-full p-4 h-28 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-blue-100 transition-all text-xs font-semibold text-slate-800 resize-none leading-relaxed"
                    value={activeObservation}
                    onChange={(e) => setActiveObservation(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <button
                    onClick={() => handleRegisterContactLog('SUCCESS')}
                    className="h-12 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all active:scale-95 flex items-center justify-center gap-2 shadow-sm shadow-emerald-100"
                  >
                    <Check size={16} /> Conseguiu Contato
                  </button>
                  <button
                    onClick={() => handleRegisterContactLog('FAILED')}
                    className="h-12 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all active:scale-95 flex items-center justify-center gap-2 shadow-sm shadow-rose-100"
                  >
                    <X size={16} /> Não Conseguiu Contato
                  </button>
                </div>
              </div>
            )}
          </div>

        </div>
      ) : (
        /* ABA DO HISTÓRICO DE LIGAÇÕES PARALELO */
        <div className="bg-white p-6 md:p-8 rounded-[32px] border border-slate-100 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <ClipboardCheck size={20} className="text-blue-600" /> Histórico de Ligações Registradas
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Acompanhe o comportamento das chamadas, observações documentadas e a taxa de sucesso das conexões registradas no Firestore.
              </p>
            </div>
            
            
          </div>

          {/* Listagem historica */}
          {isHistoryLoading ? (
            <div className="flex flex-col items-center justify-center p-12 text-slate-400 space-y-3">
              <Loader2 className="animate-spin text-blue-600" size={28} />
              <p className="text-xs font-bold uppercase tracking-wider">Acessando registros históricos...</p>
            </div>
          ) : contactsHistory.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-slate-200 rounded-3xl">
              <History className="mx-auto text-slate-300 mb-3" size={40} />
              <p className="text-slate-500 text-sm font-extrabold uppercase tracking-wide">Nenhuma interação registrada ainda</p>
              <p className="text-slate-400 text-xs mt-1 max-w-md mx-auto">
                Ao selecionar um contato, preencher a caixa de notas e clicar em "Conseguiu contato" ou "Não conseguiu contato", as interações aparecerão salvas nesta aba.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {contactsHistory.map((log) => {
                const isSuccess = log.status === 'SUCCESS';
                return (
                  <div 
                    key={log.id}
                    className="p-5 rounded-2xl border border-slate-100 bg-slate-50 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative group"
                  >
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2 md:gap-3">
                        <span className={`px-2.5 py-1 text-[9px] font-black uppercase tracking-wider rounded-lg ${isSuccess ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100'}`}>
                          {isSuccess ? '✔ Conseguiu Contato' : '✖ Não Conseguiu'}
                        </span>
                        <h4 className="font-extrabold text-xs text-slate-800 uppercase">{log.companyName}</h4>
                        <span className="text-[9px] font-mono text-slate-400">{log.cnpj}</span>
                      </div>
                      
                      <div className="text-xs text-slate-600 font-bold bg-white p-3 rounded-xl border border-slate-150 leading-relaxed max-w-3xl whitespace-pre-line">
                        <span className="font-black text-slate-400 text-[10px] uppercase block tracking-wider mb-1">Notas das Observações:</span>
                        {log.notes}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        <span>Discado para Sócio: <strong className="text-slate-600">{log.ownerName}</strong></span>
                        <span>•</span>
                        <span>Telefone: <strong className="text-slate-650 font-mono">{log.contactedPhone}</strong></span>
                        <span>•</span>
                        <span>Operador: <strong className="text-slate-600">{log.operator}</strong></span>
                        <span>•</span>
                        <span>Data: <strong className="text-slate-600">{new Date(log.date).toLocaleString()}</strong></span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteHistoryItem(log.id)}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all shrink-0 self-start md:self-auto border border-transparent hover:border-red-100"
                      title="Deletar registro histórico"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

    </div>
  );
};
