/* ================= COFIN — CAMADA DE DADOS POSTGRESQL / SUPABASE (FASE 4A) ================= */
(function (globalScope) {
  'use strict';

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const WS_CACHE_PREFIX = 'cofin_ws_cache_';
  const TX_BATCH_SIZE = 200;

  const DEFAULT_CATEGORIES_SEED = [
    { nome: 'Moradia', tipo: 'despesa', subcategorias: ['Aluguel / Condomínio', 'Energia & Água', 'Internet & TV', 'Manutenção'] },
    { nome: 'Alimentação', tipo: 'despesa', subcategorias: ['Supermercado', 'Restaurante', 'Delivery / Lanche', 'Padaria & Café'] },
    { nome: 'Transporte', tipo: 'despesa', subcategorias: ['Combustível', 'Uber / 99 / Táxi', 'Transporte Público', 'Manutenção / IPVA'] },
    { nome: 'Saúde', tipo: 'despesa', subcategorias: ['Farmácia', 'Consultas & Exames', 'Plano de Saúde', 'Academia'] },
    { nome: 'Educação', tipo: 'despesa', subcategorias: ['Cursos & Faculdade', 'Livros & Material'] },
    { nome: 'Lazer', tipo: 'despesa', subcategorias: ['Passeios & Eventos', 'Viagens & Hospedagem', 'Jogos & Hobbies'] },
    { nome: 'Assinaturas', tipo: 'despesa', subcategorias: ['Streaming (Vídeo/Música)', 'Software & Nuvem', 'Clubes & Assinaturas'] },
    { nome: 'Impostos', tipo: 'despesa', subcategorias: ['Impostos & Tributos', 'Taxas & Órgãos Públicos'] },
    { nome: 'Tarifas e Juros', tipo: 'despesa', subcategorias: ['Juros & Multas de Atraso', 'Tarifas Bancárias & Anuidade', 'IOF & Encargos'] },
    { nome: 'Outros', tipo: 'despesa', subcategorias: [] },
    { nome: 'Salário', tipo: 'receita', subcategorias: ['Salário Mensal', '13º & Férias', 'Bônus / PLR'] },
    { nome: 'Freelance', tipo: 'receita', subcategorias: ['Projetos', 'Consultoria'] },
    { nome: 'Investimentos', tipo: 'receita', subcategorias: ['Dividendos / FIIs', 'Rendimentos Renda Fixa'] },
    { nome: 'Renda Extra', tipo: 'receita', subcategorias: ['Cashback & Estornos', 'Vendas & Reembolsos'] },
    { nome: 'Outros', tipo: 'receita', subcategorias: [] }
  ];

  // Estado interno de controle de sincronização e realtime
  const _syncSnapshots = new Map(); // workspaceId -> { accounts: Map, categories: Map, transactions: Map, rules: Map, memory: Map }
  const _debounceTimers = new Map();
  const _syncInFlight = new Map();
  const _lastWriteTimestamp = new Map();
  const _statusListeners = new Set();
  let _realtimeChannel = null;
  let _realtimeWorkspaceId = null;
  let _realtimeDebounce = null;

  /* ================= UTILITÁRIOS ================= */
  function isValidUuid(val) {
    return typeof val === 'string' && UUID_RE.test(val.trim());
  }

  function generateUuid() {
    try {
      if (globalScope.crypto && typeof globalScope.crypto.randomUUID === 'function') {
        return globalScope.crypto.randomUUID();
      }
    } catch (e) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : ((r & 0x3) | 0x8);
      return v.toString(16);
    });
  }

  function normKey(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  }

  function toIsoDate(val) {
    const s = String(val || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
    return null;
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function roundMoney(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.round(Math.abs(n) * 100) / 100;
  }

  function roundSigned(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 100) / 100;
  }

  function parseDayOrNull(val) {
    const n = parseInt(val, 10);
    return (Number.isInteger(n) && n >= 1 && n <= 31) ? n : null;
  }

  function parsePositiveIntOrNull(val) {
    const n = parseInt(val, 10);
    return (Number.isInteger(n) && n >= 1) ? n : null;
  }

  function parseMacroSub(catStr) {
    const s = String(catStr || '').trim();
    if (!s) return { macro: '', sub: '', full: '' };
    const idx = s.indexOf(' -> ');
    if (idx !== -1) {
      const macro = s.slice(0, idx).trim();
      const sub = s.slice(idx + 4).trim();
      return { macro, sub, full: sub ? `${macro} -> ${sub}` : macro };
    }
    return { macro: s, sub: '', full: s };
  }

  function notifySyncStatus(status, detail) {
    _statusListeners.forEach((cb) => {
      try {
        cb(status, detail || null);
      } catch (e) {}
    });
  }

  function onSyncStatusChange(callback) {
    if (typeof callback !== 'function') return () => {};
    _statusListeners.add(callback);
    return () => _statusListeners.delete(callback);
  }

  function getClientAndUser() {
    const Auth = globalScope.CofinAuth;
    if (!Auth || typeof Auth.getClient !== 'function') return { client: null, user: null };
    const client = Auth.getClient();
    const session = typeof Auth.getSession === 'function' ? Auth.getSession() : null;
    const user = (session && session.user) ? session.user : null;
    return { client, user };
  }

  function chunkArray(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) {
      out.push(arr.slice(i, i + size));
    }
    return out;
  }

  /* ================= CACHE LOCAL POR WORKSPACE ================= */
  function getWorkspaceCacheKey(workspaceId) {
    return `${WS_CACHE_PREFIX}${String(workspaceId || '').trim()}`;
  }

  function saveWorkspaceCache(workspaceId, stateSlice) {
    if (!workspaceId || !stateSlice || typeof globalScope.localStorage === 'undefined') return false;
    try {
      const payload = {
        cachedAt: new Date().toISOString(),
        workspaceId: String(workspaceId),
        data: {
          contas: Array.isArray(stateSlice.contas) ? stateSlice.contas : [],
          cartoes: Array.isArray(stateSlice.cartoes) ? stateSlice.cartoes : [],
          categorias: Array.isArray(stateSlice.categorias) ? stateSlice.categorias : [],
          lancamentos: Array.isArray(stateSlice.lancamentos) ? stateSlice.lancamentos : [],
          regrasCategoria: Array.isArray(stateSlice.regrasCategoria) ? stateSlice.regrasCategoria : [],
          memoriaCategorias: (stateSlice.memoriaCategorias && typeof stateSlice.memoriaCategorias === 'object' && !Array.isArray(stateSlice.memoriaCategorias))
            ? stateSlice.memoriaCategorias
            : {},
          // Preserva estruturas complementares isoladas por workspace sem encostar no STORAGE_KEY offline
          titularesContas: Array.isArray(stateSlice.titularesContas) ? stateSlice.titularesContas : [],
          historicoPatrimonio: Array.isArray(stateSlice.historicoPatrimonio) ? stateSlice.historicoPatrimonio : [],
          recorrentes: Array.isArray(stateSlice.recorrentes) ? stateSlice.recorrentes : [],
          receitasFixas: Array.isArray(stateSlice.receitasFixas) ? stateSlice.receitasFixas : [],
          antiMetas: Array.isArray(stateSlice.antiMetas) ? stateSlice.antiMetas : [],
          metas: Array.isArray(stateSlice.metas) ? stateSlice.metas : [],
          cofres: Array.isArray(stateSlice.cofres) ? stateSlice.cofres : [],
          dividas: Array.isArray(stateSlice.dividas) ? stateSlice.dividas : [],
          lixeira: Array.isArray(stateSlice.lixeira) ? stateSlice.lixeira : [],
          recorrentesIgnorados: Array.isArray(stateSlice.recorrentesIgnorados) ? stateSlice.recorrentesIgnorados : [],
          transactionSplits: Array.isArray(stateSlice.transactionSplits) ? stateSlice.transactionSplits : [],
          tombstonesCerebro: (stateSlice.tombstonesCerebro && typeof stateSlice.tombstonesCerebro === 'object')
            ? stateSlice.tombstonesCerebro
            : { categorias: {}, regras: {}, memoria: {} }
        }
      };
      globalScope.localStorage.setItem(getWorkspaceCacheKey(workspaceId), JSON.stringify(payload));
      return true;
    } catch (err) {
      console.warn('[CofinDB] Falha ao gravar cache do workspace:', err && err.message ? err.message : err);
      return false;
    }
  }

  function loadWorkspaceCache(workspaceId) {
    if (!workspaceId || typeof globalScope.localStorage === 'undefined') return null;
    try {
      const raw = globalScope.localStorage.getItem(getWorkspaceCacheKey(workspaceId));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.data && typeof parsed.data === 'object') {
        return parsed.data;
      }
      return null;
    } catch (err) {
      return null;
    }
  }

  function clearWorkspaceCache(workspaceId) {
    if (!workspaceId || typeof globalScope.localStorage === 'undefined') return;
    try {
      globalScope.localStorage.removeItem(getWorkspaceCacheKey(workspaceId));
    } catch (e) {}
  }

  /* ================= MAPEADORES BIDIRECIONAIS (LOCAL <-> POSTGRES) ================= */

  // 1) ACCOUNTS (contas + cartoes)
  function mapLocalAccountTypeToPg(conta) {
    if (!conta) return 'checking';
    const raw = normKey(conta.subtipoBanco || conta.accountType || conta.tipo || '');
    if (raw === 'cartao' || raw === 'credit_card' || raw === 'credit' || conta.ehCartao) return 'credit_card';
    if (raw === 'poupanca' || raw === 'savings') return 'savings';
    if (raw === 'carteira' || raw === 'wallet' || raw === 'dinheiro') return 'wallet';
    if (raw === 'investimento' || raw === 'investment' || raw === 'corretora') return 'investment';
    return 'checking';
  }

  function collectMergedLocalAccounts(state) {
    const merged = [];
    const byName = new Map();

    const contas = Array.isArray(state && state.contas) ? state.contas : [];
    const cartoes = Array.isArray(state && state.cartoes) ? state.cartoes : [];

    contas.forEach((c) => {
      if (!c || !String(c.nome || '').trim()) return;
      const nome = String(c.nome).trim();
      const k = normKey(nome);
      const item = Object.assign({}, c, { nome });
      byName.set(k, item);
      merged.push(item);
    });

    cartoes.forEach((card) => {
      if (!card || !String(card.nome || '').trim()) return;
      const nome = String(card.nome).trim();
      const k = normKey(nome);
      if (byName.has(k)) {
        const ex = byName.get(k);
        ex.tipo = 'cartao';
        if (card.limiteTotal !== undefined && card.limiteTotal !== null) ex.limite = Number(card.limiteTotal) || 0;
        if (card.diaFechamento) ex.diaFechamento = card.diaFechamento;
        if (card.diaVencimento) ex.diaVencimento = card.diaVencimento;
        if (card.cor) ex.cor = card.cor;
        if (!isValidUuid(ex.id) && isValidUuid(card.id)) ex.id = card.id;
      } else {
        const novo = {
          id: card.id,
          nome,
          tipo: 'cartao',
          limite: Number(card.limiteTotal) || 0,
          diaFechamento: card.diaFechamento,
          diaVencimento: card.diaVencimento,
          cor: card.cor || '#1A6FE0'
        };
        byName.set(k, novo);
        merged.push(novo);
      }
    });

    return merged;
  }

  function mapAccountsToRows(workspaceId, state, existingIdByKey) {
    const merged = collectMergedLocalAccounts(state);
    const idMap = existingIdByKey instanceof Map ? existingIdByKey : new Map();
    const rows = [];

    merged.forEach((c) => {
      const name = String(c.nome || '').trim();
      if (!name) return;
      const type = mapLocalAccountTypeToPg(c);
      const nameKey = normKey(name);
      const typedKey = `${type}::${nameKey}`;

      let id = null;
      if (isValidUuid(c.id)) {
        id = c.id;
      } else if (idMap.has(typedKey)) {
        id = idMap.get(typedKey);
      } else if (idMap.has(nameKey)) {
        id = idMap.get(nameKey);
      } else {
        id = generateUuid();
      }

      // Garante UUID estável no objeto local em memória para futuras sincronizações
      if (c && typeof c === 'object' && c.id !== id) {
        c.id = id;
      }
      idMap.set(typedKey, id);
      idMap.set(nameKey, id);

      const isCard = type === 'credit_card';
      const creditLimitVal = c.limiteTotal !== undefined ? c.limiteTotal : c.limite;

      rows.push({
        id,
        workspace_id: workspaceId,
        name,
        type,
        holder: c.titular ? String(c.titular).trim() : (c.holder ? String(c.holder).trim() : null),
        initial_balance: roundSigned(c.saldoInicial !== undefined ? c.saldoInicial : (c.initial_balance || 0)),
        credit_limit: isCard ? roundMoney(creditLimitVal || 0) : null,
        closing_day: isCard ? parseDayOrNull(c.diaFechamento !== undefined ? c.diaFechamento : c.closing_day) : null,
        due_day: isCard ? parseDayOrNull(c.diaVencimento !== undefined ? c.diaVencimento : c.due_day) : null,
        color: c.cor ? String(c.cor).trim() : (c.color ? String(c.color).trim() : null),
        is_active: c.ativa !== false && c.is_active !== false
      });
    });

    return { rows, idMap };
  }

  function mapRowsToLocalAccounts(rows) {
    const contas = [];
    const cartoes = [];
    const nameById = new Map();

    (Array.isArray(rows) ? rows : []).forEach((r) => {
      if (!r || !r.id || !r.name) return;
      const nome = String(r.name).trim();
      const isCard = r.type === 'credit_card';
      nameById.set(r.id, nome);

      const contaLocal = {
        id: r.id,
        nome,
        tipo: isCard ? 'cartao' : 'conta',
        subtipoBanco: r.type || 'checking',
        titular: r.holder || '',
        saldoInicial: roundSigned(r.initial_balance || 0),
        cor: r.color || (isCard ? '#1A6FE0' : ''),
        ativa: r.is_active !== false
      };

      if (isCard) {
        contaLocal.limite = roundMoney(r.credit_limit || 0);
        contaLocal.diaFechamento = parseDayOrNull(r.closing_day) || 1;
        contaLocal.diaVencimento = parseDayOrNull(r.due_day) || 10;

        cartoes.push({
          id: r.id,
          nome,
          limiteTotal: contaLocal.limite,
          diaFechamento: contaLocal.diaFechamento,
          diaVencimento: contaLocal.diaVencimento,
          cor: contaLocal.cor || '#1A6FE0'
        });
      }

      contas.push(contaLocal);
    });

    return { contas, cartoes, nameById };
  }

  // 2) CATEGORIES (com suporte lossless a categorias 'both' como "Outros" e subcategorias em translations jsonb)
  function mapCategoriesToRows(workspaceId, categorias, existingIdByKey) {
    const idMap = existingIdByKey instanceof Map ? existingIdByKey : new Map();
    const grouped = new Map(); // normName -> aggregated descriptor

    (Array.isArray(categorias) ? categorias : []).forEach((c) => {
      if (!c || !String(c.nome || '').trim()) return;
      const name = String(c.nome).trim();
      const key = normKey(name);
      const isIncome = c.tipo === 'receita' || c.tipo === 'income';
      const subs = Array.isArray(c.subcategorias)
        ? c.subcategorias.map((s) => String(s || '').trim()).filter(Boolean)
        : [];
      const orc = Number(c.orcamento) > 0 ? roundMoney(c.orcamento) : null;

      if (!grouped.has(key)) {
        grouped.set(key, {
          name,
          id: isValidUuid(c.id) ? c.id : (idMap.get(key) || null),
          hasExpense: !isIncome,
          hasIncome: isIncome,
          color: c.cor || c.color || null,
          icon: c.icone || c.icon || null,
          budgetExpense: !isIncome ? orc : null,
          budgetIncome: isIncome ? orc : null,
          subsExpense: !isIncome ? [...subs] : [],
          subsIncome: isIncome ? [...subs] : [],
          atualizadoEm: c.atualizadoEm || null,
          refs: [c]
        });
      } else {
        const g = grouped.get(key);
        if (!g.id && isValidUuid(c.id)) g.id = c.id;
        if (isIncome) {
          g.hasIncome = true;
          if (orc !== null) g.budgetIncome = orc;
          subs.forEach((s) => {
            if (!g.subsIncome.some((x) => normKey(x) === normKey(s))) g.subsIncome.push(s);
          });
        } else {
          g.hasExpense = true;
          if (orc !== null) g.budgetExpense = orc;
          subs.forEach((s) => {
            if (!g.subsExpense.some((x) => normKey(x) === normKey(s))) g.subsExpense.push(s);
          });
        }
        if (!g.color && (c.cor || c.color)) g.color = c.cor || c.color;
        if (!g.icon && (c.icone || c.icon)) g.icon = c.icone || c.icon;
        g.refs.push(c);
      }
    });

    const rows = [];
    grouped.forEach((g, key) => {
      const id = g.id || idMap.get(key) || generateUuid();
      idMap.set(key, id);
      if (g.hasExpense) idMap.set(`despesa::${key}`, id);
      if (g.hasIncome) idMap.set(`receita::${key}`, id);

      g.refs.forEach((ref) => {
        if (ref && typeof ref === 'object' && !isValidUuid(ref.id)) {
          ref.id = id;
        }
      });

      const pgType = (g.hasExpense && g.hasIncome)
        ? 'both'
        : (g.hasIncome ? 'income' : 'expense');

      const translations = {
        subcategorias: pgType === 'income' ? g.subsIncome : g.subsExpense
      };
      if (pgType === 'both') {
        translations.subcategorias_expense = g.subsExpense;
        translations.subcategorias_income = g.subsIncome;
        if (g.budgetExpense !== null) translations.orcamento_expense = g.budgetExpense;
        if (g.budgetIncome !== null) translations.orcamento_income = g.budgetIncome;
      }
      if (g.atualizadoEm) translations.atualizadoEm = g.atualizadoEm;

      rows.push({
        id,
        workspace_id: workspaceId,
        name: g.name,
        type: pgType,
        color: g.color || null,
        icon: g.icon || null,
        budget_limit: g.budgetExpense !== null ? g.budgetExpense : g.budgetIncome,
        translations
      });
    });

    return { rows, idMap };
  }

  function mapRowsToLocalCategories(rows) {
    const categorias = [];
    const nameById = new Map();

    (Array.isArray(rows) ? rows : []).forEach((r) => {
      if (!r || !r.id || !r.name) return;
      const nome = String(r.name).trim();
      nameById.set(r.id, nome);
      const trMeta = (r.translations && typeof r.translations === 'object') ? r.translations : {};
      const subsPadrao = Array.isArray(trMeta.subcategorias) ? trMeta.subcategorias : [];
      const orcBase = (r.budget_limit !== null && r.budget_limit !== undefined && Number(r.budget_limit) > 0)
        ? roundMoney(r.budget_limit)
        : undefined;

      if (r.type === 'both') {
        const catDesp = {
          id: r.id,
          nome,
          tipo: 'despesa',
          subcategorias: Array.isArray(trMeta.subcategorias_expense) ? trMeta.subcategorias_expense : [...subsPadrao]
        };
        if (trMeta.orcamento_expense || orcBase) catDesp.orcamento = Number(trMeta.orcamento_expense || orcBase);
        if (r.color) catDesp.cor = r.color;
        if (r.icon) catDesp.icone = r.icon;
        if (trMeta.atualizadoEm) catDesp.atualizadoEm = trMeta.atualizadoEm;
        categorias.push(catDesp);

        const catRec = {
          id: r.id,
          nome,
          tipo: 'receita',
          subcategorias: Array.isArray(trMeta.subcategorias_income) ? trMeta.subcategorias_income : []
        };
        if (trMeta.orcamento_income) catRec.orcamento = Number(trMeta.orcamento_income);
        if (r.color) catRec.cor = r.color;
        if (r.icon) catRec.icone = r.icon;
        if (trMeta.atualizadoEm) catRec.atualizadoEm = trMeta.atualizadoEm;
        categorias.push(catRec);
      } else {
        const cat = {
          id: r.id,
          nome,
          tipo: r.type === 'income' ? 'receita' : 'despesa',
          subcategorias: [...subsPadrao]
        };
        if (orcBase !== undefined) cat.orcamento = orcBase;
        if (r.color) cat.cor = r.color;
        if (r.icon) cat.icone = r.icon;
        if (trMeta.atualizadoEm) cat.atualizadoEm = trMeta.atualizadoEm;
        categorias.push(cat);
      }
    });

    return { categorias, nameById };
  }

  // 3) TRANSACTIONS (com preservação integral de flags, faturas, estornos, transferências e subcategorias em metadata jsonb)
  function mapTransactionToRow(workspaceId, lanc, ctx) {
    if (!lanc || typeof lanc !== 'object') return null;
    const accountIdMap = (ctx && ctx.accountIdMap) || new Map();
    const categoryIdMap = (ctx && ctx.categoryIdMap) || new Map();
    const txIdMap = (ctx && ctx.txIdMap) || new Map();
    const currentUserId = (ctx && ctx.userId) || null;

    const legacyId = lanc.id ? String(lanc.id) : '';
    let id = null;
    if (isValidUuid(legacyId)) {
      id = legacyId;
    } else if (legacyId && txIdMap.has(legacyId)) {
      id = txIdMap.get(legacyId);
    } else {
      id = generateUuid();
    }
    if (legacyId) txIdMap.set(legacyId, id);

    // Resolve account_id
    const contaNome = String(lanc.conta || lanc.cartaoNome || '').trim();
    const contaKey = normKey(contaNome);
    let accountId = null;
    if (isValidUuid(lanc.account_id)) {
      accountId = lanc.account_id;
    } else if (contaKey) {
      const preferCard = Boolean(lanc.ehCartaoCredito || lanc.meioPagamento === 'cartao' || lanc.faturaAno);
      accountId = (preferCard ? accountIdMap.get(`credit_card::${contaKey}`) : null)
        || accountIdMap.get(contaKey)
        || null;
    }

    // Resolve category_id (pela categoria macro)
    const parsedCat = parseMacroSub(lanc.categoria || '');
    const catKey = normKey(parsedCat.macro);
    const tipoLocal = lanc.tipo === 'receita' ? 'receita' : 'despesa';
    let categoryId = null;
    if (isValidUuid(lanc.category_id)) {
      categoryId = lanc.category_id;
    } else if (catKey) {
      categoryId = categoryIdMap.get(`${tipoLocal}::${catKey}`) || categoryIdMap.get(catKey) || null;
    }

    const ehTransf = Boolean(
      lanc.ehTransferencia === true
      || lanc.isTransferencia === true
      || lanc.tipo === 'transferencia'
      || lanc.ehPagamentoFatura === true
    );
    const pgType = ehTransf ? 'transfer' : (tipoLocal === 'receita' ? 'income' : 'expense');

    const isPending = lanc.pago === false
      || (typeof lanc.status === 'string' && /pend|agend/i.test(lanc.status) && lanc.pago !== true);
    const pgStatus = isPending ? 'pending' : 'paid';

    const dateIso = toIsoDate(lanc.dataCompra || lanc.data) || todayIso();
    const effIso = toIsoDate(lanc.dataVencimentoFatura || lanc.dataEfetivacao || lanc.data) || dateIso;

    const extId = String(lanc.external_id || lanc.ofxFitId || lanc.pluggyId || lanc.fitid || '').trim() || null;
    const notesStr = String(lanc.obs || lanc.notas || lanc.memo || '').trim() || null;

    // Preserva todos os metadados ricos do COFIN em metadata (jsonb)
    const metadata = {};
    if (legacyId && legacyId !== id) metadata.legacy_id = legacyId;
    else if (lanc.legacy_id) metadata.legacy_id = String(lanc.legacy_id);

    metadata.local_tipo = tipoLocal;
    if (contaNome) metadata.conta_nome = contaNome;
    if (parsedCat.full) metadata.categoria_completa = parsedCat.full;
    if (lanc.data) metadata.data_lancamento = String(lanc.data);
    if (lanc.dataCompra) metadata.dataCompra = String(lanc.dataCompra);
    if (lanc.status) metadata.status_label = String(lanc.status);

    const extraFields = [
      'descricaoOriginal', 'faturaAno', 'faturaMes', 'faturaCompetencia', 'dataVencimentoFatura',
      'faturaPaga', 'pagamentoFaturaId', 'ehCartaoCredito', 'cartaoId', 'cartaoNome', 'meioPagamento',
      'accountType', 'ehPagamentoFatura', 'ehTransferencia', 'isTransferencia', 'transferenciaId',
      'transferenciaGrupo', 'contaDestino', 'ehEstorno', 'ehOperacaoTecnica', 'ehMovimentoCofre',
      'cofreId', 'metaId', 'dividaId', 'reembolso', 'reembolsoStatus', 'reembolsoPessoa',
      'tags', 'tag', 'parcelaGrupo', 'recorrenteId', 'garantia', 'pluggyMeta', 'origem',
      'regraAplicadaId', 'categoriaAutomatica', 'conciliado', 'criadoEm', 'atualizadoEm'
    ];
    extraFields.forEach((field) => {
      if (lanc[field] !== undefined && lanc[field] !== null && lanc[field] !== '') {
        metadata[field] = lanc[field];
      }
    });

    return {
      id,
      workspace_id: workspaceId,
      account_id: accountId,
      category_id: categoryId,
      paid_by_user_id: isValidUuid(lanc.paid_by_user_id) ? lanc.paid_by_user_id : (isValidUuid(currentUserId) ? currentUserId : null),
      description: String(lanc.descricao || lanc.descricaoOriginal || 'Lançamento').trim() || 'Lançamento',
      amount: roundMoney(lanc.valor),
      type: pgType,
      status: pgStatus,
      date: dateIso,
      effective_date: effIso,
      installment_current: parsePositiveIntOrNull(lanc.parcelaAtual),
      installment_total: parsePositiveIntOrNull(lanc.parcelaTotal !== undefined ? lanc.parcelaTotal : lanc.totalParcelas),
      external_id: extId,
      notes: notesStr,
      metadata
    };
  }

  function mapRowToLocalTransaction(row, ctx) {
    if (!row || !row.id) return null;
    const accountNameById = (ctx && ctx.accountNameById) || new Map();
    const categoryNameById = (ctx && ctx.categoryNameById) || new Map();
    const meta = (row.metadata && typeof row.metadata === 'object') ? row.metadata : {};

    const conta = (row.account_id && accountNameById.get(row.account_id))
      || meta.conta_nome
      || '';
    const categoria = meta.categoria_completa
      || (row.category_id && categoryNameById.get(row.category_id))
      || '';

    let tipoLocal = 'despesa';
    if (meta.local_tipo === 'receita' || meta.local_tipo === 'despesa') {
      tipoLocal = meta.local_tipo;
    } else if (row.type === 'income') {
      tipoLocal = 'receita';
    } else {
      tipoLocal = 'despesa';
    }

    const pago = row.status !== 'pending';
    const dataPrincipal = toIsoDate(meta.data_lancamento || row.date) || todayIso();

    const lanc = {
      id: row.id,
      descricao: String(row.description || '').trim(),
      valor: roundMoney(row.amount),
      tipo: tipoLocal,
      conta,
      categoria,
      data: dataPrincipal,
      pago,
      status: meta.status_label || (pago ? 'Pago/Efetivado' : 'Pendente')
    };

    if (row.account_id) lanc.account_id = row.account_id;
    if (row.category_id) lanc.category_id = row.category_id;
    if (row.paid_by_user_id) lanc.paid_by_user_id = row.paid_by_user_id;
    if (row.external_id) lanc.external_id = row.external_id;
    if (row.notes) lanc.obs = row.notes;
    if (row.installment_current) lanc.parcelaAtual = row.installment_current;
    if (row.installment_total) lanc.parcelaTotal = row.installment_total;
    if (meta.legacy_id) lanc.legacy_id = meta.legacy_id;
    if (meta.dataCompra) lanc.dataCompra = meta.dataCompra;

    if (row.type === 'transfer' && !meta.ehPagamentoFatura) {
      lanc.ehTransferencia = true;
      lanc.isTransferencia = true;
    }

    const restoreFields = [
      'descricaoOriginal', 'faturaAno', 'faturaMes', 'faturaCompetencia', 'dataVencimentoFatura',
      'faturaPaga', 'pagamentoFaturaId', 'ehCartaoCredito', 'cartaoId', 'cartaoNome', 'meioPagamento',
      'accountType', 'ehPagamentoFatura', 'ehTransferencia', 'isTransferencia', 'transferenciaId',
      'transferenciaGrupo', 'contaDestino', 'ehEstorno', 'ehOperacaoTecnica', 'ehMovimentoCofre',
      'cofreId', 'metaId', 'dividaId', 'reembolso', 'reembolsoStatus', 'reembolsoPessoa',
      'tags', 'tag', 'parcelaGrupo', 'recorrenteId', 'garantia', 'pluggyMeta', 'origem',
      'regraAplicadaId', 'categoriaAutomatica', 'conciliado', 'criadoEm', 'atualizadoEm'
    ];
    restoreFields.forEach((field) => {
      if (meta[field] !== undefined) {
        lanc[field] = meta[field];
      }
    });

    return lanc;
  }

  // 4) RULES (regrasCategoria)
  function mapRuleToRow(workspaceId, rule, categoryIdMap, existingRuleIdMap) {
    if (!rule || typeof rule !== 'object') return null;
    const catMacro = parseMacroSub(rule.categoria || '').macro;
    if (!catMacro) return null;

    const legacyId = rule.id ? String(rule.id) : '';
    let id = null;
    if (isValidUuid(legacyId)) {
      id = legacyId;
    } else if (existingRuleIdMap && legacyId && existingRuleIdMap.has(legacyId)) {
      id = existingRuleIdMap.get(legacyId);
    } else {
      id = generateUuid();
    }

    const tipoNorm = (rule.tipo === 'receita' || rule.tipo === 'despesa') ? rule.tipo : '';
    const catKey = normKey(catMacro);
    const categoryId = (tipoNorm && categoryIdMap.get(`${tipoNorm}::${catKey}`))
      || categoryIdMap.get(catKey)
      || null;

    const conditions = {
      list: Array.isArray(rule.condicoes) ? rule.condicoes : [],
      padrao: String(rule.padrao || '').trim(),
      modoMatch: rule.modoMatch || 'contem',
      tipo: rule.tipo || 'todos',
      contaId: String(rule.contaId || '').trim(),
      contaNome: String(rule.contaNome || '').trim(),
      valorMin: (rule.valorMin !== null && rule.valorMin !== undefined && rule.valorMin !== '') ? Number(rule.valorMin) : null,
      valorMax: (rule.valorMax !== null && rule.valorMax !== undefined && rule.valorMax !== '') ? Number(rule.valorMax) : null,
      categoria: catMacro,
      subcategoria: String(rule.subcategoria || '').trim(),
      tag: String(rule.tag || '').trim(),
      apelidoDescricao: String(rule.apelidoDescricao || '').trim(),
      criadaEm: String(rule.criadaEm || new Date().toISOString()),
      atualizadoEm: String(rule.atualizadoEm || rule.criadaEm || new Date().toISOString()),
      usos: Math.max(0, parseInt(rule.usos, 10) || 0)
    };
    if (legacyId && legacyId !== id) conditions.legacy_id = legacyId;

    return {
      id,
      workspace_id: workspaceId,
      name: String(rule.nome || rule.padrao || catMacro).trim() || 'Regra',
      priority: Number.isFinite(Number(rule.prioridade)) ? Math.round(Number(rule.prioridade)) : 100,
      match_logic: rule.operadorLogico === 'OR' ? 'OR' : 'AND',
      conditions,
      category_id: categoryId,
      is_active: rule.ativa !== false
    };
  }

  function mapRowToLocalRule(row, categoryNameById) {
    if (!row || !row.id) return null;
    const condRaw = row.conditions;
    const isObj = condRaw && typeof condRaw === 'object' && !Array.isArray(condRaw);
    const c = isObj ? condRaw : {};
    const list = Array.isArray(condRaw) ? condRaw : (Array.isArray(c.list) ? c.list : []);
    const catName = String(c.categoria || (row.category_id && categoryNameById.get(row.category_id)) || '').trim();
    if (!catName) return null;

    return {
      id: row.id,
      nome: String(row.name || '').trim(),
      ativa: row.is_active !== false,
      prioridade: Number.isFinite(Number(row.priority)) ? Number(row.priority) : 100,
      padrao: String(c.padrao || row.name || '').trim(),
      modoMatch: c.modoMatch || 'contem',
      tipo: c.tipo || 'todos',
      operadorLogico: row.match_logic === 'OR' ? 'OR' : 'AND',
      condicoes: list,
      contaId: String(c.contaId || '').trim(),
      contaNome: String(c.contaNome || '').trim(),
      valorMin: (c.valorMin !== null && c.valorMin !== undefined) ? Number(c.valorMin) : null,
      valorMax: (c.valorMax !== null && c.valorMax !== undefined) ? Number(c.valorMax) : null,
      categoria: catName,
      subcategoria: String(c.subcategoria || '').trim(),
      tag: String(c.tag || '').trim(),
      apelidoDescricao: String(c.apelidoDescricao || '').trim(),
      criadaEm: String(c.criadaEm || new Date().toISOString()),
      atualizadoEm: String(c.atualizadoEm || c.criadaEm || new Date().toISOString()),
      usos: Math.max(0, parseInt(c.usos, 10) || 0)
    };
  }

  // 5) CATEGORY_MEMORY (memoriaCategorias)
  function mapMemoryToRows(workspaceId, memoriaObj, categoryIdMap, existingMemIdByPattern) {
    const rows = [];
    if (!memoriaObj || typeof memoriaObj !== 'object' || Array.isArray(memoriaObj)) return rows;

    Object.entries(memoriaObj).forEach(([patternRaw, val]) => {
      const pattern = String(patternRaw || '').trim();
      if (!pattern || !val || typeof val !== 'object') return;
      const macro = String(val.categoria || '').trim();
      if (!macro) return;
      const sub = String(val.subcategoria || '').trim();
      const fullName = sub ? `${macro} -> ${sub}` : macro;
      const tipoHint = pattern.startsWith('receita::') ? 'receita' : 'despesa';
      const catKey = normKey(macro);
      const categoryId = categoryIdMap.get(`${tipoHint}::${catKey}`) || categoryIdMap.get(catKey) || null;
      const id = (existingMemIdByPattern && existingMemIdByPattern.get(pattern)) || generateUuid();

      rows.push({
        id,
        workspace_id: workspaceId,
        pattern,
        category_id: categoryId,
        category_name: fullName
      });
    });

    return rows;
  }

  function mapRowsToLocalMemory(rows, categoryNameById) {
    const memoria = {};
    const idByPattern = new Map();

    (Array.isArray(rows) ? rows : []).forEach((r) => {
      if (!r || !r.pattern) return;
      const pattern = String(r.pattern).trim();
      if (r.id) idByPattern.set(pattern, r.id);
      const rawCat = String(r.category_name || (r.category_id && categoryNameById.get(r.category_id)) || '').trim();
      if (!rawCat) return;
      const parsed = parseMacroSub(rawCat);
      memoria[pattern] = {
        categoria: parsed.macro,
        subcategoria: parsed.sub,
        tag: '',
        usos: 1,
        atualizadoEm: new Date().toISOString()
      };
    });

    return { memoria, idByPattern };
  }

  /* ================= SNAPSHOT PARA SYNC POR DIFF ================= */
  function buildSnapshotFromRows(accRows, catRows, txRows, ruleRows, memRows) {
    const snap = {
      accounts: new Map(),
      categories: new Map(),
      transactions: new Map(),
      rules: new Map(),
      memory: new Map(),
      accountIdByKey: new Map(),
      categoryIdByKey: new Map(),
      memIdByPattern: new Map()
    };

    (accRows || []).forEach((r) => {
      if (!r || !r.id) return;
      snap.accounts.set(r.id, JSON.stringify(r));
      const k = normKey(r.name);
      snap.accountIdByKey.set(`${r.type}::${k}`, r.id);
      snap.accountIdByKey.set(k, r.id);
    });
    (catRows || []).forEach((r) => {
      if (!r || !r.id) return;
      snap.categories.set(r.id, JSON.stringify(r));
      const k = normKey(r.name);
      snap.categoryIdByKey.set(k, r.id);
      if (r.type === 'both' || r.type === 'expense') snap.categoryIdByKey.set(`despesa::${k}`, r.id);
      if (r.type === 'both' || r.type === 'income') snap.categoryIdByKey.set(`receita::${k}`, r.id);
    });
    (txRows || []).forEach((r) => {
      if (!r || !r.id) return;
      snap.transactions.set(r.id, JSON.stringify(r));
    });
    (ruleRows || []).forEach((r) => {
      if (!r || !r.id) return;
      snap.rules.set(r.id, JSON.stringify(r));
    });
    (memRows || []).forEach((r) => {
      if (!r || !r.pattern) return;
      snap.memory.set(r.pattern, JSON.stringify(r));
      if (r.id) snap.memIdByPattern.set(r.pattern, r.id);
    });

    return snap;
  }

  /* ================= LEITURA POR WORKSPACE ================= */
  async function loadWorkspaceData(workspaceId) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !workspaceId) {
      return { data: null, error: new Error('AUTH_OR_WORKSPACE_REQUIRED') };
    }

    notifySyncStatus('loading', { workspaceId });

    try {
      const [accRes, catRes, txRes, ruleRes, memRes, splitsRes] = await Promise.all([
        client.from('accounts').select('id, workspace_id, name, type, holder, initial_balance, credit_limit, closing_day, due_day, color, is_active').eq('workspace_id', workspaceId),
        client.from('categories').select('id, workspace_id, name, type, color, icon, budget_limit, translations').eq('workspace_id', workspaceId),
        client.from('transactions').select('id, workspace_id, account_id, category_id, paid_by_user_id, description, amount, type, status, date, effective_date, installment_current, installment_total, external_id, notes, metadata').eq('workspace_id', workspaceId).order('date', { ascending: false }),
        client.from('rules').select('id, workspace_id, name, priority, match_logic, conditions, category_id, is_active').eq('workspace_id', workspaceId).order('priority', { ascending: true }),
        client.from('category_memory').select('id, workspace_id, pattern, category_id, category_name').eq('workspace_id', workspaceId),
        client.from('transaction_splits').select('id, transaction_id, workspace_id, user_id, amount, is_settled, settled_at').eq('workspace_id', workspaceId)
      ]);

      const firstErr = accRes.error || catRes.error || txRes.error || ruleRes.error || memRes.error;
      if (firstErr) {
        notifySyncStatus('error', { workspaceId, error: firstErr });
        return { data: null, error: firstErr };
      }

      const accRows = Array.isArray(accRes.data) ? accRes.data : [];
      let catRows = Array.isArray(catRes.data) ? catRes.data : [];
      const txRows = Array.isArray(txRes.data) ? txRes.data : [];
      const ruleRows = Array.isArray(ruleRes.data) ? ruleRes.data : [];
      const memRows = Array.isArray(memRes.data) ? memRes.data : [];
      const splitRows = (!splitsRes || splitsRes.error || !Array.isArray(splitsRes.data))
        ? []
        : splitsRes.data.map(normalizeSplitRow).filter(Boolean);

      // Semeia categorias padrão uma única vez se o workspace ainda estiver vazio de categorias
      if (catRows.length === 0) {
        const seeded = mapCategoriesToRows(workspaceId, DEFAULT_CATEGORIES_SEED, new Map());
        if (seeded.rows.length > 0) {
          const seedRes = await client
            .from('categories')
            .upsert(seeded.rows, { onConflict: 'workspace_id,name' })
            .select('id, workspace_id, name, type, color, icon, budget_limit, translations');
          if (!seedRes.error && Array.isArray(seedRes.data) && seedRes.data.length > 0) {
            catRows = seedRes.data;
          } else {
            catRows = seeded.rows;
          }
        }
      }

      const { contas, cartoes, nameById: accountNameById } = mapRowsToLocalAccounts(accRows);
      const { categorias, nameById: categoryNameById } = mapRowsToLocalCategories(catRows);
      const lancamentos = txRows
        .map((r) => mapRowToLocalTransaction(r, { accountNameById, categoryNameById }))
        .filter(Boolean);
      const regrasCategoria = ruleRows
        .map((r) => mapRowToLocalRule(r, categoryNameById))
        .filter(Boolean);
      const { memoria: memoriaCategorias } = mapRowsToLocalMemory(memRows, categoryNameById);

      // Mescla estruturas complementares já existentes no cache local daquele workspace
      const cachedExtra = loadWorkspaceCache(workspaceId) || {};
      const data = {
        contas,
        cartoes,
        categorias,
        lancamentos,
        regrasCategoria,
        memoriaCategorias,
        titularesContas: Array.isArray(cachedExtra.titularesContas) ? cachedExtra.titularesContas : [],
        historicoPatrimonio: Array.isArray(cachedExtra.historicoPatrimonio) ? cachedExtra.historicoPatrimonio : [],
        recorrentes: Array.isArray(cachedExtra.recorrentes) ? cachedExtra.recorrentes : [],
        receitasFixas: Array.isArray(cachedExtra.receitasFixas) ? cachedExtra.receitasFixas : [],
        antiMetas: Array.isArray(cachedExtra.antiMetas) ? cachedExtra.antiMetas : [],
        metas: Array.isArray(cachedExtra.metas) ? cachedExtra.metas : [],
        cofres: Array.isArray(cachedExtra.cofres) ? cachedExtra.cofres : [],
        dividas: Array.isArray(cachedExtra.dividas) ? cachedExtra.dividas : [],
        lixeira: Array.isArray(cachedExtra.lixeira) ? cachedExtra.lixeira : [],
        recorrentesIgnorados: Array.isArray(cachedExtra.recorrentesIgnorados) ? cachedExtra.recorrentesIgnorados : [],
        transactionSplits: splitRows,
        tombstonesCerebro: (cachedExtra.tombstonesCerebro && typeof cachedExtra.tombstonesCerebro === 'object')
          ? cachedExtra.tombstonesCerebro
          : { categorias: {}, regras: {}, memoria: {} }
      };

      const baseSnap = buildSnapshotFromRows(accRows, catRows, txRows, ruleRows, memRows);
      // Normaliza o snapshot canônico a partir dos objetos locais hidratados para que o diff
      // envie estritamente registros modificados (evitando falsos diffs de campos derivados como status_label)
      const canonAcc = mapAccountsToRows(workspaceId, data, new Map(baseSnap.accountIdByKey));
      const canonCat = mapCategoriesToRows(workspaceId, data.categorias, new Map(baseSnap.categoryIdByKey));
      const canonTx = data.lancamentos
        .map((l) => mapTransactionToRow(workspaceId, l, {
          accountIdMap: canonAcc.idMap,
          categoryIdMap: canonCat.idMap,
          txIdMap: new Map(),
          userId: user.id
        }))
        .filter(Boolean);
      const canonRules = data.regrasCategoria
        .map((r) => mapRuleToRow(workspaceId, r, canonCat.idMap))
        .filter(Boolean);
      const canonMem = mapMemoryToRows(workspaceId, data.memoriaCategorias, canonCat.idMap, baseSnap.memIdByPattern);

      _syncSnapshots.set(workspaceId, buildSnapshotFromRows(canonAcc.rows, canonCat.rows, canonTx, canonRules, canonMem));
      saveWorkspaceCache(workspaceId, data);
      notifySyncStatus('synced', { workspaceId });

      return { data, error: null };
    } catch (error) {
      notifySyncStatus('error', { workspaceId, error });
      return { data: null, error };
    }
  }

  /* ================= ESCRITA SINCRONIZADA (DIFF + BATCHES) ================= */
  async function syncWorkspaceState(workspaceId, state) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !workspaceId || !state) {
      return { error: new Error('AUTH_OR_WORKSPACE_REQUIRED') };
    }

    if (_syncInFlight.get(workspaceId)) {
      return { skipped: true, error: null };
    }

    _syncInFlight.set(workspaceId, true);
    _lastWriteTimestamp.set(workspaceId, Date.now());
    notifySyncStatus('saving', { workspaceId });

    try {
      const prevSnap = _syncSnapshots.get(workspaceId) || buildSnapshotFromRows([], [], [], [], []);

      // 1) Accounts
      const accMapped = mapAccountsToRows(workspaceId, state, new Map(prevSnap.accountIdByKey));
      const accRows = accMapped.rows;
      const accUpsert = accRows.filter((r) => prevSnap.accounts.get(r.id) !== JSON.stringify(r));
      const accNewIds = new Set(accRows.map((r) => r.id));
      const accDeleteIds = Array.from(prevSnap.accounts.keys()).filter((id) => !accNewIds.has(id));

      if (accUpsert.length > 0) {
        const { error } = await client.from('accounts').upsert(accUpsert, { onConflict: 'id' });
        if (error) throw error;
      }

      // 2) Categories
      const catMapped = mapCategoriesToRows(workspaceId, state.categorias || [], new Map(prevSnap.categoryIdByKey));
      const catRows = catMapped.rows;
      const catUpsert = catRows.filter((r) => prevSnap.categories.get(r.id) !== JSON.stringify(r));
      const catNewIds = new Set(catRows.map((r) => r.id));
      const catDeleteIds = Array.from(prevSnap.categories.keys()).filter((id) => !catNewIds.has(id));

      if (catUpsert.length > 0) {
        const { error } = await client.from('categories').upsert(catUpsert, { onConflict: 'workspace_id,name' });
        if (error) throw error;
      }

      // 3) Transactions (em lotes de 200)
      const txIdMap = new Map();
      const txRows = (Array.isArray(state.lancamentos) ? state.lancamentos : [])
        .map((l) => {
          const row = mapTransactionToRow(workspaceId, l, {
            accountIdMap: accMapped.idMap,
            categoryIdMap: catMapped.idMap,
            txIdMap,
            userId: user.id
          });
          if (row && l && typeof l === 'object' && !isValidUuid(l.id)) {
            if (!l.legacy_id) l.legacy_id = String(l.id || '');
            l.id = row.id;
          }
          return row;
        })
        .filter(Boolean);

      const txUpsert = txRows.filter((r) => prevSnap.transactions.get(r.id) !== JSON.stringify(r));
      const txNewIds = new Set(txRows.map((r) => r.id));
      const txDeleteIds = Array.from(prevSnap.transactions.keys()).filter((id) => !txNewIds.has(id));

      if (txUpsert.length > 0) {
        const batches = chunkArray(txUpsert, TX_BATCH_SIZE);
        for (let i = 0; i < batches.length; i += 1) {
          const { error } = await client.from('transactions').upsert(batches[i], { onConflict: 'id' });
          if (error) throw error;
        }
      }
      if (txDeleteIds.length > 0) {
        const delBatches = chunkArray(txDeleteIds, TX_BATCH_SIZE);
        for (let i = 0; i < delBatches.length; i += 1) {
          const { error } = await client.from('transactions').delete().eq('workspace_id', workspaceId).in('id', delBatches[i]);
          if (error) throw error;
        }
      }

      // 4) Rules
      const ruleRows = (Array.isArray(state.regrasCategoria) ? state.regrasCategoria : [])
        .map((r) => {
          const row = mapRuleToRow(workspaceId, r, catMapped.idMap);
          if (row && r && typeof r === 'object' && !isValidUuid(r.id)) {
            r.id = row.id;
          }
          return row;
        })
        .filter(Boolean);

      const ruleUpsert = ruleRows.filter((r) => prevSnap.rules.get(r.id) !== JSON.stringify(r));
      const ruleNewIds = new Set(ruleRows.map((r) => r.id));
      const ruleDeleteIds = Array.from(prevSnap.rules.keys()).filter((id) => !ruleNewIds.has(id));

      if (ruleUpsert.length > 0) {
        const { error } = await client.from('rules').upsert(ruleUpsert, { onConflict: 'id' });
        if (error) throw error;
      }
      if (ruleDeleteIds.length > 0) {
        const { error } = await client.from('rules').delete().eq('workspace_id', workspaceId).in('id', ruleDeleteIds);
        if (error) throw error;
      }

      // 5) Category Memory
      const memRows = mapMemoryToRows(workspaceId, state.memoriaCategorias || {}, catMapped.idMap, prevSnap.memIdByPattern);
      const memUpsert = memRows.filter((r) => prevSnap.memory.get(r.pattern) !== JSON.stringify(r));
      const memNewPatterns = new Set(memRows.map((r) => r.pattern));
      const memDeletePatterns = Array.from(prevSnap.memory.keys()).filter((p) => !memNewPatterns.has(p));

      if (memUpsert.length > 0) {
        const batches = chunkArray(memUpsert, TX_BATCH_SIZE);
        for (let i = 0; i < batches.length; i += 1) {
          const { error } = await client.from('category_memory').upsert(batches[i], { onConflict: 'workspace_id,pattern' });
          if (error) throw error;
        }
      }
      if (memDeletePatterns.length > 0) {
        const batches = chunkArray(memDeletePatterns, TX_BATCH_SIZE);
        for (let i = 0; i < batches.length; i += 1) {
          const { error } = await client.from('category_memory').delete().eq('workspace_id', workspaceId).in('pattern', batches[i]);
          if (error) throw error;
        }
      }

      // 6) Deletes de accounts/categories após transactions/rules terem sido atualizados
      if (catDeleteIds.length > 0) {
        const { error } = await client.from('categories').delete().eq('workspace_id', workspaceId).in('id', catDeleteIds);
        if (error) throw error;
      }
      if (accDeleteIds.length > 0) {
        const { error } = await client.from('accounts').delete().eq('workspace_id', workspaceId).in('id', accDeleteIds);
        if (error) throw error;
      }

      _syncSnapshots.set(workspaceId, buildSnapshotFromRows(accRows, catRows, txRows, ruleRows, memRows));
      saveWorkspaceCache(workspaceId, state);
      _lastWriteTimestamp.set(workspaceId, Date.now());
      notifySyncStatus('synced', { workspaceId });
      return { error: null };
    } catch (error) {
      console.warn('[CofinDB] Erro ao sincronizar workspace:', error && error.message ? error.message : error);
      notifySyncStatus('error', { workspaceId, error });
      return { error };
    } finally {
      _syncInFlight.set(workspaceId, false);
    }
  }

  function scheduleWorkspaceSync(workspaceId, state, delayMs = 1100) {
    if (!workspaceId || !state) return;
    saveWorkspaceCache(workspaceId, state);
    if (_debounceTimers.has(workspaceId)) {
      clearTimeout(_debounceTimers.get(workspaceId));
    }
    notifySyncStatus('saving', { workspaceId });
    const timer = setTimeout(() => {
      _debounceTimers.delete(workspaceId);
      syncWorkspaceState(workspaceId, state).catch(() => {});
    }, delayMs);
    _debounceTimers.set(workspaceId, timer);
  }

  function cancelPendingWorkspaceSync(workspaceId) {
    if (workspaceId) {
      if (_debounceTimers.has(workspaceId)) {
        clearTimeout(_debounceTimers.get(workspaceId));
        _debounceTimers.delete(workspaceId);
      }
      return;
    }
    _debounceTimers.forEach((t) => clearTimeout(t));
    _debounceTimers.clear();
  }

  /* ================= PREFERÊNCIAS DO USUÁRIO (user_preferences) ================= */
  async function loadUserPreferences() {
    const { client, user } = getClientAndUser();
    if (!client || !user) return { preferences: null, error: null };
    try {
      const { data, error } = await client
        .from('user_preferences')
        .select('user_id, active_workspace_id, theme, theme_mode, language, dashboard_layout')
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) return { preferences: null, error };
      return { preferences: data || null, error: null };
    } catch (error) {
      return { preferences: null, error };
    }
  }

  async function saveUserPreferences(partialPrefs) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !partialPrefs || typeof partialPrefs !== 'object') {
      return { error: null };
    }
    try {
      const payload = {};
      if (partialPrefs.active_workspace_id !== undefined) payload.active_workspace_id = partialPrefs.active_workspace_id;
      if (partialPrefs.theme !== undefined) payload.theme = partialPrefs.theme;
      if (partialPrefs.theme_mode !== undefined) payload.theme_mode = partialPrefs.theme_mode;
      if (partialPrefs.language !== undefined) payload.language = partialPrefs.language;
      if (partialPrefs.dashboard_layout !== undefined) payload.dashboard_layout = partialPrefs.dashboard_layout;

      if (Object.keys(payload).length === 0) return { error: null };

      const upd = await client
        .from('user_preferences')
        .update(payload)
        .eq('user_id', user.id)
        .select('user_id');

      if (!upd.error && Array.isArray(upd.data) && upd.data.length > 0) {
        return { error: null };
      }

      if (!upd.error && (!upd.data || upd.data.length === 0)) {
        const ins = await client
          .from('user_preferences')
          .insert(Object.assign({ user_id: user.id }, payload));
        return { error: ins.error || null };
      }

      return { error: upd.error || null };
    } catch (error) {
      return { error };
    }
  }

  /* ================= REALTIME LEVE (TRANSACTIONS & ACCOUNTS) ================= */
  function unsubscribeWorkspaceRealtime() {
    if (_realtimeDebounce) {
      clearTimeout(_realtimeDebounce);
      _realtimeDebounce = null;
    }
    const { client } = getClientAndUser();
    if (_realtimeChannel && client && typeof client.removeChannel === 'function') {
      try {
        client.removeChannel(_realtimeChannel);
      } catch (e) {}
    } else if (_realtimeChannel && typeof _realtimeChannel.unsubscribe === 'function') {
      try {
        _realtimeChannel.unsubscribe();
      } catch (e) {}
    }
    _realtimeChannel = null;
    _realtimeWorkspaceId = null;
  }

  function subscribeWorkspaceRealtime(workspaceId, onRemoteChange) {
    unsubscribeWorkspaceRealtime();
    const { client, user } = getClientAndUser();
    if (!client || !user || !workspaceId || typeof client.channel !== 'function') return () => {};

    _realtimeWorkspaceId = workspaceId;

    const handleEvent = (payload) => {
      if (_realtimeWorkspaceId !== workspaceId) return;
      if (_syncInFlight.get(workspaceId)) return;
      const lastWrite = _lastWriteTimestamp.get(workspaceId) || 0;
      if (Date.now() - lastWrite < 2200) return;

      if (_realtimeDebounce) clearTimeout(_realtimeDebounce);
      _realtimeDebounce = setTimeout(() => {
        if (_realtimeWorkspaceId !== workspaceId) return;
        if (typeof onRemoteChange === 'function') {
          onRemoteChange(workspaceId, payload);
        }
      }, 900);
    };

    try {
      const channel = client
        .channel(`cofin-ws-${workspaceId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'transactions', filter: `workspace_id=eq.${workspaceId}` },
          handleEvent
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'accounts', filter: `workspace_id=eq.${workspaceId}` },
          handleEvent
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'transaction_splits', filter: `workspace_id=eq.${workspaceId}` },
          handleEvent
        )
        .subscribe();

      _realtimeChannel = channel;
    } catch (err) {
      console.warn('[CofinDB] Realtime indisponível:', err && err.message ? err.message : err);
    }

    return unsubscribeWorkspaceRealtime;
  }

  /* ================= MIGRAÇÃO SEGURA E IDEMPOTENTE DO HISTÓRICO LOCAL ================= */
  function inspectLocalState(localState) {
    if (!localState || typeof localState !== 'object') {
      return {
        accountsCount: 0,
        categoriesCount: 0,
        transactionsCount: 0,
        rulesCount: 0,
        memoryCount: 0,
        hasData: false
      };
    }
    const accountsCount = collectMergedLocalAccounts(localState).length;
    const categoriesCount = Array.isArray(localState.categorias) ? localState.categorias.length : 0;
    const transactionsCount = Array.isArray(localState.lancamentos) ? localState.lancamentos.length : 0;
    const rulesCount = Array.isArray(localState.regrasCategoria)
      ? localState.regrasCategoria.length
      : (Array.isArray(localState.regras) ? localState.regras.length : 0);
    const memoryCount = (localState.memoriaCategorias && typeof localState.memoriaCategorias === 'object' && !Array.isArray(localState.memoriaCategorias))
      ? Object.keys(localState.memoriaCategorias).length
      : 0;

    return {
      accountsCount,
      categoriesCount,
      transactionsCount,
      rulesCount,
      memoryCount,
      hasData: transactionsCount > 0 || accountsCount > 1 || rulesCount > 0 || memoryCount > 0
    };
  }

  async function migrateLocalStateToWorkspace(workspaceId, localState, onProgress) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !workspaceId) {
      return { summary: null, error: new Error('AUTH_OR_WORKSPACE_REQUIRED') };
    }
    if (!localState || typeof localState !== 'object') {
      return { summary: null, error: new Error('LOCAL_STATE_EMPTY') };
    }

    const report = (step, percent, meta) => {
      if (typeof onProgress === 'function') {
        try { onProgress({ step, percent, meta: meta || {} }); } catch (e) {}
      }
    };

    const summary = {
      accountsImported: 0,
      accountsSkipped: 0,
      categoriesImported: 0,
      transactionsImported: 0,
      transactionsSkipped: 0,
      rulesImported: 0,
      rulesSkipped: 0,
      memoryImported: 0
    };

    try {
      // 0) Lê estado atual do workspace na nuvem para garantir idempotência real
      report('inspecting', 5);
      const [exAccRes, exCatRes, exTxRes, exRuleRes, exMemRes] = await Promise.all([
        client.from('accounts').select('id, name, type').eq('workspace_id', workspaceId),
        client.from('categories').select('id, name, type').eq('workspace_id', workspaceId),
        client.from('transactions').select('id, external_id, metadata').eq('workspace_id', workspaceId),
        client.from('rules').select('id, name, conditions').eq('workspace_id', workspaceId),
        client.from('category_memory').select('id, pattern').eq('workspace_id', workspaceId)
      ]);

      const readErr = exAccRes.error || exCatRes.error || exTxRes.error || exRuleRes.error || exMemRes.error;
      if (readErr) return { summary: null, error: readErr };

      // 1) Contas e Cartões (reutiliza UUID existente se já houver conta com mesmo nome+tipo)
      report('accounts', 15);
      const existingAccMap = new Map();
      const existingAccIds = new Set();
      (exAccRes.data || []).forEach((a) => {
        if (!a || !a.id) return;
        existingAccIds.add(a.id);
        const k = normKey(a.name);
        existingAccMap.set(`${a.type}::${k}`, a.id);
        existingAccMap.set(k, a.id);
      });

      const localCopy = JSON.parse(JSON.stringify(localState));
      const accMapped = mapAccountsToRows(workspaceId, localCopy, new Map(existingAccMap));
      const accToInsert = accMapped.rows.filter((r) => !existingAccIds.has(r.id));
      summary.accountsSkipped = accMapped.rows.length - accToInsert.length;

      if (accToInsert.length > 0) {
        const { error } = await client.from('accounts').upsert(accToInsert, { onConflict: 'id' });
        if (error) return { summary: null, error };
        summary.accountsImported = accToInsert.length;
      }

      // 2) Categorias (upsert idempotente por workspace_id, name)
      report('categories', 30);
      const existingCatMap = new Map();
      (exCatRes.data || []).forEach((c) => {
        if (!c || !c.id) return;
        const k = normKey(c.name);
        existingCatMap.set(k, c.id);
        if (c.type === 'both' || c.type === 'expense') existingCatMap.set(`despesa::${k}`, c.id);
        if (c.type === 'both' || c.type === 'income') existingCatMap.set(`receita::${k}`, c.id);
      });

      const catMapped = mapCategoriesToRows(workspaceId, localCopy.categorias || [], new Map(existingCatMap));
      if (catMapped.rows.length > 0) {
        const { data: catSaved, error } = await client
          .from('categories')
          .upsert(catMapped.rows, { onConflict: 'workspace_id,name' })
          .select('id, name, type');
        if (error) return { summary: null, error };
        summary.categoriesImported = catMapped.rows.length;
        // Atualiza o mapa de UUIDs reais retornados pelo Postgres (caso já existissem categorias com o mesmo nome)
        (catSaved || []).forEach((c) => {
          if (!c || !c.id) return;
          const k = normKey(c.name);
          catMapped.idMap.set(k, c.id);
          if (c.type === 'both' || c.type === 'expense') catMapped.idMap.set(`despesa::${k}`, c.id);
          if (c.type === 'both' || c.type === 'income') catMapped.idMap.set(`receita::${k}`, c.id);
        });
      }

      // 3) Lançamentos (idempotente por id, external_id e metadata.legacy_id, em lotes de 200)
      const existingTxIds = new Set();
      const existingExtIds = new Set();
      const existingLegacyIds = new Set();
      (exTxRes.data || []).forEach((t) => {
        if (!t) return;
        if (t.id) existingTxIds.add(String(t.id));
        if (t.external_id) existingExtIds.add(String(t.external_id));
        if (t.metadata && t.metadata.legacy_id) existingLegacyIds.add(String(t.metadata.legacy_id));
      });

      const txIdMap = new Map();
      const allTxRows = (Array.isArray(localCopy.lancamentos) ? localCopy.lancamentos : [])
        .map((l) => mapTransactionToRow(workspaceId, l, {
          accountIdMap: accMapped.idMap,
          categoryIdMap: catMapped.idMap,
          txIdMap,
          userId: user.id
        }))
        .filter(Boolean);

      const newTxRows = [];
      allTxRows.forEach((row) => {
        const legId = row.metadata && row.metadata.legacy_id ? String(row.metadata.legacy_id) : '';
        const alreadyExists = existingTxIds.has(row.id)
          || (row.external_id && existingExtIds.has(String(row.external_id)))
          || (legId && existingLegacyIds.has(legId));
        if (alreadyExists) {
          summary.transactionsSkipped += 1;
        } else {
          newTxRows.push(row);
        }
      });

      const txBatches = chunkArray(newTxRows, TX_BATCH_SIZE);
      for (let i = 0; i < txBatches.length; i += 1) {
        const processed = Math.min((i + 1) * TX_BATCH_SIZE, newTxRows.length);
        const pct = 35 + Math.round((processed / Math.max(1, newTxRows.length)) * 45);
        report('transactions', pct, { sent: processed, total: newTxRows.length });

        const { error } = await client.from('transactions').upsert(txBatches[i], { onConflict: 'id' });
        if (error) return { summary: null, error };
        summary.transactionsImported += txBatches[i].length;
      }
      if (txBatches.length === 0) {
        report('transactions', 80, { sent: 0, total: 0 });
      }

      // 4) Regras (idempotente por id, conditions.legacy_id ou assinatura nome+padrao+categoria)
      report('rules', 88);
      const existingRuleIds = new Set();
      const existingRuleLegacyIds = new Set();
      const existingRuleSigs = new Set();
      (exRuleRes.data || []).forEach((r) => {
        if (!r) return;
        if (r.id) existingRuleIds.add(String(r.id));
        const c = (r.conditions && typeof r.conditions === 'object') ? r.conditions : {};
        if (c.legacy_id) existingRuleLegacyIds.add(String(c.legacy_id));
        existingRuleSigs.add(`${normKey(r.name)}::${normKey(c.padrao || '')}::${normKey(c.categoria || '')}`);
      });

      const localRules = Array.isArray(localCopy.regrasCategoria) ? localCopy.regrasCategoria : [];
      const newRuleRows = [];
      localRules.forEach((rule) => {
        const row = mapRuleToRow(workspaceId, rule, catMapped.idMap);
        if (!row) return;
        const c = row.conditions || {};
        const sig = `${normKey(row.name)}::${normKey(c.padrao || '')}::${normKey(c.categoria || '')}`;
        const dup = existingRuleIds.has(row.id)
          || (c.legacy_id && existingRuleLegacyIds.has(String(c.legacy_id)))
          || existingRuleSigs.has(sig);
        if (dup) {
          summary.rulesSkipped += 1;
        } else {
          existingRuleSigs.add(sig);
          newRuleRows.push(row);
        }
      });

      if (newRuleRows.length > 0) {
        const { error } = await client.from('rules').upsert(newRuleRows, { onConflict: 'id' });
        if (error) return { summary: null, error };
        summary.rulesImported = newRuleRows.length;
      }

      // 5) Memória de categorias (upsert idempotente por workspace_id, pattern)
      report('memory', 95);
      const existingMemMap = new Map();
      (exMemRes.data || []).forEach((m) => {
        if (m && m.pattern && m.id) existingMemMap.set(m.pattern, m.id);
      });
      const memRows = mapMemoryToRows(workspaceId, localCopy.memoriaCategorias || {}, catMapped.idMap, existingMemMap);
      if (memRows.length > 0) {
        const memBatches = chunkArray(memRows, TX_BATCH_SIZE);
        for (let i = 0; i < memBatches.length; i += 1) {
          const { error } = await client.from('category_memory').upsert(memBatches[i], { onConflict: 'workspace_id,pattern' });
          if (error) return { summary: null, error };
        }
        summary.memoryImported = memRows.length;
      }

      report('done', 100, summary);
      return { summary, error: null };
    } catch (error) {
      return { summary: null, error };
    }
  }

  /* ================= DIVISÃO DE DESPESAS & ACERTO LÍQUIDO (FASE 4B — transaction_splits) ================= */
  function normalizeSplitRow(row) {
    if (!row || !row.transaction_id || !row.user_id) return null;
    return {
      id: row.id || generateUuid(),
      transaction_id: String(row.transaction_id),
      workspace_id: String(row.workspace_id || ''),
      user_id: String(row.user_id),
      amount: roundMoney(row.amount),
      is_settled: Boolean(row.is_settled),
      settled_at: row.settled_at || null
    };
  }

  function computeEqualSplitShares(totalAmount, userIds, paidByUserId) {
    const ids = Array.isArray(userIds) ? userIds.filter(Boolean) : [];
    if (ids.length === 0) return [];
    const totalCents = Math.max(0, Math.round(Number(totalAmount || 0) * 100));
    const baseCents = Math.floor(totalCents / ids.length);
    const remCents = totalCents - baseCents * ids.length;
    const nowIso = new Date().toISOString();

    return ids.map((uidVal, idx) => {
      const shareCents = baseCents + (idx < remCents ? 1 : 0);
      const isPayer = Boolean(paidByUserId && uidVal === paidByUserId);
      return {
        user_id: uidVal,
        amount: shareCents / 100,
        is_settled: isPayer,
        settled_at: isPayer ? nowIso : null
      };
    });
  }

  function calculateNetSettlements(transactions, splits, members) {
    const txById = new Map();
    (Array.isArray(transactions) ? transactions : []).forEach((tx) => {
      if (tx && tx.id) txById.set(String(tx.id), tx);
    });

    const memberById = new Map();
    (Array.isArray(members) ? members : []).forEach((m) => {
      const uidVal = m && (m.user_id || m.id);
      if (uidVal) memberById.set(String(uidVal), m);
    });

    const pairs = new Map();

    (Array.isArray(splits) ? splits : []).forEach((sp) => {
      if (!sp || sp.is_settled === true) return;
      const tx = txById.get(String(sp.transaction_id));
      if (!tx || !tx.paid_by_user_id) return;

      const debtorId = String(sp.user_id || '');
      const creditorId = String(tx.paid_by_user_id || '');
      if (!debtorId || !creditorId || debtorId === creditorId) return;

      const cents = Math.round(Math.abs(Number(sp.amount) || 0) * 100);
      if (cents <= 0) return;

      const [firstId, secondId] = debtorId < creditorId ? [debtorId, creditorId] : [creditorId, debtorId];
      const pairKey = `${firstId}::${secondId}`;

      if (!pairs.has(pairKey)) {
        pairs.set(pairKey, {
          pairKey,
          firstId,
          secondId,
          // netCents > 0 => secondId deve a firstId; netCents < 0 => firstId deve a secondId
          netCents: 0,
          items: []
        });
      }

      const entry = pairs.get(pairKey);
      if (debtorId === secondId && creditorId === firstId) {
        entry.netCents += cents;
      } else {
        entry.netCents -= cents;
      }

      entry.items.push({
        splitId: sp.id,
        transactionId: tx.id,
        date: tx.dataCompra || tx.data || '',
        description: tx.descricao || '',
        totalAmount: roundMoney(tx.valor),
        shareAmount: cents / 100,
        debtorId,
        creditorId
      });
    });

    const results = [];
    pairs.forEach((entry) => {
      if (entry.netCents === 0) return;
      const fromUserId = entry.netCents > 0 ? entry.secondId : entry.firstId;
      const toUserId = entry.netCents > 0 ? entry.firstId : entry.secondId;

      entry.items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

      results.push({
        pairKey: entry.pairKey,
        fromUserId,
        toUserId,
        fromMember: memberById.get(fromUserId) || { user_id: fromUserId, name: '', email: '' },
        toMember: memberById.get(toUserId) || { user_id: toUserId, name: '', email: '' },
        netAmount: Math.abs(entry.netCents) / 100,
        items: entry.items
      });
    });

    results.sort((a, b) => b.netAmount - a.netAmount);
    return results;
  }

  async function loadWorkspaceSplits(workspaceId) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !workspaceId) {
      return { splits: [], error: new Error('AUTH_OR_WORKSPACE_REQUIRED') };
    }
    try {
      const { data, error } = await client
        .from('transaction_splits')
        .select('id, transaction_id, workspace_id, user_id, amount, is_settled, settled_at')
        .eq('workspace_id', workspaceId);

      if (error) return { splits: [], error };
      const splits = (Array.isArray(data) ? data : []).map(normalizeSplitRow).filter(Boolean);
      return { splits, error: null };
    } catch (error) {
      return { splits: [], error };
    }
  }

  async function saveTransactionSplits(workspaceId, transactionId, paidByUserId, splits) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !workspaceId || !isValidUuid(transactionId)) {
      return { splits: [], error: new Error('INVALID_SPLIT_PARAMS') };
    }

    _lastWriteTimestamp.set(workspaceId, Date.now());
    try {
      const payerId = isValidUuid(paidByUserId) ? paidByUserId : user.id;

      // 1) Atualiza paid_by_user_id na transação pai
      const updTx = await client
        .from('transactions')
        .update({ paid_by_user_id: payerId })
        .eq('id', transactionId)
        .eq('workspace_id', workspaceId);

      if (updTx && updTx.error) {
        return { splits: [], error: updTx.error };
      }

      const lista = Array.isArray(splits) ? splits.filter((s) => s && isValidUuid(s.user_id) && Number(s.amount) > 0) : [];

      // 2) Se não há divisão, remove quaisquer splits anteriores desta transação
      if (lista.length === 0) {
        const delAll = await client
          .from('transaction_splits')
          .delete()
          .eq('workspace_id', workspaceId)
          .eq('transaction_id', transactionId);
        _lastWriteTimestamp.set(workspaceId, Date.now());
        return { splits: [], error: (delAll && delAll.error) || null };
      }

      // 3) Lê splits existentes desta transação para preservar IDs e remover desmarcados
      const existingRes = await client
        .from('transaction_splits')
        .select('id, user_id, is_settled, settled_at')
        .eq('workspace_id', workspaceId)
        .eq('transaction_id', transactionId);

      if (existingRes && existingRes.error) {
        return { splits: [], error: existingRes.error };
      }

      const existingRows = Array.isArray(existingRes && existingRes.data) ? existingRes.data : [];
      const existingByUser = new Map();
      existingRows.forEach((r) => {
        if (r && r.user_id) existingByUser.set(String(r.user_id), r);
      });

      const nowIso = new Date().toISOString();
      const upsertRows = lista.map((s) => {
        const uidVal = String(s.user_id);
        const prev = existingByUser.get(uidVal);
        const isPayer = uidVal === payerId;
        const settled = isPayer
          ? true
          : (s.is_settled !== undefined ? Boolean(s.is_settled) : Boolean(prev && prev.is_settled));
        const settledAt = settled
          ? (s.settled_at || (prev && prev.settled_at) || nowIso)
          : null;

        return {
          id: (prev && prev.id) || (isValidUuid(s.id) ? s.id : generateUuid()),
          transaction_id: transactionId,
          workspace_id: workspaceId,
          user_id: uidVal,
          amount: roundMoney(s.amount),
          is_settled: settled,
          settled_at: settledAt
        };
      });

      const upsertRes = await client
        .from('transaction_splits')
        .upsert(upsertRows, { onConflict: 'transaction_id,user_id' })
        .select('id, transaction_id, workspace_id, user_id, amount, is_settled, settled_at');

      if (upsertRes && upsertRes.error) {
        return { splits: [], error: upsertRes.error };
      }

      const keepUsers = new Set(upsertRows.map((r) => r.user_id));
      const removedUserIds = existingRows
        .map((r) => String(r.user_id))
        .filter((uidVal) => !keepUsers.has(uidVal));

      if (removedUserIds.length > 0) {
        const delRemoved = await client
          .from('transaction_splits')
          .delete()
          .eq('workspace_id', workspaceId)
          .eq('transaction_id', transactionId)
          .in('user_id', removedUserIds);
        if (delRemoved && delRemoved.error) {
          return { splits: [], error: delRemoved.error };
        }
      }

      _lastWriteTimestamp.set(workspaceId, Date.now());
      const saved = Array.isArray(upsertRes && upsertRes.data)
        ? upsertRes.data.map(normalizeSplitRow).filter(Boolean)
        : upsertRows.map(normalizeSplitRow).filter(Boolean);

      return { splits: saved, error: null };
    } catch (error) {
      return { splits: [], error };
    }
  }

  async function settlePairSplits(workspaceId, userAId, userBId) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !workspaceId || !userAId || !userBId) {
      return { settledIds: [], settledAt: null, error: new Error('INVALID_SETTLE_PARAMS') };
    }

    _lastWriteTimestamp.set(workspaceId, Date.now());
    try {
      const [txRes, spRes] = await Promise.all([
        client
          .from('transactions')
          .select('id, paid_by_user_id')
          .eq('workspace_id', workspaceId)
          .in('paid_by_user_id', [userAId, userBId]),
        client
          .from('transaction_splits')
          .select('id, transaction_id, user_id, is_settled')
          .eq('workspace_id', workspaceId)
          .eq('is_settled', false)
          .in('user_id', [userAId, userBId])
      ]);

      const err = (txRes && txRes.error) || (spRes && spRes.error);
      if (err) return { settledIds: [], settledAt: null, error: err };

      const payerByTx = new Map();
      (Array.isArray(txRes.data) ? txRes.data : []).forEach((tx) => {
        if (tx && tx.id && tx.paid_by_user_id) payerByTx.set(String(tx.id), String(tx.paid_by_user_id));
      });

      const idsToSettle = (Array.isArray(spRes.data) ? spRes.data : [])
        .filter((sp) => {
          if (!sp || sp.is_settled === true) return false;
          const payer = payerByTx.get(String(sp.transaction_id));
          if (!payer) return false;
          return (payer === userAId && sp.user_id === userBId)
            || (payer === userBId && sp.user_id === userAId);
        })
        .map((sp) => sp.id);

      const nowIso = new Date().toISOString();
      if (idsToSettle.length === 0) {
        return { settledIds: [], settledAt: nowIso, error: null };
      }

      const updRes = await client
        .from('transaction_splits')
        .update({ is_settled: true, settled_at: nowIso })
        .eq('workspace_id', workspaceId)
        .in('id', idsToSettle);

      if (updRes && updRes.error) {
        return { settledIds: [], settledAt: null, error: updRes.error };
      }

      _lastWriteTimestamp.set(workspaceId, Date.now());
      return { settledIds: idsToSettle, settledAt: nowIso, error: null };
    } catch (error) {
      return { settledIds: [], settledAt: null, error };
    }
  }

  async function setSplitSettled(splitId, isSettled) {
    const { client, user } = getClientAndUser();
    if (!client || !user || !splitId) {
      return { split: null, error: new Error('SPLIT_ID_REQUIRED') };
    }
    try {
      const settled = Boolean(isSettled);
      const nowIso = settled ? new Date().toISOString() : null;
      const { data, error } = await client
        .from('transaction_splits')
        .update({ is_settled: settled, settled_at: nowIso })
        .eq('id', splitId)
        .select('id, transaction_id, workspace_id, user_id, amount, is_settled, settled_at')
        .maybeSingle();

      if (error) return { split: null, error };
      if (data && data.workspace_id) {
        _lastWriteTimestamp.set(data.workspace_id, Date.now());
      }
      return { split: data ? normalizeSplitRow(data) : null, error: null };
    } catch (error) {
      return { split: null, error };
    }
  }

  const CofinDB = {
    isValidUuid,
    generateUuid,
    loadWorkspaceData,
    syncWorkspaceState,
    scheduleWorkspaceSync,
    cancelPendingWorkspaceSync,
    loadWorkspaceCache,
    saveWorkspaceCache,
    clearWorkspaceCache,
    loadUserPreferences,
    saveUserPreferences,
    subscribeWorkspaceRealtime,
    unsubscribeWorkspaceRealtime,
    inspectLocalState,
    migrateLocalStateToWorkspace,
    onSyncStatusChange,
    loadWorkspaceSplits,
    saveTransactionSplits,
    settlePairSplits,
    setSplitSettled,
    computeEqualSplitShares,
    calculateNetSettlements,
    // Expostos também para testes unitários dos mapeadores
    _mappers: {
      mapAccountsToRows,
      mapRowsToLocalAccounts,
      mapCategoriesToRows,
      mapRowsToLocalCategories,
      mapTransactionToRow,
      mapRowToLocalTransaction,
      mapRuleToRow,
      mapRowToLocalRule,
      mapMemoryToRows,
      mapRowsToLocalMemory
    }
  };

  globalScope.CofinDB = CofinDB;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CofinDB;
  }
})(typeof window !== 'undefined' ? window : globalThis);
