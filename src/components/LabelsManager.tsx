import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Tag, 
  Plus, 
  Trash2, 
  Printer, 
  Calendar, 
  Layers, 
  Search, 
  Package, 
  X, 
  Loader2, 
  CheckCircle,
  FileSpreadsheet,
  BarChart2,
  TrendingUp,
  Download,
  Activity
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  CartesianGrid 
} from 'recharts';
import { jsPDF } from 'jspdf';
import { Product } from '../types';
import { db } from '../firebase';
import { doc, setDoc } from '../local_firestore';
import QRCode from 'qrcode';
import { systemConfirm } from '../App';

interface StockLabel {
  id: string;
  productId: string;
  productCode: number;
  productName: string;
  color: string;
  quantity: number;
  entryDate: string; // ISO String or YYYY-MM-DD
  type: 'Estoque';
  createdAt: string;
  serial?: string;
  qrCode?: string;
  fardoSeq?: string;
  unitsPerPack?: number;
  packsPerBale?: number;
  billingType?: string;
  unit?: string;
}

export const drawSingleStockLabel = async (
  doc: any,
  label: any,
  xOffset: number,
  labelWidth: number,
  labelHeight: number,
  qrSize: number,
  qrMarginRight: number,
  yOffset: number = 0,
  config: any = {}
) => {
  const clientFontSizeCfg = config.clientFontSize || 10;
  const productFontSizeCfg = config.productFontSize || 8;

  // Determine margin based on the physical size of this individual label
  const margin = (labelWidth >= 60 && labelHeight >= 40) ? 5 : 3;
  
  // Calculate printable boundaries inside the label
  const px = xOffset + margin;
  const py = yOffset + margin;
  const pw = labelWidth - 2 * margin;
  const ph = labelHeight - 2 * margin;
  
  // Banner/Header Height
  const headerH = Math.max(4, Math.min(10, ph * 0.16));
  
  // Draw primary dark banner background
  doc.setFillColor(15, 23, 42); 
  doc.rect(px, py, pw, headerH, 'F');
  
  // Print Title centered in the banner - Auto shrink font size to fit width perfectly
  doc.setTextColor(255, 255, 255);
  doc.setFont('Helvetica', 'bold');
  const titleText = 'SOUPLASTIC - IDENTIFICADO';
  let titleFontSize = Math.max(4.5, Math.min(8.5, headerH * 1.1));
  doc.setFontSize(titleFontSize);
  let titleWidth = doc.getTextWidth(titleText);
  while (titleWidth > pw - 2 && titleFontSize > 3) {
    titleFontSize -= 0.3;
    doc.setFontSize(titleFontSize);
    titleWidth = doc.getTextWidth(titleText);
  }
  doc.text(titleText, px + pw / 2, py + headerH / 2 + (titleFontSize * 0.3527) / 2, { align: 'center' });
  
  // Draw light border frame around active contents below the header
  doc.setDrawColor(226, 232, 240); 
  doc.setLineWidth(0.25);
  doc.rect(px, py + headerH, pw, ph - headerH);
  
  // Determine if portrait or landscape
  const isPortraitLabel = labelHeight > labelWidth;
  
  const qrCodePayload = label.qrCode || label.id || `SOUPLASTIC:PROD:${label.productId}:${Math.ceil(label.quantity / 50)}:${label.productCode || 'PROD'}:${label.serial || '0000'}`;
  
  if (isPortraitLabel) {
    // --- PORTRAIT LAYOUT ---
    const totalRemainingH = ph - headerH;
    
    const maxQrPossible = Math.min(pw - 1.0, totalRemainingH * 0.65);
    const activeQrSize = Math.min(qrSize, maxQrPossible);
    
    // Center QR Code horizontally
    const qx = px + (pw - activeQrSize) / 2;
    
    // Divide remaining height: 32% for client area, 68% for product description area below
    const remainingTextHeight = totalRemainingH - activeQrSize;
    const clientAreaH = Math.max(4, remainingTextHeight * 0.32);
    const spaceBelow = Math.max(4, remainingTextHeight - clientAreaH);
    
    const clientY = py + headerH;
    const qy = clientY + clientAreaH;
    
    // 1. Render client name (or "ESTOQUE")
    const firstWordClient = String(label.clientName || 'ESTOQUE').split(/\s+/)[0].toUpperCase();
    
    let clientFontSize = clientFontSizeCfg;
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(clientFontSize);
    let clientWidth = doc.getTextWidth(firstWordClient);
    
    while (clientWidth > pw - 2 && clientFontSize > 4) {
      clientFontSize -= 0.5;
      doc.setFontSize(clientFontSize);
      clientWidth = doc.getTextWidth(firstWordClient);
    }
    doc.setTextColor(15, 23, 42);
    doc.text(firstWordClient, px + pw / 2, clientY + clientAreaH / 2 + (clientFontSize * 0.3527) / 2.5, { align: 'center' });
    
    // 2. Render QR Code
    const qrUrl = await QRCode.toDataURL(qrCodePayload, { margin: 1, width: 120 });
    doc.addImage(qrUrl, 'PNG', qx, qy, activeQrSize, activeQrSize);
    
    // 3. Render Product Description below QR Code
    doc.setFont('Helvetica', 'bold');
    let productFontSize = productFontSizeCfg;
    doc.setFontSize(productFontSize);
    doc.setTextColor(15, 23, 42);
    
    let parts = doc.splitTextToSize(String(label.productName || '').toUpperCase(), pw - 2);
    let lineHeightMultiplier = 1.15;
    let totalHeightMm = parts.length * productFontSize * 0.352778 * lineHeightMultiplier;
    
    while ((totalHeightMm > spaceBelow - 0.8) && productFontSize > 3.5) {
      productFontSize -= 0.5;
      doc.setFontSize(productFontSize);
      parts = doc.splitTextToSize(String(label.productName || '').toUpperCase(), pw - 2);
      totalHeightMm = parts.length * productFontSize * 0.352778 * lineHeightMultiplier;
    }
    
    const textStartY = qy + activeQrSize + (spaceBelow - totalHeightMm) / 2 + (productFontSize * 0.352778 * lineHeightMultiplier) / 2;
    doc.text(parts, px + pw / 2, textStartY, { align: 'center' });
    
  } else {
    // --- LANDSCAPE LAYOUT ---
    const totalRemainingH = ph - headerH;
    
    const maxQrPossible = Math.min(pw * 0.45, totalRemainingH - 1.0);
    const activeQrSize = Math.min(qrSize, maxQrPossible);
    
    const safeQrMarginRight = Math.min(qrMarginRight, pw - activeQrSize - 1.0);
    const qx = px + pw - activeQrSize - safeQrMarginRight;
    
    const qy = py + headerH + (totalRemainingH - activeQrSize) / 2;
    
    const qrUrl = await QRCode.toDataURL(qrCodePayload, { margin: 1, width: 120 });
    doc.addImage(qrUrl, 'PNG', qx, qy, activeQrSize, activeQrSize);
    
    const tx = px + 1.0;
    const maxTextW = qx - tx - 2.5;
    
    const clientAreaH = totalRemainingH * 0.30;
    const spaceBelow = totalRemainingH - clientAreaH;
    
    const clientY = py + headerH;
    const productY = clientY + clientAreaH;
    
    // Client name: "ESTOQUE"
    const firstWordClient = String(label.clientName || 'ESTOQUE').split(/\s+/)[0].toUpperCase();
    
    let clientFontSize = clientFontSizeCfg;
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(clientFontSize);
    let clientWidth = doc.getTextWidth(firstWordClient);
    while (clientWidth > maxTextW && clientFontSize > 4) {
      clientFontSize -= 0.5;
      doc.setFontSize(clientFontSize);
      clientWidth = doc.getTextWidth(firstWordClient);
    }
    doc.setTextColor(15, 23, 42);
    doc.text(firstWordClient, tx + maxTextW / 2, clientY + clientAreaH / 2 + (clientFontSize * 0.3527) / 2.5, { align: 'center' });
    
    // Product Description inside left column (wrapped)
    doc.setFont('Helvetica', 'bold');
    let productFontSize = productFontSizeCfg;
    doc.setFontSize(productFontSize);
    doc.setTextColor(15, 23, 42);
    
    let parts = doc.splitTextToSize(String(label.productName || '').toUpperCase(), maxTextW);
    let lineHeightMultiplier = 1.15;
    let totalHeightMm = parts.length * productFontSize * 0.352778 * lineHeightMultiplier;
    
    while ((totalHeightMm > spaceBelow - 0.8) && productFontSize > 3.5) {
      productFontSize -= 0.5;
      doc.setFontSize(productFontSize);
      parts = doc.splitTextToSize(String(label.productName || '').toUpperCase(), maxTextW);
      totalHeightMm = parts.length * productFontSize * 0.352778 * lineHeightMultiplier;
    }
    
    const textStartY = productY + (spaceBelow - totalHeightMm) / 2 + (productFontSize * 0.352778 * lineHeightMultiplier) / 2;
    doc.text(parts, tx + maxTextW / 2, textStartY, { align: 'center' });
  }
};

export const generateStockLabelsPDFDoc = async (
  lbls: any[], 
  config: {
    labelWidth: number;
    labelHeight: number;
    columnLayout?: 'single' | 'double';
    columnGap?: number;
    qrSize: number;
    qrMarginRight: number;
    topMargin?: number;
    pdfPageOrientation?: 'landscape' | 'portrait';
    clientFontSize?: number;
    productFontSize?: number;
  }
) => {
  const { 
    labelWidth = 50, 
    labelHeight = 30, 
    columnLayout = 'double', 
    columnGap = 2, 
    qrSize = 20, 
    qrMarginRight = 5,
    topMargin = 0,
    pdfPageOrientation = 'landscape'
  } = config;
  
  let activeWidth = labelWidth;
  let activeHeight = labelHeight;
  
  if (pdfPageOrientation === 'portrait') {
    activeWidth = Math.min(labelWidth, labelHeight);
    activeHeight = Math.max(labelWidth, labelHeight);
  } else {
    activeWidth = Math.max(labelWidth, labelHeight);
    activeHeight = Math.min(labelWidth, labelHeight);
  }
  
  const isDouble = columnLayout === 'double';
  const pageWidth = activeWidth;
  const pageHeight = isDouble ? (activeHeight * 2 + columnGap) : activeHeight;
  
  const orientation = pageWidth >= pageHeight ? 'l' : 'p';
  
  const doc = new jsPDF({
    orientation: orientation,
    unit: 'mm',
    format: [pageWidth, pageHeight]
  }) as any;
  
  if (isDouble) {
    for (let index = 0; index < lbls.length; index += 2) {
      if (index > 0) {
        doc.addPage([pageWidth, pageHeight], orientation);
      }
      
      const topLbl = lbls[index];
      await drawSingleStockLabel(doc, topLbl, 0, activeWidth, activeHeight, qrSize, qrMarginRight, 0 + topMargin, config);
      
      if (index + 1 < lbls.length) {
        const bottomLbl = lbls[index + 1];
        const bottomOffset = activeHeight + columnGap;
        await drawSingleStockLabel(doc, bottomLbl, 0, activeWidth, activeHeight, qrSize, qrMarginRight, bottomOffset + topMargin, config);
      }
    }
  } else {
    for (let index = 0; index < lbls.length; index++) {
      if (index > 0) {
        doc.addPage([pageWidth, pageHeight], orientation);
      }
      
      const lbl = lbls[index];
      await drawSingleStockLabel(doc, lbl, 0, activeWidth, activeHeight, qrSize, qrMarginRight, topMargin, config);
    }
  }
  
  return doc;
};

const triggerBrowserPrintLocal = (doc: any) => {
  try {
    doc.autoPrint();
  } catch (e) {
    console.warn("autoPrint not supported:", e);
  }
  const pdfBlob = doc.output('blob');
  const pdfUrl = URL.createObjectURL(pdfBlob);
  
  const iframeId = 'souplastic-print-iframe-labels';
  let iframe = document.getElementById(iframeId) as HTMLIFrameElement;
  if (iframe) {
    try {
      document.body.removeChild(iframe);
    } catch (e) {}
  }
  
  iframe = document.createElement('iframe');
  iframe.id = iframeId;
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  iframe.style.zIndex = '-9999';
  iframe.src = pdfUrl;
  
  document.body.appendChild(iframe);
  
  iframe.onload = () => {
    try {
      const iframeWin = iframe.contentWindow;
      if (iframeWin) {
        iframeWin.focus();
        iframeWin.print();
      }
    } catch (err: any) {
      console.warn("Direct iframe print blocked due to secure/sandbox origin context. Falling back to trigger click open:", err.message);
      try {
        const link = document.createElement('a');
        link.href = pdfUrl;
        link.target = '_blank';
        link.click();
      } catch (clickErr) {
        console.warn("Fallback click flow failed:", clickErr);
      }
    }
  };
};

interface LabelsManagerProps {
  products: Product[];
  labels: StockLabel[];
  onAddItem: (collection: string, data: any) => Promise<any>;
  onDeleteItem: (collection: string, id: string) => Promise<any>;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  labelConfig?: any;
}

export function LabelsManager({ 
  products, 
  labels, 
  onAddItem, 
  onDeleteItem, 
  notify,
  labelConfig
}: LabelsManagerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLabelsIds, setSelectedLabelsIds] = useState<string[]>([]);
  
  // Custom Daily Production states
  const [activeSubTab, setActiveSubTab] = useState<'gerar' | 'producao'>('gerar');
  const [selectedProdDate, setSelectedProdDate] = useState<string>(new Date().toISOString().split('T')[0]);

  // Modals state
  const [isSimpleProductModalOpen, setIsSimpleProductModalOpen] = useState(false);
  const [isGenerateLabelModalOpen, setIsGenerateLabelModalOpen] = useState(false);
  
  // Forms state
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Simple Product Form State
  const [simpleProduct, setSimpleProduct] = useState({
    name: '',
    color: '',
    quantity: ''
  });

  // Generate Label Form State
  const [selectedProductId, setSelectedProductId] = useState('');
  const [labelQuantity, setLabelQuantity] = useState('');
  const [unitsPerPack, setUnitsPerPack] = useState('50');
  const [packsPerBale, setPacksPerBale] = useState('20');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().split('T')[0]);

  // Daily Production grouping by entryDate and product
  const productionByDate = useMemo(() => {
    const map: { 
      [date: string]: { 
        [prodKey: string]: { 
          productCode: string;
          productName: string;
          color: string;
          labelCount: number;
          totalQty: number;
          unitsPerPack: number;
          packsPerBale: number;
          labels: StockLabel[];
        }
      } 
    } = {};

    labels.forEach((label) => {
      // Use label entryDate, split createdAt, or today's date
      const date = label.entryDate || label.createdAt?.split('T')[0] || new Date().toISOString().split('T')[0];
      if (!map[date]) {
        map[date] = {};
      }

      // Group primarily by productCode, fallback to productName
      const key = label.productId || label.productCode ? String(label.productCode || label.productId) : label.productName;
      if (!map[date][key]) {
        map[date][key] = {
          productCode: String(label.productCode || '---'),
          productName: label.productName,
          color: label.color || 'N/A',
          labelCount: 0,
          totalQty: 0,
          unitsPerPack: label.unitsPerPack || 50,
          packsPerBale: label.packsPerBale || 20,
          labels: []
        };
      }

      map[date][key].labelCount += 1;
      map[date][key].totalQty += (Number(label.quantity) || 0);
      map[date][key].labels.push(label);
    });

    return map;
  }, [labels]);

  const productionDates = useMemo(() => {
    return Object.keys(productionByDate).sort((a, b) => b.localeCompare(a));
  }, [productionByDate]);

  // Adjust default date to newest production date if none exist for today
  useEffect(() => {
    if (productionDates.length > 0 && !productionByDate[selectedProdDate]) {
      setSelectedProdDate(productionDates[0]);
    }
  }, [productionDates]);

  // Analytics for the selected production date
  const selectedDateData = useMemo(() => {
    // Lookup weights per thousand from products
    const productWeightMap: { [key: string]: number } = {};
    products.forEach(p => {
      if (p.id) {
        productWeightMap[p.id] = p.weightPerThousand || 0;
      }
      if (p.productCode) {
        productWeightMap[String(p.productCode)] = p.weightPerThousand || 0;
      }
    });

    const dayData = productionByDate[selectedProdDate] || {};
    const rawItems = Object.values(dayData) as { 
      productCode: string; 
      productName: string; 
      color: string; 
      labelCount: number; 
      totalQty: number; 
      unitsPerPack: number; 
      packsPerBale: number; 
      labels: StockLabel[]; 
    }[];

    const items = rawItems.map(item => {
      const firstLabel = item.labels && item.labels.length > 0 ? item.labels[0] : null;
      const weightPerThousand = firstLabel 
        ? (productWeightMap[firstLabel.productId] || productWeightMap[String(firstLabel.productCode)] || 0)
        : (productWeightMap[item.productCode] || 0);
      const totalWeightKg = (weightPerThousand * (item.totalQty || 0)) / 1000;

      return {
        ...item,
        weightPerThousand,
        totalWeightKg
      };
    });
    
    const totalQty = items.reduce((sum, item) => sum + item.totalQty, 0);
    const totalBales = items.reduce((sum, item) => sum + item.labelCount, 0);
    const uniqueProductsCount = items.length;
    const totalWeightKg = items.reduce((sum, item) => sum + item.totalWeightKg, 0);
    
    return {
      items: items.sort((a, b) => b.totalWeightKg - a.totalWeightKg),
      totalQty,
      totalBales,
      uniqueProductsCount,
      totalWeightKg
    };
  }, [productionByDate, selectedProdDate, products]);

  // CSV Exporter for daily production
  const handleExportCSV = () => {
    try {
      const items = selectedDateData.items;
      if (items.length === 0) {
        notify("Nenhum registro de produção disponível para exportar na data selecionada.", "info");
        return;
      }
      
      const headers = ['Data de Saida/Entrada', 'Produto / Descricao', 'Quantidade (un)', 'Peso Estimado (kg)'];
      const rows = items.map(item => [
        selectedProdDate,
        item.productName,
        item.totalQty,
        item.totalWeightKg.toFixed(2)
      ]);
      
      const csvContent = "data:text/csv;charset=utf-8,\uFEFF" 
        + [headers.join(';'), ...rows.map(e => e.join(';'))].join('\n');
      
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `producao_diaria_etiquetas_${selectedProdDate}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      notify("Planilha de produção diária exportada com sucesso!", "success");
    } catch (err: any) {
      notify("Erro ao gerar planilha CSV: " + err.message, "error");
    }
  };

  // Reprint whole day lot for a specific product
  const handlePrintDayGroup = async (groupLabels: StockLabel[]) => {
    try {
      const configObj = labelConfig || { 
        labelWidth: 50, 
        labelHeight: 30, 
        columnLayout: 'double', 
        columnGap: 2, 
        qrSize: 20, 
        qrMarginRight: 5, 
        outputMethod: 'print',
        clientFontSize: 10,
        productFontSize: 8,
        pdfPageOrientation: 'landscape'
      };
      
      const doc = await generateStockLabelsPDFDoc(groupLabels, configObj);
      
      if (configObj.outputMethod === 'print') {
        triggerBrowserPrintLocal(doc);
        notify(`${groupLabels.length} etiquetas de fardos enviadas direto para a fila de impressão!`, "success");
      } else {
        const pdfResult = doc.output('bloburl');
        window.open(pdfResult, '_blank');
        notify(`${groupLabels.length} etiquetas abertas no navegador com sucesso!`, "success");
      }
    } catch (err: any) {
      notify("Erro ao reimprimir grupo de etiquetas: " + err.message, "error");
    }
  };

  // Filter labels
  const filteredLabels = useMemo(() => {
    // Only labels that have type 'Estoque' or were assigned to orders ('Pedido')
    return labels
      .filter((l) => {
        const matchesType = l.type === 'Estoque' || l.type === 'Pedido';
        const matchesSearch = 
          String(l.productCode || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          String(l.productName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          String(l.color || '').toLowerCase().includes(searchTerm.toLowerCase());
        return matchesType && matchesSearch;
      });
  }, [labels, searchTerm]);

  // Metrics
  const metrics = useMemo(() => {
    const totalQty = filteredLabels.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    const uniqueCodes = new Set(filteredLabels.map(l => l.productCode)).size;
    return {
      totalLabels: filteredLabels.length,
      totalQuantity: totalQty,
      uniqueProducts: uniqueCodes
    };
  }, [filteredLabels]);

  // Quick Product Simple Registration Submission
  const handleSimpleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!simpleProduct.name.trim()) {
      notify("Informe o nome do produto.", "error");
      return;
    }
    if (!simpleProduct.color.trim()) {
      notify("Informe a cor do produto.", "error");
      return;
    }
    const qty = Number(simpleProduct.quantity);
    if (isNaN(qty) || qty <= 0) {
      notify("Informe uma quantidade válida maior que zero.", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Generate code for the new product
      const nextCode = products.length > 0 ? Math.max(...products.map(p => p.productCode || 1000)) + 1 : 1001;
      
      const pName = simpleProduct.name.toUpperCase().trim();
      const pColor = simpleProduct.color.toUpperCase().trim();
      
      // 2. Draft complete Product payload to keep schema happy
      const productPayload: Omit<Product, 'id'> & { createdAt: string; density: number } = {
        name: `${pName} ${pColor}`.trim(),
        productCode: nextCode,
        type: 'Sacola' as const, // default
        width: 0,
        height: 0,
        micra: 0,
        color: pColor,
        weightPerThousand: 0,
        extrusion: 'SIMPLES',
        cutting: 'PADRÃO',
        materialMix: [],
        materialType: 'HD' as const,
        filmType: 'Tubular',
        printType: 'Liso',
        printDescription: 'LISO',
        ncm: '39232910',
        cfop: '5101',
        density: 0.92,
        createdAt: new Date().toISOString()
      };

      // 3. Add to Firestore 'products'
      const addedProduct = await onAddItem('products', productPayload);
      if (!addedProduct || !addedProduct.id) {
        throw new Error("Erro ao salvar produto no banco.");
      }

      // 4. Automatically generate a unique serial and QR Code payload
      const serial = Array.from({ length: 8 }).map(() => "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".charAt(Math.floor(Math.random() * 36))).join('');
      const defaultUnitsPack = 50;
      const defaultPacksBale = Math.ceil(qty / defaultUnitsPack);
      const payloadString = `SP:${serial}`;

      // Register in stock_lot_codes
      await setDoc(doc(db, 'stock_lot_codes', payloadString), {
        qrCode: payloadString,
        serial: serial,
        productId: addedProduct.id,
        productName: productPayload.name,
        productCode: nextCode,
        packagesQuantity: defaultPacksBale,
        status: 'Aguardando',
        printedAt: new Date().toISOString(),
        scannedOrderId: ''
      });

      const isSimpleProductKg = pName.includes('KG') || pName.includes('QUILO') || pName.includes('BOBINA') || pName.startsWith('BV ') || pName.startsWith('BV(') || pName === 'BV';
      const labelPayload: Omit<StockLabel, 'id'> = {
        productId: addedProduct.id,
        productCode: nextCode,
        productName: productPayload.name,
        color: pColor,
        quantity: qty,
        entryDate: new Date().toISOString().split('T')[0],
        type: 'Estoque',
        serial: serial,
        qrCode: payloadString,
        fardoSeq: '1 de 1',
        unitsPerPack: defaultUnitsPack,
        packsPerBale: defaultPacksBale,
        billingType: isSimpleProductKg ? 'kg' : 'unidade',
        unit: isSimpleProductKg ? 'KG' : 'UN.',
        createdAt: new Date().toISOString()
      };

      await onAddItem('labels', labelPayload);

      // 5. Optionally seed the current finished stock inventory
      await onAddItem('stock', {
        productId: addedProduct.id,
        name: productPayload.name,
        category: 'Produtos Acabados',
        quantity: qty,
        unit: 'UNID.',
        minQuantity: 0,
        location: 'Expedição',
        lastUpdate: new Date().toISOString()
      });

      notify(`Sucesso: Produto #${nextCode} e etiqueta de estoque gerados!`, "success");
      
      // Cleanup
      setSimpleProduct({ name: '', color: '', quantity: '' });
      setIsSimpleProductModalOpen(false);
    } catch (err: any) {
      console.error(err);
      notify("Erro: " + (err.message || "Tente novamente"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Generate Label for Existing Product
  const handleGenerateLabelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!selectedProductId) {
      notify("Selecione um produto cadastrado.", "error");
      return;
    }
    const qty = Number(labelQuantity);
    if (isNaN(qty) || qty <= 0) {
      notify("Informe uma quantidade válida.", "error");
      return;
    }
    if (!entryDate) {
      notify("Selecione a data de entrada.", "error");
      return;
    }

    const selectedProd = products.find(p => p.id === selectedProductId);
    if (!selectedProd) {
      notify("Produto selecionado inválido.", "error");
      return;
    }

    const unitsPerPack_num = Math.max(1, Number(unitsPerPack) || 50);
    const packsPerBale_num = Math.max(1, Number(packsPerBale) || 20);
    const baleCapacity = unitsPerPack_num * packsPerBale_num;
    const totalPackages = Math.ceil(qty / unitsPerPack_num);
    const totalBales = Math.ceil(totalPackages / packsPerBale_num);

    setIsSubmitting(true);
    try {
      let remainingBags = qty;

      for (let i = 1; i <= totalBales; i++) {
        const currentFardoQty = Math.min(baleCapacity, remainingBags);
        const serial = Array.from({ length: 8 }).map(() => "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".charAt(Math.floor(Math.random() * 36))).join('');
        const currentFardoPackages = Math.ceil(currentFardoQty / unitsPerPack_num);
        const payloadString = `SP:${serial}`;

        // Register in stock_lot_codes
        await setDoc(doc(db, 'stock_lot_codes', payloadString), {
          qrCode: payloadString,
          serial: serial,
          productId: selectedProd.id,
          productName: selectedProd.name,
          productCode: selectedProd.productCode || '---',
          packagesQuantity: currentFardoPackages,
          status: 'Aguardando',
          printedAt: new Date().toISOString(),
          scannedOrderId: ''
        });

        // Register in labels
        await onAddItem('labels', {
          productId: selectedProd.id,
          productCode: selectedProd.productCode || 0,
          productName: selectedProd.name,
          color: (selectedProd.color || 'N/A').toUpperCase(),
          quantity: currentFardoQty,
          entryDate: entryDate,
          type: 'Estoque',
          serial: serial,
          qrCode: payloadString,
          fardoSeq: `${i} de ${totalBales}`,
          unitsPerPack: unitsPerPack_num,
          packsPerBale: packsPerBale_num,
          billingType: selectedProd.billingType || (String(selectedProd.unit || '').toUpperCase() === 'KG' ? 'kg' : (String(selectedProd.unit || '').toUpperCase() === 'PCT' ? 'pacote' : 'unidade')),
          unit: selectedProd.unit || '',
          createdAt: new Date().toISOString()
        });

        remainingBags -= currentFardoQty;
      }

      notify(`${totalBales} etiquetas de fardo de estoque geradas com sucesso!`, "success");
      
      // Clean up
      setSelectedProductId('');
      setLabelQuantity('');
      setUnitsPerPack('50');
      setPacksPerBale('20');
      setIsGenerateLabelModalOpen(false);
    } catch (err: any) {
      console.error(err);
      notify("Erro ao gerar etiqueta: " + (err.message || "Tente novamente"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete label
  const handleDeleteLabel = async (id: string, code: number) => {
    if (!await systemConfirm("Deseja realmente remover esta etiqueta gerada?")) return false;
    try {
      await onDeleteItem('labels', id);
      notify(`Etiqueta do Produto #${code} removida com sucesso.`, "info");
      return true;
    } catch (err) {
      notify("Erro ao excluir etiqueta.", "error");
      return false;
    }
  };

  // Format fardo sequence fraction format to be 1-indexed (e.g. 1/10)
  const formatFardoSeq = (seq: string | undefined): string => {
    const input = seq || '1 de 1';
    const match = input.match(/(\d+)\s*(?:de|\/)\s*(\d+)/i);
    if (match) {
      const num = parseInt(match[1], 10);
      const den = parseInt(match[2], 10);
      return `${num}/${den}`;
    }
    return '1/1';
  };

  // Get correct label unit suffix
  const getLabelUnit = (lbl: StockLabel) => {
    // 1. Direct check on label itself if saved
    if (lbl.billingType) {
      const bType = String(lbl.billingType).toLowerCase();
      if (bType === 'kg') return 'KG';
      if (bType === 'pacote' || bType === 'pct') return 'PCT';
      if (bType === 'unidade' || bType === 'un') return 'UN.';
    }
    if (lbl.unit) {
      const u = String(lbl.unit).toUpperCase();
      if (u === 'KG') return 'KG';
      if (u === 'PCT' || u === 'PACOTE') return 'PCT';
      if (u === 'UN' || u === 'UNID' || u === 'UNIDADE') return 'UN.';
    }

    // 2. Lookup product
    let p = products.find(prod => prod.id === lbl.productId);
    if (!p && lbl.productCode) {
      p = products.find(prod => Number(prod.productCode) === Number(lbl.productCode));
    }
    if (!p && lbl.productName) {
      const normLabel = lbl.productName.trim().toUpperCase();
      p = products.find(prod => prod.name && prod.name.trim().toUpperCase() === normLabel);
    }

    if (p) {
      const isKg = String(p.unit || '').toUpperCase() === 'KG' || String(p.billingType || '').toLowerCase() === 'kg';
      if (isKg) return 'KG';
      const isPct = String(p.unit || '').toUpperCase() === 'PCT' || String(p.unit || '').toUpperCase() === 'PACOTE' || String(p.billingType || '').toLowerCase() === 'pacote';
      if (isPct) return 'PCT';
    }

    // 3. Fallback name checking
    if (lbl.productName) {
      const nameUpper = lbl.productName.toUpperCase();
      if (
        nameUpper.includes('KG') || 
        nameUpper.includes('QUILO') || 
        nameUpper.includes('BOBINA') || 
        nameUpper.startsWith('BV ') || 
        nameUpper.startsWith('BV(') ||
        nameUpper.includes(' BV ') || 
        nameUpper === 'BV' ||
        nameUpper.startsWith('BOB ') ||
        nameUpper.includes(' BOB ') ||
        nameUpper.startsWith('FILME ') ||
        nameUpper.includes(' FILME ')
      ) {
        return 'KG';
      }
    }
    return 'UN.';
  };

  // Delete all selected labels at once
  const handleDeleteSelectedLabels = async () => {
    if (selectedLabelsIds.length === 0) return;
    if (!await systemConfirm(`Deseja realmente remover as ${selectedLabelsIds.length} etiquetas selecionadas?`)) return;
    
    setIsSubmitting(true);
    try {
      let successCount = 0;
      for (const id of selectedLabelsIds) {
        try {
          await onDeleteItem('labels', id);
          successCount++;
        } catch (err) {
          console.error(`Erro ao excluir etiqueta ${id}:`, err);
        }
      }
      setSelectedLabelsIds([]);
      notify(`${successCount} etiquetas removidas com sucesso.`, "info");
    } catch (err) {
      notify("Erro ao excluir etiquetas selecionadas.", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Format Date Helper
  const formatDate = (dateStr: string) => {
    if (!dateStr) return 'N/A';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`; // DD/MM/YYYY
      }
      return new Date(dateStr).toLocaleDateString('pt-BR');
    } catch {
      return dateStr;
    }
  };

  // jsPDF single sticker printer logic (using labelConfig standard settings)
  const handlePrintLabel = async (label: StockLabel) => {
    try {
      const configObj = labelConfig || { 
        labelWidth: 50, 
        labelHeight: 30, 
        columnLayout: 'double', 
        columnGap: 2, 
        qrSize: 20, 
        qrMarginRight: 5, 
        outputMethod: 'print',
        clientFontSize: 10,
        productFontSize: 8,
        pdfPageOrientation: 'landscape'
      };

      const doc = await generateStockLabelsPDFDoc([label], configObj);
      const serialCode = label.serial || '00000000';

      if (configObj.outputMethod === 'print') {
        triggerBrowserPrintLocal(doc);
        notify(`Etiqueta de fardo #${serialCode} enviada para impressão!`, "success");
      } else {
        const pdfResult = doc.output('bloburl');
        window.open(pdfResult, '_blank');
        notify(`Etiqueta de fardo #${serialCode} aberta no navegador com sucesso!`, "success");
      }
    } catch (err: any) {
      console.error(err);
      notify("Erro ao gerar PDF da etiqueta: " + (err.message || 'Tente novamente'), "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Tab Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <span className="bg-blue-50 text-blue-600 font-bold text-[10px] uppercase tracking-widest px-3 py-1 rounded-full">
            Etiquetas & Estoque Rápido
          </span>
          <h2 className="text-2xl font-black text-slate-800 tracking-tight uppercase mt-2">
            Controle de Etiquetas Geradas
          </h2>
          <p className="text-xs font-semibold text-slate-400 mt-1 uppercase">
            Acompanhe as etiquetas de estoque criadas no cadastro simples ou geradas para produtos existentes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsSimpleProductModalOpen(true)}
            className="flex items-center gap-2 bg-blue-600 text-white rounded-2xl px-5 py-3 text-xs font-black uppercase tracking-wider shadow-lg shadow-blue-100 hover:bg-blue-700 transition"
          >
            <Plus size={16} />
            Cadastrar Produto Simples
          </button>
          
          <button
            onClick={() => setIsGenerateLabelModalOpen(true)}
            className="flex items-center gap-2 bg-slate-50 text-slate-700 hover:bg-slate-100 rounded-2xl px-5 py-3 text-xs font-black uppercase tracking-wider transition border border-slate-200"
          >
            <Layers size={16} />
            Gerar para Existente
          </button>
        </div>
      </div>

      {/* Sub-Tab Navigation Switcher */}
      <div className="flex gap-1.5 p-1 bg-slate-100 rounded-2xl w-full sm:w-fit font-sans">
        <button
          onClick={() => setActiveSubTab('gerar')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer select-none ${
            activeSubTab === 'gerar'
              ? 'bg-white text-slate-800 shadow-sm font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Tag size={14} />
          Gerador & Gestão de Etiquetas
        </button>
        <button
          onClick={() => setActiveSubTab('producao')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer select-none ${
            activeSubTab === 'producao'
              ? 'bg-white text-slate-800 shadow-sm font-black'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <BarChart2 size={14} />
          Produção Diária (Etiquetas)
        </button>
      </div>

      {activeSubTab === 'gerar' ? (
        <>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            <Tag size={20} />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Etiquetas Geradas</p>
            <h3 className="text-lg font-black text-slate-800">{metrics.totalLabels} unid.</h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <Package size={20} />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Quantidade Total</p>
            <h3 className="text-lg font-black text-slate-800">{metrics.totalQuantity.toLocaleString('pt-BR')} un.</h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
            <Layers size={20} />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Produtos Distintos</p>
            <h3 className="text-lg font-black text-slate-800">{metrics.uniqueProducts} itens</h3>
          </div>
        </div>
      </div>

      {/* Filters Area */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400 pointer-events-none">
            <Search size={16} />
          </span>
          <input
            type="text"
            placeholder="Buscar por código, nome, cor..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-blue-500 transition uppercase"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto justify-end">
          {selectedLabelsIds.length > 0 && (
            <button
              onClick={handleDeleteSelectedLabels}
              className="inline-flex items-center gap-1.5 text-[10px] bg-red-50 hover:bg-red-100 text-red-700 px-3 py-2 border border-red-200/50 rounded-xl font-black uppercase tracking-wider transition-all cursor-pointer hover:scale-[1.02] active:scale-95"
            >
              <Trash2 size={12} /> Excluir Selecionadas ({selectedLabelsIds.length})
            </button>
          )}
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2 italic">
            Exibindo {filteredLabels.length} etiquetas geradas
          </p>
        </div>
      </div>

      {/* Label List (Compact Table Layout) */}
      {filteredLabels.length === 0 ? (
        <div className="bg-white p-16 rounded-3xl border border-dashed border-slate-250 text-center flex flex-col items-center justify-center space-y-3">
          <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-2xl text-slate-400">
            <Tag size={32} />
          </div>
          <h3 className="text-md font-black text-slate-800 uppercase tracking-tight">Nenhuma etiqueta encontrada</h3>
          <p className="text-xs text-slate-400 max-w-sm">
            Nenhuma etiqueta para este filtro. Cadastre um produto simples ou gere etiquetas de controle para movimentar o estoque.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[24px] border border-slate-150 shadow-sm bg-white">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50 text-slate-400 font-extrabold text-[10px] uppercase tracking-wider border-b border-slate-200">
                <th className="py-3.5 px-4 font-black text-center w-10">
                  <input 
                    type="checkbox"
                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                    checked={filteredLabels.length > 0 && selectedLabelsIds.length === filteredLabels.length}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedLabelsIds(filteredLabels.map(l => l.id));
                      } else {
                        setSelectedLabelsIds([]);
                      }
                    }}
                  />
                </th>
                <th className="py-3.5 px-4 font-black">CÓD. FARDO / SERIAL</th>
                <th className="py-3.5 px-4 font-black">PRODUTO</th>
                <th className="py-3.5 px-4 font-black">COR</th>
                <th className="py-3.5 px-4 font-black text-center">SETOR</th>
                <th className="py-3.5 px-4 font-black text-center">QUANTIDADE</th>
                <th className="py-3.5 px-4 font-black text-center">VOL / SEQ</th>
                <th className="py-3.5 px-4 font-black text-center">DATA ENTRADA</th>
                <th className="py-3.5 px-4 font-black text-right">AÇÕES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-semibold text-slate-700">
              {filteredLabels.map((lbl) => {
                const displaySerial = lbl.serial || '---';
                return (
                  <tr key={lbl.id} className="bg-white hover:bg-slate-50/50 transition-colors border-b border-slate-100">
                    <td className="py-4 px-4 text-center w-10">
                      <input 
                        type="checkbox"
                        className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                        checked={selectedLabelsIds.includes(lbl.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedLabelsIds([...selectedLabelsIds, lbl.id]);
                          } else {
                            setSelectedLabelsIds(selectedLabelsIds.filter(id => id !== lbl.id));
                          }
                        }}
                      />
                    </td>
                    <td className="py-4 px-4 font-mono font-black text-slate-500">
                      SERIAL: <span className="text-blue-600">#{displaySerial}</span>
                    </td>
                    <td className="py-4 px-4">
                      <div className="font-extrabold text-slate-900 uppercase leading-none">{lbl.productName}</div>
                      <div className="text-[10px] text-slate-400 mt-1 uppercase font-bold">CÓDIGO: #{lbl.productCode || '---'}</div>
                    </td>
                    <td className="py-4 px-4 uppercase font-black text-slate-500">
                      {lbl.color || 'LISO'}
                    </td>
                    <td className="py-4 px-4 text-center">
                      {lbl.clientName && lbl.clientName !== 'ESTOQUE' ? (
                        <span className="bg-blue-50 text-blue-700 border border-blue-200/60 text-[9px] font-black px-2.5 py-0.5 rounded-lg uppercase tracking-tight shadow-none">
                          {lbl.clientName}
                        </span>
                      ) : (
                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200/60 text-[9px] font-black px-2.5 py-0.5 rounded-lg uppercase tracking-tight shadow-none">
                          ESTOQUE
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-4 text-center font-bold text-slate-800">
                      <span className="font-mono text-sm font-black">{lbl.quantity.toLocaleString('pt-BR')}</span> <span className="text-[10px] text-slate-400 font-black">{getLabelUnit(lbl)}</span>
                    </td>
                    <td className="py-4 px-4 text-center">
                      <span className="bg-slate-100 text-slate-600 text-[10px] font-black px-2 py-0.5 rounded-lg uppercase border border-slate-150">
                        {formatFardoSeq(lbl.fardoSeq)}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-center text-slate-500 font-medium font-sans">
                      {formatDate(lbl.entryDate)}
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handlePrintLabel(lbl)}
                          className="p-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-850 hover:text-white hover:border-slate-850 text-slate-600 rounded-lg flex items-center justify-center transition-all cursor-pointer"
                          title="Imprimir Fardo"
                        >
                          <Printer size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteLabel(lbl.id, lbl.productCode)}
                          className="p-1.5 bg-red-50 hover:bg-red-100 text-red-650 rounded-lg transition-colors cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
        </>
      ) : (
        <div className="space-y-6">
          {/* Row of date picker and export */}
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="text-blue-600" size={18} />
                <span className="text-xs font-black text-slate-500 uppercase tracking-wider">Data de Produção:</span>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {productionDates.length > 0 ? (
                  <select
                    value={selectedProdDate}
                    onChange={(e) => setSelectedProdDate(e.target.value)}
                    className="w-full sm:w-56 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-blue-500 transition-all cursor-pointer font-sans text-slate-850"
                  >
                    {productionDates.map((d) => (
                      <option key={d} value={d}>
                        {formatDate(d)} {d === new Date().toISOString().split('T')[0] ? ' (Hoje)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="date"
                    value={selectedProdDate}
                    onChange={(e) => setSelectedProdDate(e.target.value)}
                    className="w-full sm:w-56 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-blue-500 transition-all font-sans text-slate-850"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleExportCSV}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-650 hover:bg-emerald-700 text-white rounded-2xl px-5 py-3 text-xs font-black uppercase tracking-wider transition shadow-lg shadow-emerald-100 cursor-pointer select-none border-none"
              >
                <Download size={14} /> Exportar Planilha (.CSV)
              </button>
            </div>
          </div>

          {/* Stats KPIs row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                <Calendar size={20} />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dia Produzido</p>
                <h3 className="text-lg font-black text-slate-800">{formatDate(selectedProdDate)}</h3>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
                <Activity size={20} />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Quantidade Total</p>
                <h3 className="text-lg font-black text-slate-800">{selectedDateData.totalQty.toLocaleString('pt-BR')} <span className="text-xs font-bold text-slate-400">un.</span></h3>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
                <Layers size={20} />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Peso Total Estimado</p>
                <h3 className="text-lg font-black text-emerald-700">
                  {selectedDateData.totalWeightKg.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span className="text-xs font-bold">Kg</span>
                </h3>
              </div>
            </div>
          </div>

          {/* Table Breakdown of daily record of production */}
          <div className="bg-white rounded-3xl border border-slate-150 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-md font-black text-slate-800 uppercase tracking-tight">Resumo de Produção e Peso</h3>
                <p className="text-[10px] text-slate-400 uppercase font-bold">Estimativa de Kg baseado no peso por milheiro do cadastro de itens</p>
              </div>
              <span className="bg-blue-50 border border-blue-100 text-blue-700 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full">
                {formatDate(selectedProdDate)}
              </span>
            </div>

            {selectedDateData.items.length === 0 ? (
              <div className="p-16 text-center flex flex-col items-center justify-center space-y-3">
                <div className="w-16 h-16 bg-slate-50 flex items-center justify-center rounded-2xl text-slate-300">
                  <Activity size={32} />
                </div>
                <h3 className="text-xs font-black text-slate-700 uppercase">Nenhuma produção registrada</h3>
                <p className="text-xs text-slate-400 max-w-xs">
                  Não consta nenhuma emissão ou geração de etiquetas nesta data. Use a aba "Gerador & Gestão" para iniciar as impressões diárias de controle.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse border-none">
                  <thead>
                    <tr className="bg-slate-50 text-slate-450 text-[10px] tracking-widest font-extrabold uppercase border-b border-slate-100">
                      <th className="py-4 px-6 border-none">Código do Produto</th>
                      <th className="py-4 px-6 text-center border-none">Quantidade Produzida</th>
                      <th className="py-4 px-6 text-right border-none">Estimativa Peso (Kg)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-sans">
                    {selectedDateData.items.map((item, index) => {
                      return (
                        <tr key={index} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 px-6 font-mono font-bold text-slate-800 border-none">
                            #{item.productCode || '---'}
                          </td>
                          <td className="py-4 px-6 text-center font-black text-slate-900 border-none">
                            {item.totalQty.toLocaleString('pt-BR')} <span className="text-[10px] text-slate-400 font-bold font-sans">un.</span>
                          </td>
                          <td className="py-4 px-6 text-right border-none font-sans">
                            <span className="font-sans text-xs font-black text-slate-850">
                              {item.totalWeightKg.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Kg
                            </span>
                            {item.weightPerThousand > 0 ? (
                              <span className="text-[10px] text-slate-400 block font-normal mt-0.5">
                                ({item.weightPerThousand.toLocaleString('pt-BR')} kg / mil)
                              </span>
                            ) : (
                              <span className="text-[9px] text-amber-650 bg-amber-50 px-1.5 py-0.5 rounded font-bold uppercase mt-0.5 inline-block">
                                Sem peso cadastrado
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Cadastro Simples de Produto e Etiqueta */}
      <AnimatePresence>
        {isSimpleProductModalOpen && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[99999]" onClick={() => setIsSimpleProductModalOpen(false)}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl relative border border-white/20"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg font-black text-slate-900 uppercase tracking-tighter">
                    Cadastro Rápido de Produto
                  </h3>
                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest italic">
                    Gera ficha técnica simplificada + etiqueta de lote
                  </p>
                </div>
                <button
                  onClick={() => setIsSimpleProductModalOpen(false)}
                  className="w-8 h-8 bg-slate-50 hover:bg-red-50 hover:text-red-500 rounded-lg flex items-center justify-center text-slate-400 transition"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSimpleProductSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                    Nome do Produto *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="EX: SACOLA AZUL REFORÇADA DE ESTOQUE"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-xs uppercase outline-none focus:bg-white focus:border-blue-500 transition-all"
                    value={simpleProduct.name}
                    onChange={(e) => setSimpleProduct({ ...simpleProduct, name: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                    Cor *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="EX: BRANCA / TRANSPARENTE"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-xs uppercase outline-none focus:bg-white focus:border-blue-500 transition-all"
                    value={simpleProduct.color}
                    onChange={(e) => setSimpleProduct({ ...simpleProduct, color: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                    Quantidade de Estoque (Lote Inicial) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="EX: 1000"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-xs outline-none focus:bg-white focus:border-blue-500 transition-all"
                    value={simpleProduct.quantity}
                    onChange={(e) => setSimpleProduct({ ...simpleProduct, quantity: e.target.value })}
                  />
                </div>

                <div className="relative pt-2">
                  <div className="w-full p-3 bg-amber-50 border border-amber-100 rounded-xl font-bold text-amber-700 text-[10px] tracking-tight justify-start gap-1">
                    ⚠️ Ao finalizar, o sistema criará o produto sob o próximo código sequencial, registrará o lote no estoque e gerará a respectiva etiqueta na aba Etiquetas.
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white p-3.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-blue-250 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Salvando...
                    </>
                  ) : (
                    <>
                      <CheckCircle size={16} /> Cadastrar e Gerar Etiqueta
                    </>
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: Gerar Etiquetas para Produto Existente */}
      <AnimatePresence>
        {isGenerateLabelModalOpen && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[99999]" onClick={() => setIsGenerateLabelModalOpen(false)}>
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="bg-white rounded-3xl p-6 w-full max-w-md shadow-2xl relative border border-white/20"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg font-black text-slate-900 uppercase tracking-tighter">
                    Gerar Etiqueta de Estoque
                  </h3>
                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest italic">
                    Gera etiqueta avulsa de identificação para um produto existente
                  </p>
                </div>
                <button
                  onClick={() => setIsGenerateLabelModalOpen(false)}
                  className="w-8 h-8 bg-slate-50 hover:bg-red-50 hover:text-red-500 rounded-lg flex items-center justify-center text-slate-400 transition"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleGenerateLabelSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                    Selecionar Produto *
                  </label>
                  <select
                    required
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs uppercase outline-none focus:bg-white focus:border-blue-500 transition-all"
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                  >
                    <option value="">Selecione um produto...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        #{p.productCode} - {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                    Quantidade de Peças *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="EX: 1500"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-xs outline-none focus:bg-white focus:border-blue-500 transition-all"
                    value={labelQuantity}
                    onChange={(e) => setLabelQuantity(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                      Unids. por Pacote *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-xs outline-none focus:bg-white focus:border-blue-500 transition-all"
                      value={unitsPerPack}
                      onChange={(e) => setUnitsPerPack(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                      Pacotes por Fardo *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black text-xs outline-none focus:bg-white focus:border-blue-500 transition-all"
                      value={packsPerBale}
                      onChange={(e) => setPacksPerBale(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
                    Data de Entrada
                  </label>
                  <input
                    type="date"
                    required
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-blue-500 transition-all"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-slate-800 hover:bg-slate-900 text-white p-3.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Gravando...
                    </>
                  ) : (
                    <>
                      <Printer size={16} /> Gerar e Listar Etiqueta
                    </>
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Action Bar for multi-print */}
      <AnimatePresence>
        {selectedLabelsIds.length > 0 && (
          <motion.div 
            initial={{ y: 100, opacity: 0, x: '-50%' }}
            animate={{ y: 0, opacity: 1, x: '-50%' }}
            exit={{ y: 100, opacity: 0, x: '-50%' }}
            className="fixed bottom-6 left-1/2 z-[9999] bg-slate-900 border border-slate-800 px-6 py-4 rounded-2xl flex items-center gap-4 bg-opacity-95 backdrop-blur shadow-2xl text-white font-sans"
          >
            <span className="text-xs font-bold text-slate-300 whitespace-nowrap">
              {selectedLabelsIds.length} {selectedLabelsIds.length === 1 ? 'etiqueta selecionada' : 'etiquetas selecionadas'}
            </span>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  const selectedLabels = labels.filter(l => selectedLabelsIds.includes(l.id));
                  if (selectedLabels.length === 0) return;
                  
                  try {
                    const configObj = labelConfig || { 
                      labelWidth: 50, 
                      labelHeight: 30, 
                      columnLayout: 'double', 
                      columnGap: 2, 
                      qrSize: 20, 
                      qrMarginRight: 5, 
                      outputMethod: 'print',
                      clientFontSize: 10,
                      productFontSize: 8,
                      pdfPageOrientation: 'landscape'
                    };

                    const doc = await generateStockLabelsPDFDoc(selectedLabels, configObj);
                    
                    if (configObj.outputMethod === 'print') {
                      triggerBrowserPrintLocal(doc);
                      notify(`${selectedLabels.length} etiquetas enviadas para a fila de impressão!`, "success");
                    } else {
                      const pdfResult = doc.output('bloburl');
                      window.open(pdfResult, '_blank');
                      notify(`${selectedLabels.length} etiquetas abertas no navegador com sucesso!`, "success");
                    }
                  } catch (err: any) {
                    console.error(err);
                    notify("Erro ao imprimir seleção: " + (err.message || err), "error");
                  }
                }}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition cursor-pointer select-none animate-pulse-once"
              >
                <Printer size={13} /> Imprimir Seleção
              </button>
              <button
                onClick={handleDeleteSelectedLabels}
                className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl px-3 py-2 text-xs font-black uppercase tracking-wider transition cursor-pointer select-none"
              >
                <Trash2 size={13} /> Excluir
              </button>
              <button
                onClick={() => setSelectedLabelsIds([])}
                className="flex items-center gap-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl px-3 py-2 text-xs font-black uppercase tracking-wider transition cursor-pointer select-none"
              >
                Limpar
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
