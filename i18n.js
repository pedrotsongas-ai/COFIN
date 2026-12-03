/* ================= COFIN — SISTEMA DE INTERNACIONALIZAÇÃO (i18n) ================= */
(function (globalScope) {
  'use strict';

  const COFIN_I18N_STORAGE_KEY = 'cofin-idioma';

  const COFIN_I18N_LANGS = {
    'pt-BR': { code: 'pt-BR', short: 'PT', locale: 'pt-BR', label: 'Português (BR)' },
    'en':    { code: 'en',    short: 'EN', locale: 'en-US', label: 'English' },
    'es':    { code: 'es',    short: 'ES', locale: 'es-ES', label: 'Español' },
    'fr':    { code: 'fr',    short: 'FR', locale: 'fr-FR', label: 'Français' }
  };

  const COFIN_I18N_MONTHS = {
    'pt-BR': {
      full:  ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],
      short: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
    },
    'en': {
      full:  ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    },
    'es': {
      full:  ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
      short: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
    },
    'fr': {
      full:  ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'],
      short: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']
    }
  };

  const COFIN_I18N_DICT = {
    'pt-BR': {
      // Sidebar & Navegação
      'nav.section.main': 'Principal',
      'nav.section.commitments': 'Compromissos',
      'nav.section.planning': 'Planejamento & Análise',
      'nav.section.settings': 'Configurações',
      'nav.dashboard': 'Dashboard',
      'nav.transactions': 'Lançamentos',
      'nav.cards': 'Cartões & Faturas',
      'nav.cardsShort': 'Cartões',
      'nav.recurring': 'Assinaturas & Recorrentes',
      'nav.recurringShort': 'Recorrentes',
      'nav.goals': 'Metas & Cofres',
      'nav.debts': 'Dívidas & Terceiros',
      'nav.debtsShort': 'Dívidas',
      'nav.reports': 'Relatórios',
      'nav.warranties': 'Garantias Ativas',
      'nav.categoriesAccounts': 'Categorias & Contas',
      'nav.syncOneDrive': 'Sincronizar OneDrive',
      'nav.more': 'Mais',
      'nav.moreOptions': 'Mais opções',
      'nav.newTransaction': 'Novo Lançamento',
      'nav.collapseMenu': 'Recolher menu',
      'nav.expandMenu': 'Expandir menu',

      // Barra superior
      'topbar.searchTitle': 'Buscar (Ctrl+K)',
      'topbar.stealthMode': 'Stealth Mode',
      'topbar.stealthActive': 'Stealth Ativo',
      'topbar.stealthTitle': 'Modo Stealth / Ocultar Valores (Alt+P)',
      'topbar.stealthActivatedToast': 'Modo Stealth ativado (Valores ocultados).',
      'topbar.stealthDeactivatedToast': 'Modo Stealth desativado.',
      'topbar.hideValues': 'Ocultar Valores',
      'topbar.showValues': 'Mostrar Valores',
      'topbar.lockNow': 'Bloquear agora',
      'topbar.transfer': 'Transferir',
      'topbar.transferTitle': 'Nova transferência',
      'topbar.newTransaction': 'Novo lançamento',
      'topbar.minimize': 'Minimizar',
      'topbar.maximize': 'Maximizar',
      'topbar.close': 'Fechar',

      // Seletor de mês/ano
      'period.currentMonth': 'Mês atual',
      'period.prevMonth': 'Mês anterior',
      'period.nextMonth': 'Próximo mês',
      'period.prevYear': 'Ano anterior',
      'period.nextYear': 'Próximo ano',
      'period.chooseMonthYear': 'Escolher mês e ano',
      'period.selectedPeriod': 'Período selecionado: {period}',
      'period.backToCurrent': 'Voltar para mês atual',
      'period.today': 'Hoje',
      'period.allMonths': 'Todos os meses',

      // Dashboard toolbar & modo edição
      'dash.customize': 'Personalizar',
      'dash.customizeTitle': 'Personalizar ordem e visibilidade dos widgets do dashboard',
      'dash.connectBank': 'Conectar Banco (Pluggy)',
      'dash.reconcileOfx': 'Conciliar .OFX',
      'dash.monthClosing': 'Fechamento do Mês',
      'dash.purchaseSim': 'Simulador de Compra',
      'dash.cashVsInstallment': 'À Vista vs Parcelado',
      'dash.editBarHint': 'Modo de personalização: arraste os blocos ou suas bordas para redimensionar, use ↔ / ↑ / ↓ ou oculte widgets.',
      'dash.kpisLabel': 'KPIs:',
      'dash.kpiCompact': 'Compacto',
      'dash.kpiNormal': 'Normal',
      'dash.kpiLarge': 'Ampliado',
      'dash.restoreDefault': 'Restaurar padrão',
      'dash.done': 'Concluir',

      // Dashboard KPIs
      'kpi.availableBalance': 'Saldo Disponível',
      'kpi.availableBalanceSub': 'livre para uso diário',
      'kpi.availableBalanceExcludes': 'Exclui {value} guardados em Metas',
      'kpi.availableBalanceTitle': 'Ver saldos detalhados por conta e cartão',
      'kpi.totalEquity': 'Patrimônio Total',
      'kpi.totalEquitySub': 'saldo consolidado das contas',
      'kpi.totalEquityIncludes': 'inclui {value} retidos em Metas',
      'kpi.totalEquityTitle': 'Ver saldo consolidado por conta e cartão',
      'kpi.monthIncome': 'Receitas no mês',
      'kpi.monthIncomeTitle': 'Ver receitas do mês em Lançamentos',
      'kpi.monthExpense': 'Despesas no mês',
      'kpi.monthExpenseTitle': 'Ver despesas do mês em Lançamentos',
      'kpi.currentMonthLower': 'mês atual',
      'kpi.viewTransactions': 'ver lançamentos',
      'kpi.monthResult': 'Resultado do mês',
      'kpi.monthResultTitle': 'Ver todos os lançamentos do mês',
      'kpi.incomeMinusExpense': 'receitas - despesas',
      'kpi.viewMonth': 'ver mês',
      'kpi.savingsRate': 'Taxa de poupança',
      'kpi.savingsRateTitle': 'Ver evolução da taxa de poupança em Relatórios',
      'kpi.noIncomeThisMonth': 'sem receita neste mês',
      'kpi.prevMonthRate': 'mês anterior: {pct} · ref.: 20%',

      // Dashboard Widgets
      'widget.chartTitle6m': 'Receitas x despesas — últimos 6 meses',
      'widget.chartTitleUntil': 'Receitas x despesas — 6 meses até {month}',
      'widget.accountsCards': 'Saldo por conta & Cartões',
      'widget.reconcileBalance': 'Conciliar Saldo',
      'widget.cards': 'Cartões',
      'widget.reimbursements': 'A Recuperar (Dinheiro na Rua / Reembolsos)',
      'widget.top3Expenses': 'Top 3 Gastos do Mês',
      'widget.antiGoals': 'Anti-Metas (Redução de Hábitos)',
      'widget.pendingInstallments': 'Parcelas e lançamentos pendentes',
      'widget.latestTransactions': 'Últimos lançamentos',
      'widget.viewAll': 'Ver todos',
      'widget.name.kpis-resumo': 'KPIs Principais',
      'widget.name.smart-insights': 'Alertas e Insights',
      'widget.name.grafico-patrimonio': 'Receitas x Despesas (6m)',
      'widget.name.cartoes-banco': 'Saldo por Conta & Cartões',
      'widget.name.reembolsos-pendentes': 'A Recuperar / Reembolsos',
      'widget.name.top-categorias': 'Top 3 Gastos do Mês',
      'widget.name.anti-metas': 'Anti-Metas',
      'widget.name.lancamentos-pendentes': 'Parcelas e Pendentes',
      'widget.name.ultimos-lancamentos': 'Últimos Lançamentos',

      // Tabelas & Filtros comuns
      'table.date': 'Data',
      'table.description': 'Descrição',
      'table.category': 'Categoria',
      'table.account': 'Conta',
      'table.status': 'Status',
      'table.amount': 'Valor',
      'filter.all': 'Todos',
      'filter.income': 'Receitas',
      'filter.expense': 'Despesas',
      'filter.transfers': 'Transferências',
      'filter.allStatus': 'Todos status',
      'filter.paid': 'Pagos',
      'filter.pending': 'Pendentes',
      'filter.byDate': 'Por Data',
      'filter.byStatement': 'Por Fatura',
      'filter.searchPlaceholder': 'Buscar descrição...',
      'filter.last3m': 'Últimos 3 meses',
      'filter.last6m': 'Últimos 6 meses',
      'filter.last12m': 'Últimos 12 meses',
      'filter.allHashtags': 'Todas as #Hashtags',
      'filter.triage': 'Triagem',
      'filter.trash': 'Lixeira',
      'filter.cardsStyle': 'Estilo Cards',
      'filter.calendar': 'Calendário',
      'filter.selectionMode': 'Modo Seleção',
      'filter.importStatement': 'Importar Extrato',
      'filter.addQuick': 'Lançar',
      'filter.quickPlaceholder': 'Lançamento rápido — ex: "Uber 25,90 ontem no Nubank", "Ifood 50 hoje Itaú", "recebi 300 freela na Carteira"',
      'filter.emptyTransactions': 'Nenhum lançamento encontrado',
      'filter.emptyTransactionsSub': 'Registre suas despesas e receitas para acompanhar seu fluxo financeiro.',
      'filter.createTransaction': 'Criar lançamento',
      'reports.spendingByCategory': 'Gastos por categoria',
      'reports.momSub': 'Comparativo Inteligente (MoM): mês atual vs mês anterior',

      // Menu flutuante da sidebar (rodapé)
      'menu.preferences': 'Preferências',
      'menu.changePassword': 'Alterar senha',
      'menu.changePasswordSoon': 'Disponível em breve com a integração PostgreSQL',
      'menu.soon': 'Em breve',
      'menu.downloadBackup': 'Baixar backup',
      'menu.checkUpdates': 'Verificar atualizações',
      'menu.appearance': 'Aparência',
      'menu.language': 'Idioma',
      'menu.versionLabel': 'Versão v{version}',
      'menu.versionTooltip': 'Ver novidades da atualização (Changelog)',

      // Sync status tooltips
      'sync.savedLocal': 'Salvo automaticamente no PC',
      'sync.errorReading': 'Erro ao ler os dados',
      'sync.uploading': 'Enviando para a nuvem...',
      'sync.downloading': 'Carregando planilha...',
      'sync.synced': 'Sincronizado com a nuvem',
      'sync.failed': 'Falha ao sincronizar — tentando depois',

      // Modal Temas
      'themes.title': 'Temas',
      'themes.subtitle': 'Escolha o modo e a paleta do painel. A noz do esquilo e os gráficos atualizam na hora.',
      'themes.modeLight': 'Claro',
      'themes.modeDark': 'Escuro',
      'themes.modeSystem': 'Sistema',
      'themes.name.cofin': 'COFIN',
      'themes.name.oceano': 'Oceano',
      'themes.name.floresta': 'Floresta',
      'themes.name.por-do-sol': 'Pôr do sol',
      'themes.name.grafite': 'Grafite',
      'themes.name.meia-noite': 'Meia-noite',
      'themes.name.terminal': 'Terminal',
      'themes.name.nebulosa': 'Nebulosa',
      'themes.name.alto-contraste': 'Alto contraste',

      // Modal Baixar backup
      'backupModal.title': 'Baixar backup',
      'backupModal.subtitle': 'Um arquivo com todas as contas, transações, categorias e regras deste painel, em JSON.',
      'backupModal.passwordLabel': 'Senha (opcional)',
      'backupModal.passwordPlaceholder': 'Deixe em branco para um backup sem criptografia',
      'backupModal.cancel': 'Cancelar',
      'backupModal.confirm': 'Baixar backup',
      'backupModal.successPlain': 'Backup JSON baixado com sucesso!',
      'backupModal.successEncrypted': 'Backup criptografado (AES-GCM) baixado com sucesso!',
      'backupModal.cryptoError': 'Não foi possível criptografar o backup neste navegador.',

      // Modal Verificar atualizações
      'updatesModal.title': 'Atualizações do COFIN',
      'updatesModal.running': 'em execução',
      'updatesModal.upToDate': 'Você está na versão mais recente — v{version}',
      'updatesModal.available': 'Nova versão disponível — v{version}',
      'updatesModal.checking': 'Verificando atualizações...',
      'updatesModal.autoCheck': 'Verificar novas atualizações automaticamente',
      'updatesModal.close': 'Fechar',

      // Patch Notes & Comum
      'patchNotes.title': 'Novidades da Atualização (Patch Notes)',
      'patchNotes.cta': 'Entendido, explorar novidades',
      'common.close': 'Fechar',
      'language.changedToast': 'Idioma alterado para {lang}.'
    },

    'en': {
      'nav.section.main': 'Main',
      'nav.section.commitments': 'Commitments',
      'nav.section.planning': 'Planning & Analysis',
      'nav.section.settings': 'Settings',
      'nav.dashboard': 'Dashboard',
      'nav.transactions': 'Transactions',
      'nav.cards': 'Cards & Statements',
      'nav.cardsShort': 'Cards',
      'nav.recurring': 'Subscriptions & Recurring',
      'nav.recurringShort': 'Recurring',
      'nav.goals': 'Goals & Vaults',
      'nav.debts': 'Debts & Splits',
      'nav.debtsShort': 'Debts',
      'nav.reports': 'Reports',
      'nav.warranties': 'Active Warranties',
      'nav.categoriesAccounts': 'Categories & Accounts',
      'nav.syncOneDrive': 'Sync OneDrive',
      'nav.more': 'More',
      'nav.moreOptions': 'More options',
      'nav.newTransaction': 'New Transaction',
      'nav.collapseMenu': 'Collapse menu',
      'nav.expandMenu': 'Expand menu',

      'topbar.searchTitle': 'Search (Ctrl+K)',
      'topbar.stealthMode': 'Stealth Mode',
      'topbar.stealthActive': 'Stealth Active',
      'topbar.stealthTitle': 'Stealth Mode / Hide Amounts (Alt+P)',
      'topbar.stealthActivatedToast': 'Stealth Mode enabled (amounts hidden).',
      'topbar.stealthDeactivatedToast': 'Stealth Mode disabled.',
      'topbar.hideValues': 'Hide Amounts',
      'topbar.showValues': 'Show Amounts',
      'topbar.lockNow': 'Lock now',
      'topbar.transfer': 'Transfer',
      'topbar.transferTitle': 'New transfer',
      'topbar.newTransaction': 'New transaction',
      'topbar.minimize': 'Minimize',
      'topbar.maximize': 'Maximize',
      'topbar.close': 'Close',

      'period.currentMonth': 'Current month',
      'period.prevMonth': 'Previous month',
      'period.nextMonth': 'Next month',
      'period.prevYear': 'Previous year',
      'period.nextYear': 'Next year',
      'period.chooseMonthYear': 'Select month and year',
      'period.selectedPeriod': 'Selected period: {period}',
      'period.backToCurrent': 'Back to current month',
      'period.today': 'Today',
      'period.allMonths': 'All months',

      'dash.customize': 'Customize',
      'dash.customizeTitle': 'Customize dashboard widget order, size, and visibility',
      'dash.connectBank': 'Connect Bank (Pluggy)',
      'dash.reconcileOfx': 'Reconcile .OFX',
      'dash.monthClosing': 'Month Closing',
      'dash.purchaseSim': 'Purchase Simulator',
      'dash.cashVsInstallment': 'Cash vs Installments',
      'dash.editBarHint': 'Customize mode: drag cards or edges to resize, use ↔ / ↑ / ↓, or hide widgets.',
      'dash.kpisLabel': 'KPIs:',
      'dash.kpiCompact': 'Compact',
      'dash.kpiNormal': 'Normal',
      'dash.kpiLarge': 'Large',
      'dash.restoreDefault': 'Restore default',
      'dash.done': 'Done',

      'kpi.availableBalance': 'Available Balance',
      'kpi.availableBalanceSub': 'free for daily spending',
      'kpi.availableBalanceExcludes': 'Excludes {value} reserved in Goals',
      'kpi.availableBalanceTitle': 'View detailed balances by account and card',
      'kpi.totalEquity': 'Total Net Worth',
      'kpi.totalEquitySub': 'consolidated account balance',
      'kpi.totalEquityIncludes': 'includes {value} reserved in Goals',
      'kpi.totalEquityTitle': 'View consolidated balance by account and card',
      'kpi.monthIncome': 'Monthly Income',
      'kpi.monthIncomeTitle': 'View monthly income in Transactions',
      'kpi.monthExpense': 'Monthly Expenses',
      'kpi.monthExpenseTitle': 'View monthly expenses in Transactions',
      'kpi.currentMonthLower': 'current month',
      'kpi.viewTransactions': 'view transactions',
      'kpi.monthResult': 'Monthly Result',
      'kpi.monthResultTitle': 'View all transactions for this month',
      'kpi.incomeMinusExpense': 'income - expenses',
      'kpi.viewMonth': 'view month',
      'kpi.savingsRate': 'Savings Rate',
      'kpi.savingsRateTitle': 'View savings rate trend in Reports',
      'kpi.noIncomeThisMonth': 'no income this month',
      'kpi.prevMonthRate': 'previous month: {pct} · target: 20%',

      'widget.chartTitle6m': 'Income vs Expenses — last 6 months',
      'widget.chartTitleUntil': 'Income vs Expenses — 6 months up to {month}',
      'widget.accountsCards': 'Accounts & Credit Cards',
      'widget.reconcileBalance': 'Reconcile Balance',
      'widget.cards': 'Cards',
      'widget.reimbursements': 'To Recover (Receivables / Reimbursements)',
      'widget.top3Expenses': 'Top 3 Monthly Expenses',
      'widget.antiGoals': 'Anti-Goals (Habit Reduction)',
      'widget.pendingInstallments': 'Pending Installments & Bills',
      'widget.latestTransactions': 'Latest Transactions',
      'widget.viewAll': 'View all',
      'widget.name.kpis-resumo': 'Main KPIs',
      'widget.name.smart-insights': 'Alerts & Insights',
      'widget.name.grafico-patrimonio': 'Income vs Expenses (6m)',
      'widget.name.cartoes-banco': 'Accounts & Credit Cards',
      'widget.name.reembolsos-pendentes': 'Receivables / Reimbursements',
      'widget.name.top-categorias': 'Top 3 Monthly Expenses',
      'widget.name.anti-metas': 'Anti-Goals',
      'widget.name.lancamentos-pendentes': 'Pending & Installments',
      'widget.name.ultimos-lancamentos': 'Latest Transactions',

      'table.date': 'Date',
      'table.description': 'Description',
      'table.category': 'Category',
      'table.account': 'Account',
      'table.status': 'Status',
      'table.amount': 'Amount',
      'filter.all': 'All',
      'filter.income': 'Income',
      'filter.expense': 'Expenses',
      'filter.transfers': 'Transfers',
      'filter.allStatus': 'All statuses',
      'filter.paid': 'Paid',
      'filter.pending': 'Pending',
      'filter.byDate': 'By Date',
      'filter.byStatement': 'By Statement',
      'filter.searchPlaceholder': 'Search description...',
      'filter.last3m': 'Last 3 months',
      'filter.last6m': 'Last 6 months',
      'filter.last12m': 'Last 12 months',
      'filter.allHashtags': 'All #Hashtags',
      'filter.triage': 'Triage',
      'filter.trash': 'Trash',
      'filter.cardsStyle': 'Cards View',
      'filter.calendar': 'Calendar',
      'filter.selectionMode': 'Selection Mode',
      'filter.importStatement': 'Import Statement',
      'filter.addQuick': 'Add',
      'filter.quickPlaceholder': 'Quick add — e.g. "Uber 25.90 yesterday on Nubank", "Lunch 50 today", "received 300 freelance"',
      'filter.emptyTransactions': 'No transactions found',
      'filter.emptyTransactionsSub': 'Record your expenses and income to track your cash flow.',
      'filter.createTransaction': 'Create transaction',
      'reports.spendingByCategory': 'Spending by category',
      'reports.momSub': 'Smart Comparison (MoM): current month vs previous month',

      'menu.preferences': 'Preferences',
      'menu.changePassword': 'Change password',
      'menu.changePasswordSoon': 'Coming soon with PostgreSQL integration',
      'menu.soon': 'Soon',
      'menu.downloadBackup': 'Download backup',
      'menu.checkUpdates': 'Check for updates',
      'menu.appearance': 'Appearance',
      'menu.language': 'Language',
      'menu.versionLabel': 'Version v{version}',
      'menu.versionTooltip': 'View release notes (Changelog)',

      'sync.savedLocal': 'Saved automatically on this PC',
      'sync.errorReading': 'Error reading local data',
      'sync.uploading': 'Uploading to cloud...',
      'sync.downloading': 'Loading spreadsheet...',
      'sync.synced': 'Synced with cloud',
      'sync.failed': 'Sync failed — retrying later',

      'themes.title': 'Themes',
      'themes.subtitle': 'Choose the dashboard mode and palette. The squirrel acorn and charts update live.',
      'themes.modeLight': 'Light',
      'themes.modeDark': 'Dark',
      'themes.modeSystem': 'System',
      'themes.name.cofin': 'COFIN',
      'themes.name.oceano': 'Ocean',
      'themes.name.floresta': 'Forest',
      'themes.name.por-do-sol': 'Sunset',
      'themes.name.grafite': 'Graphite',
      'themes.name.meia-noite': 'Midnight',
      'themes.name.terminal': 'Terminal',
      'themes.name.nebulosa': 'Nebula',
      'themes.name.alto-contraste': 'High contrast',

      'backupModal.title': 'Download backup',
      'backupModal.subtitle': 'A single JSON file containing all accounts, transactions, categories, and rules from this dashboard.',
      'backupModal.passwordLabel': 'Password (optional)',
      'backupModal.passwordPlaceholder': 'Leave blank for an unencrypted backup',
      'backupModal.cancel': 'Cancel',
      'backupModal.confirm': 'Download backup',
      'backupModal.successPlain': 'JSON backup downloaded successfully!',
      'backupModal.successEncrypted': 'Encrypted backup (AES-GCM) downloaded successfully!',
      'backupModal.cryptoError': 'Could not encrypt the backup in this environment.',

      'updatesModal.title': 'COFIN Updates',
      'updatesModal.running': 'running',
      'updatesModal.upToDate': 'You are on the latest version — v{version}',
      'updatesModal.available': 'New version available — v{version}',
      'updatesModal.checking': 'Checking for updates...',
      'updatesModal.autoCheck': 'Check for new updates automatically',
      'updatesModal.close': 'Close',

      'patchNotes.title': 'Release Notes (Changelog)',
      'patchNotes.cta': 'Got it, explore updates',
      'common.close': 'Close',
      'language.changedToast': 'Language switched to {lang}.'
    },

    'es': {
      'nav.section.main': 'Principal',
      'nav.section.commitments': 'Compromisos',
      'nav.section.planning': 'Planificación y Análisis',
      'nav.section.settings': 'Configuración',
      'nav.dashboard': 'Panel',
      'nav.transactions': 'Movimientos',
      'nav.cards': 'Tarjetas y Facturas',
      'nav.cardsShort': 'Tarjetas',
      'nav.recurring': 'Suscripciones y Recurrentes',
      'nav.recurringShort': 'Recurrentes',
      'nav.goals': 'Metas y Reservas',
      'nav.debts': 'Deudas y Terceros',
      'nav.debtsShort': 'Deudas',
      'nav.reports': 'Informes',
      'nav.warranties': 'Garantías Activas',
      'nav.categoriesAccounts': 'Categorías y Cuentas',
      'nav.syncOneDrive': 'Sincronizar OneDrive',
      'nav.more': 'Más',
      'nav.moreOptions': 'Más opciones',
      'nav.newTransaction': 'Nuevo Movimiento',
      'nav.collapseMenu': 'Contraer menú',
      'nav.expandMenu': 'Expandir menú',

      'topbar.searchTitle': 'Buscar (Ctrl+K)',
      'topbar.stealthMode': 'Modo Stealth',
      'topbar.stealthActive': 'Stealth Activo',
      'topbar.stealthTitle': 'Modo Stealth / Ocultar Valores (Alt+P)',
      'topbar.stealthActivatedToast': 'Modo Stealth activado (valores ocultos).',
      'topbar.stealthDeactivatedToast': 'Modo Stealth desactivado.',
      'topbar.hideValues': 'Ocultar Valores',
      'topbar.showValues': 'Mostrar Valores',
      'topbar.lockNow': 'Bloquear ahora',
      'topbar.transfer': 'Transferir',
      'topbar.transferTitle': 'Nueva transferencia',
      'topbar.newTransaction': 'Nuevo movimiento',
      'topbar.minimize': 'Minimizar',
      'topbar.maximize': 'Maximizar',
      'topbar.close': 'Cerrar',

      'period.currentMonth': 'Mes actual',
      'period.prevMonth': 'Mes anterior',
      'period.nextMonth': 'Mes siguiente',
      'period.prevYear': 'Año anterior',
      'period.nextYear': 'Año siguiente',
      'period.chooseMonthYear': 'Elegir mes y año',
      'period.selectedPeriod': 'Período seleccionado: {period}',
      'period.backToCurrent': 'Volver al mes actual',
      'period.today': 'Hoy',
      'period.allMonths': 'Todos los meses',

      'dash.customize': 'Personalizar',
      'dash.customizeTitle': 'Personalizar orden, tamaño y visibilidad de los widgets',
      'dash.connectBank': 'Conectar Banco (Pluggy)',
      'dash.reconcileOfx': 'Conciliar .OFX',
      'dash.monthClosing': 'Cierre del Mes',
      'dash.purchaseSim': 'Simulador de Compra',
      'dash.cashVsInstallment': 'Contado vs Cuotas',
      'dash.editBarHint': 'Modo de personalización: arrastra bloques o bordes para redimensionar, usa ↔ / ↑ / ↓ u oculta widgets.',
      'dash.kpisLabel': 'KPIs:',
      'dash.kpiCompact': 'Compacto',
      'dash.kpiNormal': 'Normal',
      'dash.kpiLarge': 'Ampliado',
      'dash.restoreDefault': 'Restaurar predeterminado',
      'dash.done': 'Listo',

      'kpi.availableBalance': 'Saldo Disponible',
      'kpi.availableBalanceSub': 'libre para uso diario',
      'kpi.availableBalanceExcludes': 'Excluye {value} guardados en Metas',
      'kpi.availableBalanceTitle': 'Ver saldos detallados por cuenta y tarjeta',
      'kpi.totalEquity': 'Patrimonio Total',
      'kpi.totalEquitySub': 'saldo consolidado de cuentas',
      'kpi.totalEquityIncludes': 'incluye {value} reservados en Metas',
      'kpi.totalEquityTitle': 'Ver saldo consolidado por cuenta y tarjeta',
      'kpi.monthIncome': 'Ingresos del mes',
      'kpi.monthIncomeTitle': 'Ver ingresos del mes en Movimientos',
      'kpi.monthExpense': 'Gastos del mes',
      'kpi.monthExpenseTitle': 'Ver gastos del mes en Movimientos',
      'kpi.currentMonthLower': 'mes actual',
      'kpi.viewTransactions': 'ver movimientos',
      'kpi.monthResult': 'Resultado del mes',
      'kpi.monthResultTitle': 'Ver todos los movimientos del mes',
      'kpi.incomeMinusExpense': 'ingresos - gastos',
      'kpi.viewMonth': 'ver mes',
      'kpi.savingsRate': 'Tasa de ahorro',
      'kpi.savingsRateTitle': 'Ver evolución de la tasa de ahorro en Informes',
      'kpi.noIncomeThisMonth': 'sin ingresos este mes',
      'kpi.prevMonthRate': 'mes anterior: {pct} · ref.: 20%',

      'widget.chartTitle6m': 'Ingresos vs gastos — últimos 6 meses',
      'widget.chartTitleUntil': 'Ingresos vs gastos — 6 meses hasta {month}',
      'widget.accountsCards': 'Saldo por cuenta y Tarjetas',
      'widget.reconcileBalance': 'Conciliar Saldo',
      'widget.cards': 'Tarjetas',
      'widget.reimbursements': 'Por Recuperar (Reembolsos)',
      'widget.top3Expenses': 'Top 3 Gastos del Mes',
      'widget.antiGoals': 'Anti-Metas (Reducción de Hábitos)',
      'widget.pendingInstallments': 'Cuotas y movimientos pendientes',
      'widget.latestTransactions': 'Últimos movimientos',
      'widget.viewAll': 'Ver todos',
      'widget.name.kpis-resumo': 'KPIs Principales',
      'widget.name.smart-insights': 'Alertas e Insights',
      'widget.name.grafico-patrimonio': 'Ingresos vs Gastos (6m)',
      'widget.name.cartoes-banco': 'Saldo por Cuenta y Tarjetas',
      'widget.name.reembolsos-pendentes': 'Por Recuperar / Reembolsos',
      'widget.name.top-categorias': 'Top 3 Gastos del Mes',
      'widget.name.anti-metas': 'Anti-Metas',
      'widget.name.lancamentos-pendentes': 'Cuotas y Pendientes',
      'widget.name.ultimos-lancamentos': 'Últimos Movimientos',

      'table.date': 'Fecha',
      'table.description': 'Descripción',
      'table.category': 'Categoría',
      'table.account': 'Cuenta',
      'table.status': 'Estado',
      'table.amount': 'Importe',
      'filter.all': 'Todos',
      'filter.income': 'Ingresos',
      'filter.expense': 'Gastos',
      'filter.transfers': 'Transferencias',
      'filter.allStatus': 'Todos los estados',
      'filter.paid': 'Pagados',
      'filter.pending': 'Pendientes',
      'filter.byDate': 'Por Fecha',
      'filter.byStatement': 'Por Factura',
      'filter.searchPlaceholder': 'Buscar descripción...',
      'filter.last3m': 'Últimos 3 meses',
      'filter.last6m': 'Últimos 6 meses',
      'filter.last12m': 'Últimos 12 meses',
      'filter.allHashtags': 'Todas las #Hashtags',
      'filter.triage': 'Bandeja',
      'filter.trash': 'Papelera',
      'filter.cardsStyle': 'Vista Tarjetas',
      'filter.calendar': 'Calendario',
      'filter.selectionMode': 'Modo Selección',
      'filter.importStatement': 'Importar Extracto',
      'filter.addQuick': 'Agregar',
      'filter.quickPlaceholder': 'Registro rápido — ej: "Uber 25,90 ayer en Nubank", "Almuerzo 50 hoy"',
      'filter.emptyTransactions': 'No se encontraron movimientos',
      'filter.emptyTransactionsSub': 'Registra tus gastos e ingresos para seguir tu flujo financiero.',
      'filter.createTransaction': 'Crear movimiento',
      'reports.spendingByCategory': 'Gastos por categoría',
      'reports.momSub': 'Comparativo Inteligente (MoM): mes actual vs mes anterior',

      'menu.preferences': 'Preferencias',
      'menu.changePassword': 'Cambiar contraseña',
      'menu.changePasswordSoon': 'Disponible pronto con la integración PostgreSQL',
      'menu.soon': 'Pronto',
      'menu.downloadBackup': 'Descargar respaldo',
      'menu.checkUpdates': 'Buscar actualizaciones',
      'menu.appearance': 'Apariencia',
      'menu.language': 'Idioma',
      'menu.versionLabel': 'Versión v{version}',
      'menu.versionTooltip': 'Ver novedades de la actualización (Changelog)',

      'sync.savedLocal': 'Guardado automáticamente en el PC',
      'sync.errorReading': 'Error al leer los datos',
      'sync.uploading': 'Subiendo a la nube...',
      'sync.downloading': 'Cargando hoja de cálculo...',
      'sync.synced': 'Sincronizado con la nube',
      'sync.failed': 'Error al sincronizar — reintentando luego',

      'themes.title': 'Temas',
      'themes.subtitle': 'Elige el modo y la paleta del panel. La bellota y los gráficos se actualizan al instante.',
      'themes.modeLight': 'Claro',
      'themes.modeDark': 'Oscuro',
      'themes.modeSystem': 'Sistema',
      'themes.name.cofin': 'COFIN',
      'themes.name.oceano': 'Océano',
      'themes.name.floresta': 'Bosque',
      'themes.name.por-do-sol': 'Atardecer',
      'themes.name.grafite': 'Grafito',
      'themes.name.meia-noite': 'Medianoche',
      'themes.name.terminal': 'Terminal',
      'themes.name.nebulosa': 'Nebulosa',
      'themes.name.alto-contraste': 'Alto contraste',

      'backupModal.title': 'Descargar respaldo',
      'backupModal.subtitle': 'Un archivo con todas las cuentas, transacciones, categorías y reglas de este panel, en JSON.',
      'backupModal.passwordLabel': 'Contraseña (opcional)',
      'backupModal.passwordPlaceholder': 'Déjalo en blanco para un respaldo sin cifrado',
      'backupModal.cancel': 'Cancelar',
      'backupModal.confirm': 'Descargar respaldo',
      'backupModal.successPlain': '¡Respaldo JSON descargado con éxito!',
      'backupModal.successEncrypted': '¡Respaldo cifrado (AES-GCM) descargado con éxito!',
      'backupModal.cryptoError': 'No se pudo cifrar el respaldo en este navegador.',

      'updatesModal.title': 'Actualizaciones de COFIN',
      'updatesModal.running': 'en ejecución',
      'updatesModal.upToDate': 'Tienes la versión más reciente — v{version}',
      'updatesModal.available': 'Nueva versión disponible — v{version}',
      'updatesModal.checking': 'Buscando actualizaciones...',
      'updatesModal.autoCheck': 'Buscar nuevas actualizaciones automáticamente',
      'updatesModal.close': 'Cerrar',

      'patchNotes.title': 'Novedades de la Actualización (Changelog)',
      'patchNotes.cta': 'Entendido, explorar novedades',
      'common.close': 'Cerrar',
      'language.changedToast': 'Idioma cambiado a {lang}.'
    },

    'fr': {
      'nav.section.main': 'Principal',
      'nav.section.commitments': 'Engagements',
      'nav.section.planning': 'Planification & Analyse',
      'nav.section.settings': 'Paramètres',
      'nav.dashboard': 'Tableau de bord',
      'nav.transactions': 'Transactions',
      'nav.cards': 'Cartes & Relevés',
      'nav.cardsShort': 'Cartes',
      'nav.recurring': 'Abonnements & Récurrents',
      'nav.recurringShort': 'Récurrents',
      'nav.goals': 'Objectifs & Coffres',
      'nav.debts': 'Dettes & Partages',
      'nav.debtsShort': 'Dettes',
      'nav.reports': 'Rapports',
      'nav.warranties': 'Garanties Actives',
      'nav.categoriesAccounts': 'Catégories & Comptes',
      'nav.syncOneDrive': 'Synchroniser OneDrive',
      'nav.more': 'Plus',
      'nav.moreOptions': 'Plus d’options',
      'nav.newTransaction': 'Nouvelle Transaction',
      'nav.collapseMenu': 'Réduire le menu',
      'nav.expandMenu': 'Développer le menu',

      'topbar.searchTitle': 'Rechercher (Ctrl+K)',
      'topbar.stealthMode': 'Mode Furtif',
      'topbar.stealthActive': 'Furtif Actif',
      'topbar.stealthTitle': 'Mode Furtif / Masquer les montants (Alt+P)',
      'topbar.stealthActivatedToast': 'Mode Furtif activé (montants masqués).',
      'topbar.stealthDeactivatedToast': 'Mode Furtif désactivé.',
      'topbar.hideValues': 'Masquer les montants',
      'topbar.showValues': 'Afficher les montants',
      'topbar.lockNow': 'Verrouiller',
      'topbar.transfer': 'Virer',
      'topbar.transferTitle': 'Nouveau virement',
      'topbar.newTransaction': 'Nouvelle transaction',
      'topbar.minimize': 'Réduire',
      'topbar.maximize': 'Agrandir',
      'topbar.close': 'Fermer',

      'period.currentMonth': 'Mois en cours',
      'period.prevMonth': 'Mois précédent',
      'period.nextMonth': 'Mois suivant',
      'period.prevYear': 'Année précédente',
      'period.nextYear': 'Année suivante',
      'period.chooseMonthYear': 'Choisir le mois et l’année',
      'period.selectedPeriod': 'Période sélectionnée : {period}',
      'period.backToCurrent': 'Revenir au mois en cours',
      'period.today': 'Aujourd’hui',
      'period.allMonths': 'Tous les mois',

      'dash.customize': 'Personnaliser',
      'dash.customizeTitle': 'Personnaliser l’ordre, la taille et la visibilité des widgets',
      'dash.connectBank': 'Connecter Banque (Pluggy)',
      'dash.reconcileOfx': 'Rapprocher .OFX',
      'dash.monthClosing': 'Clôture du Mois',
      'dash.purchaseSim': 'Simulateur d’Achat',
      'dash.cashVsInstallment': 'Comptant vs Échelonné',
      'dash.editBarHint': 'Mode personnalisation : faites glisser les blocs ou bords pour redimensionner, utilisez ↔ / ↑ / ↓ ou masquez des widgets.',
      'dash.kpisLabel': 'KPI :',
      'dash.kpiCompact': 'Compact',
      'dash.kpiNormal': 'Normal',
      'dash.kpiLarge': 'Grand',
      'dash.restoreDefault': 'Réinitialiser',
      'dash.done': 'Terminer',

      'kpi.availableBalance': 'Solde Disponible',
      'kpi.availableBalanceSub': 'libre pour vos dépenses',
      'kpi.availableBalanceExcludes': 'Exclut {value} mis en Objectifs',
      'kpi.availableBalanceTitle': 'Voir les soldes détaillés par compte et carte',
      'kpi.totalEquity': 'Patrimoine Total',
      'kpi.totalEquitySub': 'solde consolidé des comptes',
      'kpi.totalEquityIncludes': 'inclut {value} réservés en Objectifs',
      'kpi.totalEquityTitle': 'Voir le solde consolidé par compte et carte',
      'kpi.monthIncome': 'Revenus du mois',
      'kpi.monthIncomeTitle': 'Voir les revenus du mois dans Transactions',
      'kpi.monthExpense': 'Dépenses du mois',
      'kpi.monthExpenseTitle': 'Voir les dépenses du mois dans Transactions',
      'kpi.currentMonthLower': 'mois en cours',
      'kpi.viewTransactions': 'voir les transactions',
      'kpi.monthResult': 'Résultat du mois',
      'kpi.monthResultTitle': 'Voir toutes les transactions du mois',
      'kpi.incomeMinusExpense': 'revenus - dépenses',
      'kpi.viewMonth': 'voir le mois',
      'kpi.savingsRate': 'Taux d’épargne',
      'kpi.savingsRateTitle': 'Voir l’évolution du taux d’épargne dans Rapports',
      'kpi.noIncomeThisMonth': 'aucun revenu ce mois-ci',
      'kpi.prevMonthRate': 'mois précédent : {pct} · réf. : 20%',

      'widget.chartTitle6m': 'Revenus vs dépenses — 6 derniers mois',
      'widget.chartTitleUntil': 'Revenus vs dépenses — 6 mois jusqu’à {month}',
      'widget.accountsCards': 'Soldes des comptes & Cartes',
      'widget.reconcileBalance': 'Rapprocher le solde',
      'widget.cards': 'Cartes',
      'widget.reimbursements': 'À Récupérer (Remboursements)',
      'widget.top3Expenses': 'Top 3 des Dépenses du Mois',
      'widget.antiGoals': 'Anti-Objectifs (Réduction d’Habitudes)',
      'widget.pendingInstallments': 'Échéances et transactions en attente',
      'widget.latestTransactions': 'Dernières transactions',
      'widget.viewAll': 'Tout voir',
      'widget.name.kpis-resumo': 'KPI Principaux',
      'widget.name.smart-insights': 'Alertes & Insights',
      'widget.name.grafico-patrimonio': 'Revenus vs Dépenses (6m)',
      'widget.name.cartoes-banco': 'Comptes & Cartes',
      'widget.name.reembolsos-pendentes': 'Remboursements',
      'widget.name.top-categorias': 'Top 3 des Dépenses',
      'widget.name.anti-metas': 'Anti-Objectifs',
      'widget.name.lancamentos-pendentes': 'Échéances en attente',
      'widget.name.ultimos-lancamentos': 'Dernières Transactions',

      'table.date': 'Date',
      'table.description': 'Description',
      'table.category': 'Catégorie',
      'table.account': 'Compte',
      'table.status': 'Statut',
      'table.amount': 'Montant',
      'filter.all': 'Tous',
      'filter.income': 'Revenus',
      'filter.expense': 'Dépenses',
      'filter.transfers': 'Virements',
      'filter.allStatus': 'Tous les statuts',
      'filter.paid': 'Payés',
      'filter.pending': 'En attente',
      'filter.byDate': 'Par Date',
      'filter.byStatement': 'Par Relevé',
      'filter.searchPlaceholder': 'Rechercher une description...',
      'filter.last3m': '3 derniers mois',
      'filter.last6m': '6 derniers mois',
      'filter.last12m': '12 derniers mois',
      'filter.allHashtags': 'Tous les #Hashtags',
      'filter.triage': 'Tri',
      'filter.trash': 'Corbeille',
      'filter.cardsStyle': 'Vue Cartes',
      'filter.calendar': 'Calendrier',
      'filter.selectionMode': 'Mode Sélection',
      'filter.importStatement': 'Importer un Relevé',
      'filter.addQuick': 'Ajouter',
      'filter.quickPlaceholder': 'Ajout rapide — ex : "Uber 25,90 hier sur Nubank", "Déjeuner 50 aujourd’hui"',
      'filter.emptyTransactions': 'Aucune transaction trouvée',
      'filter.emptyTransactionsSub': 'Enregistrez vos dépenses et revenus pour suivre votre trésorerie.',
      'filter.createTransaction': 'Créer une transaction',
      'reports.spendingByCategory': 'Dépenses par catégorie',
      'reports.momSub': 'Comparatif Intelligent (MoM) : mois en cours vs mois précédent',

      'menu.preferences': 'Préférences',
      'menu.changePassword': 'Changer le mot de passe',
      'menu.changePasswordSoon': 'Bientôt disponible avec l’intégration PostgreSQL',
      'menu.soon': 'Bientôt',
      'menu.downloadBackup': 'Télécharger la sauvegarde',
      'menu.checkUpdates': 'Vérifier les mises à jour',
      'menu.appearance': 'Apparence',
      'menu.language': 'Langue',
      'menu.versionLabel': 'Version v{version}',
      'menu.versionTooltip': 'Voir les notes de mise à jour (Changelog)',

      'sync.savedLocal': 'Enregistré automatiquement sur ce PC',
      'sync.errorReading': 'Erreur de lecture des données',
      'sync.uploading': 'Envoi vers le cloud...',
      'sync.downloading': 'Chargement du fichier...',
      'sync.synced': 'Synchronisé avec le cloud',
      'sync.failed': 'Échec de synchronisation — nouvelle tentative',

      'themes.title': 'Thèmes',
      'themes.subtitle': 'Choisissez le mode et la palette du tableau de bord. Le gland et les graphiques se mettent à jour aussitôt.',
      'themes.modeLight': 'Clair',
      'themes.modeDark': 'Sombre',
      'themes.modeSystem': 'Système',
      'themes.name.cofin': 'COFIN',
      'themes.name.oceano': 'Océan',
      'themes.name.floresta': 'Forêt',
      'themes.name.por-do-sol': 'Coucher de soleil',
      'themes.name.grafite': 'Graphite',
      'themes.name.meia-noite': 'Minuit',
      'themes.name.terminal': 'Terminal',
      'themes.name.nebulosa': 'Nébuleuse',
      'themes.name.alto-contraste': 'Contraste élevé',

      'backupModal.title': 'Télécharger la sauvegarde',
      'backupModal.subtitle': 'Un fichier JSON contenant tous les comptes, transactions, catégories et règles de ce tableau de bord.',
      'backupModal.passwordLabel': 'Mot de passe (optionnel)',
      'backupModal.passwordPlaceholder': 'Laissez vide pour une sauvegarde non chiffrée',
      'backupModal.cancel': 'Annuler',
      'backupModal.confirm': 'Télécharger la sauvegarde',
      'backupModal.successPlain': 'Sauvegarde JSON téléchargée avec succès !',
      'backupModal.successEncrypted': 'Sauvegarde chiffrée (AES-GCM) téléchargée avec succès !',
      'backupModal.cryptoError': 'Impossible de chiffrer la sauvegarde dans cet environnement.',

      'updatesModal.title': 'Mises à jour de COFIN',
      'updatesModal.running': 'en cours d’exécution',
      'updatesModal.upToDate': 'Vous utilisez la dernière version — v{version}',
      'updatesModal.available': 'Nouvelle version disponible — v{version}',
      'updatesModal.checking': 'Recherche de mises à jour...',
      'updatesModal.autoCheck': 'Vérifier automatiquement les nouvelles mises à jour',
      'updatesModal.close': 'Fermer',

      'patchNotes.title': 'Notes de mise à jour (Changelog)',
      'patchNotes.cta': 'Compris, découvrir les nouveautés',
      'common.close': 'Fermer',
      'language.changedToast': 'Langue changée en {lang}.'
    }
  };

  function normalizarIdioma(code) {
    if (!code || typeof code !== 'string') return 'pt-BR';
    const limpo = code.trim();
    if (COFIN_I18N_LANGS[limpo]) return limpo;
    const lower = limpo.toLowerCase();
    if (lower.startsWith('pt')) return 'pt-BR';
    if (lower.startsWith('en')) return 'en';
    if (lower.startsWith('es')) return 'es';
    if (lower.startsWith('fr')) return 'fr';
    return 'pt-BR';
  }

  function getIdiomaAtual() {
    try {
      if (typeof globalScope.STATE === 'object' && globalScope.STATE && globalScope.STATE.config && globalScope.STATE.config.idioma) {
        return normalizarIdioma(globalScope.STATE.config.idioma);
      }
    } catch (e) {}
    try {
      const saved = globalScope.localStorage && globalScope.localStorage.getItem(COFIN_I18N_STORAGE_KEY);
      if (saved) return normalizarIdioma(saved);
    } catch (e) {}
    return 'pt-BR';
  }

  function getInfoIdiomaAtual() {
    return COFIN_I18N_LANGS[getIdiomaAtual()] || COFIN_I18N_LANGS['pt-BR'];
  }

  function getLocaleAtual() {
    return getInfoIdiomaAtual().locale;
  }

  function getMesesExtenso(langOpt) {
    const lang = langOpt ? normalizarIdioma(langOpt) : getIdiomaAtual();
    return (COFIN_I18N_MONTHS[lang] || COFIN_I18N_MONTHS['pt-BR']).full;
  }

  function getMesesCurto(langOpt) {
    const lang = langOpt ? normalizarIdioma(langOpt) : getIdiomaAtual();
    return (COFIN_I18N_MONTHS[lang] || COFIN_I18N_MONTHS['pt-BR']).short;
  }

  function t(key, vars, langOpt) {
    const lang = langOpt ? normalizarIdioma(langOpt) : getIdiomaAtual();
    const dict = COFIN_I18N_DICT[lang] || COFIN_I18N_DICT['pt-BR'];
    const fallback = COFIN_I18N_DICT['pt-BR'];
    let text = Object.prototype.hasOwnProperty.call(dict, key)
      ? dict[key]
      : (Object.prototype.hasOwnProperty.call(fallback, key) ? fallback[key] : key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach((k) => {
        text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k] !== undefined && vars[k] !== null ? vars[k] : ''));
      });
    }
    return text;
  }

  function aplicarTraducoesDOM(root) {
    const scope = root || (typeof document !== 'undefined' ? document : null);
    if (!scope || typeof scope.querySelectorAll !== 'function') return;
    const langInfo = getInfoIdiomaAtual();
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = langInfo.locale;
    }
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (k) el.textContent = t(k);
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const k = el.getAttribute('data-i18n-placeholder');
      if (k) el.setAttribute('placeholder', t(k));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const k = el.getAttribute('data-i18n-title');
      if (k) el.setAttribute('title', t(k));
    });
    scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const k = el.getAttribute('data-i18n-aria');
      if (k) el.setAttribute('aria-label', t(k));
    });
  }

  globalScope.COFIN_I18N_STORAGE_KEY = COFIN_I18N_STORAGE_KEY;
  globalScope.COFIN_I18N_LANGS = COFIN_I18N_LANGS;
  globalScope.COFIN_I18N_DICT = COFIN_I18N_DICT;
  globalScope.COFIN_I18N_MONTHS = COFIN_I18N_MONTHS;
  globalScope.normalizarIdioma = normalizarIdioma;
  globalScope.getIdiomaAtual = getIdiomaAtual;
  globalScope.getInfoIdiomaAtual = getInfoIdiomaAtual;
  globalScope.getLocaleAtual = getLocaleAtual;
  globalScope.getMesesExtenso = getMesesExtenso;
  globalScope.getMesesCurto = getMesesCurto;
  globalScope.t = t;
  globalScope.aplicarTraducoesDOM = aplicarTraducoesDOM;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      COFIN_I18N_STORAGE_KEY,
      COFIN_I18N_LANGS,
      COFIN_I18N_DICT,
      COFIN_I18N_MONTHS,
      normalizarIdioma,
      getIdiomaAtual,
      getInfoIdiomaAtual,
      getLocaleAtual,
      getMesesExtenso,
      getMesesCurto,
      t,
      aplicarTraducoesDOM
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
