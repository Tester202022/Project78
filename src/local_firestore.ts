// Local Firestore Emulation Layer
// This file replaces 'firebase/firestore' entirely for offline-first, local-only Railway storage.

class MockDocRef {
  constructor(public colName: string, public docId: string) {}
  get id() { return this.docId; }
}

class MockQuery {
  constructor(
    public colName: string,
    public filters: any[] = [],
    public orders: any[] = [],
    public limitVal?: number
  ) {}
}

class LocalDatabase {
  private cache: Record<string, any[]> = {};
  private listeners: Record<string, Set<(snap: any) => void>> = {};
  private initialized = false;
  private isFetching = false;

  constructor() {
    this.startInitialSync();
  }

  private async startInitialSync() {
    if (this.initialized || this.isFetching) return;
    this.isFetching = true;
    try {
      console.log("[LocalFirestore] Carregando dados iniciais do servidor Railway...");
      const res = await fetch("/api/offline/all-data");
      if (res.ok) {
        const data = await res.json();
        for (const [colName, docs] of Object.entries(data)) {
          if (Array.isArray(docs)) {
            this.cache[colName] = docs;
          }
        }
        this.initialized = true;
        console.log("[LocalFirestore] Dados carregados com sucesso! Notificando escutas.");
        this.triggerAllListeners();
      } else {
        console.error("[LocalFirestore] Falha ao ler dados do servidor local:", res.statusText);
      }
    } catch (err) {
      console.error("[LocalFirestore] Erro durante sync de dados iniciais:", err);
    } finally {
      this.isFetching = false;
    }
  }

  public getCollection(colName: string): any[] {
    return this.cache[colName] || [];
  }

  public getDocument(colName: string, docId: string): any | undefined {
    const list = this.getCollection(colName);
    return list.find(d => String(d.id || d._id) === String(docId));
  }

  public async mutate(colName: string, type: 'add' | 'set' | 'update' | 'delete', docId: string, data: any) {
    if (!this.cache[colName]) {
      this.cache[colName] = [];
    }

    const currentList = this.cache[colName];
    const cleanDocId = docId || data.id || data._id || `off_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    if (type === 'add' || type === 'set') {
      const existingIdx = currentList.findIndex(d => String(d.id || d._id) === String(cleanDocId));
      let newItem = { ...data, id: cleanDocId, _id: cleanDocId };
      
      // Handle increments
      for (const [k, v] of Object.entries(newItem)) {
        if (v && typeof v === 'object' && (v as any).__type === 'increment') {
          const existingVal = existingIdx >= 0 ? (currentList[existingIdx][k] || 0) : 0;
          newItem[k] = Number(existingVal) + Number((v as any).value);
        }
      }
      
      if (existingIdx >= 0) {
        currentList[existingIdx] = newItem;
      } else {
        currentList.push(newItem);
      }
    } else if (type === 'update') {
      const existingIdx = currentList.findIndex(d => String(d.id || d._id) === String(cleanDocId));
      if (existingIdx >= 0) {
        let merged = { ...currentList[existingIdx], ...data, id: cleanDocId, _id: cleanDocId };
        
        // Handle increments
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && (v as any).__type === 'increment') {
            const existingVal = currentList[existingIdx][k] || 0;
            merged[k] = Number(existingVal) + Number((v as any).value);
          }
        }
        currentList[existingIdx] = merged;
      } else {
        currentList.push({ ...data, id: cleanDocId, _id: cleanDocId });
      }
    } else if (type === 'delete') {
      this.cache[colName] = currentList.filter(d => String(d.id || d._id) !== String(cleanDocId));
    }

    this.triggerCollectionListeners(colName);

    try {
      await fetch('/api/offline/mutate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collection: colName,
          type,
          id: cleanDocId,
          data
        })
      });
    } catch (err) {
      console.error(`[LocalFirestore] Erro ao enviar mutação para o servidor:`, err);
    }
  }

  public addListener(colName: string, listener: (snap: any) => void) {
    if (!this.listeners[colName]) {
      this.listeners[colName] = new Set();
    }
    this.listeners[colName].add(listener);
    listener(this.makeQuerySnapshot(colName));
  }

  public removeListener(colName: string, listener: (snap: any) => void) {
    if (this.listeners[colName]) {
      this.listeners[colName].delete(listener);
    }
  }

  private triggerCollectionListeners(colName: string) {
    const list = this.listeners[colName];
    if (list) {
      const snapshot = this.makeQuerySnapshot(colName);
      list.forEach(listener => {
        try {
          listener(snapshot);
        } catch (e) {
          console.error(`Error in listener for collection ${colName}:`, e);
        }
      });
    }
  }

  private triggerAllListeners() {
    for (const colName of Object.keys(this.listeners)) {
      this.triggerCollectionListeners(colName);
    }
  }

  public makeQuerySnapshot(colName: string): any {
    const list = this.getCollection(colName);
    return {
      docs: list.map(item => {
        const docId = item.id || item._id || '';
        return {
          id: docId,
          ref: new MockDocRef(colName, docId),
          data: () => item,
          exists: () => true
        };
      }),
      forEach: (callback: any) => {
        list.forEach(item => {
          const docId = item.id || item._id || '';
          callback({
            id: docId,
            ref: new MockDocRef(colName, docId),
            data: () => item,
            exists: () => true
          });
        });
      },
      empty: list.length === 0,
      size: list.length
    };
  }

  public makeDocSnapshot(colName: string, docId: string): any {
    const doc = this.getDocument(colName, docId);
    return {
      id: docId,
      ref: new MockDocRef(colName, docId),
      exists: () => !!doc,
      data: () => doc
    };
  }
}

export const localDbInstance = new LocalDatabase();

export const collection = (db: any, colName: string) => {
  return new MockQuery(colName);
};

export const doc = (dbOrQuery: any, colNameOrDocId: string, docId?: string) => {
  if (docId === undefined) {
    if (dbOrQuery instanceof MockQuery) {
      return new MockDocRef(dbOrQuery.colName, colNameOrDocId);
    }
    return new MockDocRef(dbOrQuery, colNameOrDocId);
  }
  return new MockDocRef(colNameOrDocId, docId);
};

export const query = (baseQuery: MockQuery, ...constraints: any[]) => {
  const q = new MockQuery(baseQuery.colName, [...baseQuery.filters], [...baseQuery.orders], baseQuery.limitVal);
  constraints.forEach(c => {
    if (c.type === 'where') q.filters.push(c);
    if (c.type === 'orderBy') q.orders.push(c);
    if (c.type === 'limit') q.limitVal = c.value;
  });
  return q;
};

export const where = (field: string, op: string, val: any) => {
  return { type: 'where', field, op, value: val };
};

export const orderBy = (field: string, dir: 'asc' | 'desc' = 'asc') => {
  return { type: 'orderBy', field, dir };
};

export const limit = (n: number) => {
  return { type: 'limit', value: n };
};

export const documentId = () => {
  return '__name__';
};

export const getDoc = async (docRef: MockDocRef) => {
  return localDbInstance.makeDocSnapshot(docRef.colName, docRef.docId);
};

export const getDocs = async (target: MockQuery) => {
  const colName = target.colName;
  let docs = [...localDbInstance.getCollection(colName)];
  
  target.filters.forEach((f: any) => {
    docs = docs.filter((item: any) => {
      const id = item.id || item._id || '';
      const val = f.field === '__name__' ? id : item[f.field];
      if (f.op === '==') return val === f.value;
      if (f.op === '>=') return val >= f.value;
      if (f.op === '<=') return val <= f.value;
      return true;
    });
  });

  target.orders.forEach((o: any) => {
    docs.sort((a: any, b: any) => {
      const valA = a[o.field];
      const valB = b[o.field];
      if (valA === undefined || valA === null) return 1;
      if (valB === undefined || valB === null) return -1;
      if (valA < valB) return o.dir === 'asc' ? -1 : 1;
      if (valA > valB) return o.dir === 'asc' ? 1 : -1;
      return 0;
    });
  });

  if (target.limitVal !== undefined) {
    docs = docs.slice(0, target.limitVal);
  }

  return {
    docs: docs.map((item: any) => {
      const docId = item.id || item._id || '';
      return {
        id: docId,
        ref: new MockDocRef(colName, docId),
        data: () => item,
        exists: () => true
      };
    }),
    forEach: (cb: any) => {
      docs.forEach((item: any) => {
        const docId = item.id || item._id || '';
        cb({
          id: docId,
          ref: new MockDocRef(colName, docId),
          data: () => item,
          exists: () => true
        });
      });
    },
    empty: docs.length === 0,
    size: docs.length
  };
};

export const setDoc = async (docRef: MockDocRef, data: any, options?: any) => {
  const merge = options?.merge === true;
  await localDbInstance.mutate(docRef.colName, merge ? 'update' : 'set', docRef.docId, data);
};

export const addDoc = async (q: MockQuery, data: any) => {
  const docId = `off_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  await localDbInstance.mutate(q.colName, 'add', docId, data);
  return new MockDocRef(q.colName, docId);
};

export const updateDoc = async (docRef: MockDocRef, data: any) => {
  await localDbInstance.mutate(docRef.colName, 'update', docRef.docId, data);
};

export const deleteDoc = async (docRef: MockDocRef) => {
  await localDbInstance.mutate(docRef.colName, 'delete', docRef.docId, null);
};

export const onSnapshot = (target: any, callback: any, errorCallback?: any) => {
  if (target instanceof MockDocRef) {
    const colName = target.colName;
    const docId = target.docId;
    const listener = () => {
      callback(localDbInstance.makeDocSnapshot(colName, docId));
    };
    localDbInstance.addListener(colName, listener);
    return () => {
      localDbInstance.removeListener(colName, listener);
    };
  } else {
    const colName = target.colName;
    const listener = () => {
      let docs = [...localDbInstance.getCollection(colName)];
      target.filters.forEach((f: any) => {
        docs = docs.filter((item: any) => {
          const id = item.id || item._id || '';
          const val = f.field === '__name__' ? id : item[f.field];
          if (f.op === '==') return val === f.value;
          if (f.op === '>=') return val >= f.value;
          if (f.op === '<=') return val <= f.value;
          return true;
        });
      });
      target.orders.forEach((o: any) => {
        docs.sort((a: any, b: any) => {
          const valA = a[o.field];
          const valB = b[o.field];
          if (valA === undefined || valA === null) return 1;
          if (valB === undefined || valB === null) return -1;
          if (valA < valB) return o.dir === 'asc' ? -1 : 1;
          if (valA > valB) return o.dir === 'asc' ? 1 : -1;
          return 0;
        });
      });
      if (target.limitVal !== undefined) {
        docs = docs.slice(0, target.limitVal);
      }
      callback({
        docs: docs.map((item: any) => {
          const docId = item.id || item._id || '';
          return {
            id: docId,
            ref: new MockDocRef(colName, docId),
            data: () => item,
            exists: () => true
          };
        }),
        forEach: (cb: any) => {
          docs.forEach((item: any) => {
            const docId = item.id || item._id || '';
            cb({
              id: docId,
              ref: new MockDocRef(colName, docId),
              data: () => item,
              exists: () => true
            });
          });
        },
        empty: docs.length === 0,
        size: docs.length
      });
    };
    localDbInstance.addListener(colName, listener);
    return () => {
      localDbInstance.removeListener(colName, listener);
    };
  }
};

class MockBatch {
  private ops: Array<() => Promise<void>> = [];

  public update(docRef: MockDocRef, data: any) {
    this.ops.push(() => updateDoc(docRef, data));
  }

  public set(docRef: MockDocRef, data: any, options?: any) {
    this.ops.push(() => setDoc(docRef, data, options));
  }

  public delete(docRef: MockDocRef) {
    this.ops.push(() => deleteDoc(docRef));
  }

  public async commit() {
    for (const op of this.ops) {
      await op();
    }
  }
}

export const writeBatch = (db: any) => {
  return new MockBatch();
};

export const runTransaction = async (db: any, updateFunction: any) => {
  const transaction = {
    get: async (docRef: MockDocRef) => {
      return getDoc(docRef);
    },
    update: (docRef: MockDocRef, data: any) => {
      updateDoc(docRef, data);
    },
    set: (docRef: MockDocRef, data: any) => {
      setDoc(docRef, data);
    },
    delete: (docRef: MockDocRef) => {
      deleteDoc(docRef);
    }
  };
  await updateFunction(transaction);
};

export const increment = (n: number) => {
  return { __type: 'increment', value: n };
};

export const serverTimestamp = () => {
  return new Date().toISOString();
};

export class Transaction {}
