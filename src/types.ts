export interface Product {
  id: string; // ID interno (string)
  productCode?: number; // Código automático (1001, 1002...)
  name: string;
  type: 'Sacola' | 'Saco' | 'Envelope' | 'Bobina';
  width: number;
  height: number;
  micra: number;
  color: string;
  weightPerThousand: number; // kg/milheiro
  ncm?: string;
  cfop?: string;
  extrusion: string; // Valor da extrusão
  cutting: string;   // Valor do corte
  materialMix: { materialId: string; percentage: number }[];
  materialType: 'HD' | 'BD' | 'PP' | 'BOPP' | 'REC';
  filmType?: 'Tubular' | 'Folha';
  printType?: 'Liso' | 'Impresso';
  printDescription?: string;
  printName?: string;
  printCores?: string;
  gestaoClickId?: string;
  imageUrl?: string;
  unit?: string;
  unitsPerPack?: number;
  billingType?: string;
}
