import React, { useState, useEffect, useMemo } from 'react';
import { useGame, DEFAULT_PLATFORM_CONFIG } from '../context/GameContext';
import {
  Users,
  DollarSign,
  TrendingUp,
  FileText,
  CheckCircle,
  CheckCircle2,
  XCircle,
  Eye,
  Lock,
  Unlock,
  MessageSquare,
  Search,
  Download,
  Swords,
  CreditCard,
  Building,
  Smartphone,
  Save,
  LogOut,
  ArrowLeft,
  Percent,
  Palette,
  RotateCcw,
  RefreshCw,
  Trophy,
  Gift,
  Plane,
  Bot,
  Flame,
  MessageSquareText,
  Send,
  Megaphone,
  CheckCheck,
  Banknote
} from 'lucide-react';
import {
  Transaction,
  BoardThemeId,
  ThemePriceConfig,
  Currency,
  PalancaJetConfig,
  AdminPlayerSummary
} from '../types';
import { COLOR_HEX } from '../utils/ludoRules';
import { BOARD_THEME_LIST } from '../utils/boardThemes';
import { DEFAULT_JET_CONFIG, sanitizeJetConfig } from '../utils/palancaJetEngine';
import { resolvePlayerAvatar } from '../utils/avatarHelper';

export const AdminPanel: React.FC = () => {
  const {
    currentUser,
    rooms,
    transactions,
    supportTickets,
    adminOverview,
    onlineUsers,
    guestConnectionsCount,
    refreshAdminOverview,
    adminApproveDeposit,
    adminRejectDeposit,
    adminApproveWithdrawal,
    adminRejectWithdrawal,
    adminGrantBonus,
    adminReplySupport,
    adminToggleUserSuspension,
    adminSetUserBotDifficulty,
    adminSendWithdrawToPlayer,
    spectateRoomAsAdmin,
    takeoverBotInRoom,
    addBotToRoom,
    setPlayerBotMode,
    setRoomBotMode,
    isAdminUnlocked,
    unlockAdmin,
    lockAdmin,
    paymentSettings,
    updatePaymentSettings,
    platformConfig,
    updatePlatformConfig,
    roomError,
    clearRoomError,
    setActiveTab,
    logout,
    adminSmsMessages,
    unreadAdminSmsCount,
    adminSendSms,
    adminAwardPrizeSms,
    adminMarkSmsRead,
    smsSelectedAdminPlayerId,
    setSmsSelectedAdminPlayerId,
    setSmsDrawerOpen
  } = useGame();

  const [adminTab, setAdminTab] = useState<'kpis' | 'players' | 'finances' | 'bonus' | 'sms' | 'treasury' | 'rooms' | 'support' | 'payments' | 'rules' | 'jet'>('kpis');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlineOnlyFilter, setOnlineOnlyFilter] = useState(false);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [activeTicketId, setActiveTicketId] = useState<string>(supportTickets[0]?.id || '');
  const [selectedProofTx, setSelectedProofTx] = useState<Transaction | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [adminActionError, setAdminActionError] = useState<string | null>(null);
  const [isRefreshingOverview, setIsRefreshingOverview] = useState(false);

  // SMS & Prize Chat tab state
  const [smsSearchTerm, setSmsSearchTerm] = useState('');
  const [smsDraftText, setSmsDraftText] = useState('');
  const [smsPrizeOpen, setSmsPrizeOpen] = useState(false);
  const [smsPrizeCurrency, setSmsPrizeCurrency] = useState<Currency>('KZ');
  const [smsPrizeAmount, setSmsPrizeAmount] = useState<number>(2500);
  const [smsPrizeReason, setSmsPrizeReason] = useState('');
  const [smsFeedback, setSmsFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Per-player Withdraw ("Enviar Saque") modal state
  const [withdrawTargetPlayer, setWithdrawTargetPlayer] = useState<Pick<
    AdminPlayerSummary,
    'id' | 'name' | 'phone' | 'kzBalance' | 'usdtBalance' | 'withdrawEnabled'
  > | null>(null);
  const [withdrawSendWithCredit, setWithdrawSendWithCredit] = useState(false);
  const [withdrawSendCurrency, setWithdrawSendCurrency] = useState<Currency>('KZ');
  const [withdrawSendAmount, setWithdrawSendAmount] = useState<number>(5000);
  const [withdrawSendReason, setWithdrawSendReason] = useState('');
  const [withdrawModalFeedback, setWithdrawModalFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const openWithdrawAccessModal = (
    player: Pick<AdminPlayerSummary, 'id' | 'name' | 'phone' | 'kzBalance' | 'usdtBalance' | 'withdrawEnabled'>
  ) => {
    setWithdrawTargetPlayer(player);
    setWithdrawSendWithCredit(false);
    setWithdrawSendCurrency(player.usdtBalance > 0 && player.kzBalance <= 0 ? 'USDT' : 'KZ');
    setWithdrawSendAmount(player.usdtBalance > 0 && player.kzBalance <= 0 ? 10 : 5000);
    setWithdrawSendReason('');
    setWithdrawModalFeedback(null);
  };

  // Bonus form state
  const [bonusUserId, setBonusUserId] = useState<string>('');
  const [bonusCurrency, setBonusCurrency] = useState<Currency>('KZ');
  const [bonusAmount, setBonusAmount] = useState<number>(5000);
  const [bonusReason, setBonusReason] = useState<string>('');
  const [bonusConfirmOpen, setBonusConfirmOpen] = useState<boolean>(false);
  const [bonusSuccessMsg, setBonusSuccessMsg] = useState<string | null>(null);
  const [bonusErrorMsg, setBonusErrorMsg] = useState<string | null>(null);

  // Payment configuration form state
  const [mcxEntity, setMcxEntity] = useState(paymentSettings.mcxEntity);
  const [mcxReference, setMcxReference] = useState(paymentSettings.mcxReference);
  const [mcxPhone, setMcxPhone] = useState(paymentSettings.mcxPhone);
  const [bankName, setBankName] = useState(paymentSettings.bankName);
  const [accountHolder, setAccountHolder] = useState(paymentSettings.accountHolder);
  const [iban, setIban] = useState(paymentSettings.iban);
  const [usdtAddress, setUsdtAddress] = useState(paymentSettings.usdtAddress);
  const [usdtNetwork, setUsdtNetwork] = useState(paymentSettings.usdtNetwork);
  const [binancePayId, setBinancePayId] = useState(paymentSettings.binancePayId || '');
  const [bybitUid, setBybitUid] = useState(paymentSettings.bybitUid || '');
  const [paymentSavedFeedback, setPaymentSavedFeedback] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Platform percentages & locked board theme prices draft state
  const [winnerPctDraft, setWinnerPctDraft] = useState<number>(platformConfig.winnerPercent);
  const [commPctDraft, setCommPctDraft] = useState<number>(platformConfig.commissionPercent);
  const [themePricesDraft, setThemePricesDraft] = useState<Record<BoardThemeId, ThemePriceConfig>>(
    platformConfig.themePrices
  );
  const [rulesSavedFeedback, setRulesSavedFeedback] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);

  // Palanca Jet & Minimum Withdrawal configuration draft state
  const [jetDraft, setJetDraft] = useState<PalancaJetConfig>(
    () => sanitizeJetConfig(platformConfig.jetConfig)
  );
  const [minWithdrawKzDraft, setMinWithdrawKzDraft] = useState<number>(
    () => platformConfig.minWithdrawKz ?? 500
  );
  const [jetSavedFeedback, setJetSavedFeedback] = useState(false);
  const [jetConfigError, setJetConfigError] = useState<string | null>(null);
  const [savingJetConfig, setSavingJetConfig] = useState(false);

  useEffect(() => {
    if (isAdminUnlocked) {
      void refreshAdminOverview();
    }
  }, [isAdminUnlocked, refreshAdminOverview]);

  useEffect(() => {
    setMcxEntity(paymentSettings.mcxEntity);
    setMcxReference(paymentSettings.mcxReference);
    setMcxPhone(paymentSettings.mcxPhone);
    setBankName(paymentSettings.bankName);
    setAccountHolder(paymentSettings.accountHolder);
    setIban(paymentSettings.iban);
    setUsdtAddress(paymentSettings.usdtAddress);
    setUsdtNetwork(paymentSettings.usdtNetwork);
    setBinancePayId(paymentSettings.binancePayId || '');
    setBybitUid(paymentSettings.bybitUid || '');
  }, [paymentSettings]);

  useEffect(() => {
    setWinnerPctDraft(platformConfig.winnerPercent);
    setCommPctDraft(platformConfig.commissionPercent);
    setThemePricesDraft(platformConfig.themePrices);
    setJetDraft(sanitizeJetConfig(platformConfig.jetConfig));
    setMinWithdrawKzDraft(platformConfig.minWithdrawKz ?? 500);
  }, [platformConfig]);

  const allPlayers = adminOverview?.players ?? [];
  const allTransactions = adminOverview?.transactions ?? transactions;
  const allTickets = adminOverview?.supportTickets ?? supportTickets;
  const allMatches = adminOverview?.matchHistory ?? [];

  const grantedBonuses = useMemo(
    () => allTransactions.filter((t) => t.type === 'bonus'),
    [allTransactions]
  );

  const selectedBonusPlayer = useMemo(
    () => allPlayers.find((p) => p.id === bonusUserId) || null,
    [allPlayers, bonusUserId]
  );

  useEffect(() => {
    if (allPlayers.length > 0 && !allPlayers.some((p) => p.id === bonusUserId)) {
      const firstActive = allPlayers.find((p) => !p.isSuspended) || allPlayers[0];
      if (firstActive) setBonusUserId(firstActive.id);
    }
  }, [allPlayers, bonusUserId]);

  useEffect(() => {
    if (allTickets.length > 0 && !allTickets.some(t => t.id === activeTicketId)) {
      setActiveTicketId(allTickets[0].id);
    }
  }, [allTickets, activeTicketId]);

  const totalUsers = adminOverview?.totalUsers ?? allPlayers.length;
  const activeUsersCount = useMemo(
    () => allPlayers.filter(p => !p.isSuspended).length,
    [allPlayers]
  );
  const totalMatches = adminOverview?.totalMatches ?? allMatches.length;

  const totalKzDeposits =
    adminOverview?.totalDepositsKz ??
    allTransactions
      .filter(t => t.type === 'DEPOSIT' && t.currency === 'KZ' && t.status === 'Confirmado')
      .reduce((acc, t) => acc + t.amount, 0);

  const totalUsdtDeposits =
    adminOverview?.totalDepositsUsdt ??
    allTransactions
      .filter(t => t.type === 'DEPOSIT' && t.currency === 'USDT' && t.status === 'Confirmado')
      .reduce((acc, t) => acc + t.amount, 0);

  const pendingDeposits = useMemo(
    () =>
      allTransactions.filter(
        t => (t.type === 'DEPOSIT' || t.type === 'THEME_UNLOCK') && t.status === 'Em validação'
      ),
    [allTransactions]
  );

  const pendingWithdrawals = useMemo(
    () => allTransactions.filter(t => t.type === 'WITHDRAW' && t.status === 'Pendente'),
    [allTransactions]
  );

  const totalPlatformCommissionKz =
    adminOverview?.totalCommissionKz ??
    allMatches
      .filter(m => !m.isDemo && m.currency === 'KZ')
      .reduce((acc, m) => acc + m.platformCommission, 0);

  const totalPlatformCommissionUsdt =
    adminOverview?.totalCommissionUsdt ??
    allMatches
      .filter(m => !m.isDemo && m.currency === 'USDT')
      .reduce((acc, m) => acc + m.platformCommission, 0);

  const treasuryBreakdown = useMemo(() => {
    const themeSalesKz = allTransactions
      .filter(t => t.type === 'THEME_UNLOCK' && t.currency === 'KZ' && t.status === 'Confirmado')
      .reduce((acc, t) => acc + t.amount, 0);
    const themeSalesUsdt = allTransactions
      .filter(t => t.type === 'THEME_UNLOCK' && t.currency === 'USDT' && t.status === 'Confirmado')
      .reduce((acc, t) => acc + t.amount, 0);
    const paidWithdrawalsKz = allTransactions
      .filter(t => t.type === 'WITHDRAW' && t.currency === 'KZ' && (t.status === 'Pago' || t.status === 'Aprovado'))
      .reduce((acc, t) => acc + t.amount, 0);
    const paidWithdrawalsUsdt = allTransactions
      .filter(t => t.type === 'WITHDRAW' && t.currency === 'USDT' && (t.status === 'Pago' || t.status === 'Aprovado'))
      .reduce((acc, t) => acc + t.amount, 0);
    const playerReservesKz = allPlayers.reduce((acc, p) => acc + p.kzBalance, 0);
    const playerReservesUsdt = allPlayers.reduce((acc, p) => acc + p.usdtBalance, 0);
    return {
      themeSalesKz,
      themeSalesUsdt,
      paidWithdrawalsKz,
      paidWithdrawalsUsdt,
      playerReservesKz,
      playerReservesUsdt
    };
  }, [allTransactions, allPlayers]);

  const onlinePresenceByUserId = useMemo(() => {
    const map = new Map<string, (typeof onlineUsers)[number]>();
    for (const u of onlineUsers) {
      map.set(u.userId, u);
    }
    return map;
  }, [onlineUsers]);

  const filteredPlayers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allPlayers.filter(p => {
      if (onlineOnlyFilter && !onlinePresenceByUserId.has(p.id)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
      );
    });
  }, [allPlayers, searchTerm, onlineOnlyFilter, onlinePresenceByUserId]);

  const [inlinePin, setInlinePin] = useState('');
  const [inlineError, setInlineError] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  const selectedTicket = allTickets.find(t => t.id === activeTicketId) || allTickets[0];

  const handleManualRefresh = async () => {
    setIsRefreshingOverview(true);
    await refreshAdminOverview();
    setIsRefreshingOverview(false);
  };

  const openPlayerSms = (playerId: string) => {
    setSmsSelectedAdminPlayerId(playerId);
    setAdminTab('sms');
    setSmsFeedback(null);
    if (playerId !== '__ONLINE__' && playerId !== '__ALL__') {
      void adminMarkSmsRead(playerId);
    }
  };

  const handleExportCsv = () => {
    const headers = ['ID', 'Jogador', 'Tipo', 'Moeda', 'Valor', 'Taxa', 'Metodo', 'Referencia', 'Motivo', 'Concedido Por', 'Estado', 'Data'];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = allTransactions.map(t => [
      t.id,
      t.userName,
      t.type,
      t.currency,
      t.amount,
      t.fee,
      t.method,
      t.reference,
      t.reason || t.notes || '',
      t.grantedBy || '',
      t.status,
      t.createdAt
    ]);
    const csvContent = [headers.map(escapeCsv).join(','), ...rows.map(r => r.map(escapeCsv).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-financeiro-n-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminReplyText.trim() || !selectedTicket || busyActionId) return;
    setAdminActionError(null);
    setBusyActionId(`reply_${selectedTicket.id}`);
    const res = await adminReplySupport(selectedTicket.id, adminReplyText);
    setBusyActionId(null);
    if (!res.ok) {
      setAdminActionError(res.error || 'Não foi possível enviar a resposta.');
      return;
    }
    setAdminReplyText('');
  };

  if (!isAdminUnlocked) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 rounded-3xl bg-gradient-to-b from-[#181920] to-black border-2 border-red-600/60 shadow-2xl text-center space-y-6">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-red-600/20 border-2 border-red-500 flex items-center justify-center text-red-400 shadow-xl shadow-red-950">
          <Lock className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-2xl font-black text-white">PAINEL ADMIN N</h2>
          <span className="text-xs text-yellow-400 font-bold uppercase tracking-wider block mt-1">
            Área Exclusiva · Acesso Protegido
          </span>
          <p className="text-xs text-neutral-400 mt-2">
            Introduza o PIN de 6 dígitos para aceder ao painel de administração e tesouraria.
          </p>
        </div>

        <form onSubmit={async (e) => {
          e.preventDefault();
          if (unlocking) return;
          setUnlocking(true);
          const ok = await unlockAdmin(inlinePin);
          setUnlocking(false);
          if (!ok) {
            setInlineError(true);
            setTimeout(() => setInlinePin(''), 800);
          }
        }} className="space-y-4">
          <input
            type="password"
            maxLength={6}
            autoFocus
            value={inlinePin}
            onChange={async (e) => {
              const val = e.target.value;
              setInlinePin(val);
              setInlineError(false);
              if (val.length === 6 && !unlocking) {
                setUnlocking(true);
                const ok = await unlockAdmin(val);
                setUnlocking(false);
                if (!ok) {
                  setInlineError(true);
                  setTimeout(() => setInlinePin(''), 800);
                }
              }
            }}
            placeholder="••••••"
            className="w-full bg-neutral-950 border-2 border-neutral-700 rounded-2xl px-4 py-3.5 text-center text-2xl font-mono tracking-widest text-yellow-400 focus:outline-none focus:border-red-500"
          />

          {inlineError && (
            <div className="text-xs font-bold text-red-400 bg-red-950/80 p-2.5 rounded-xl border border-red-500/60">
              PIN incorreto! Acesso reservado à administração.
            </div>
          )}

          <button
            type="submit"
            disabled={unlocking}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-red-600 to-yellow-500 text-white font-black text-xs uppercase tracking-wider hover:brightness-110 shadow-lg shadow-red-950 disabled:opacity-60"
          >
            {unlocking ? 'A VERIFICAR PIN...' : 'DESBLOQUEAR ADMIN (PIN)'}
          </button>

          <div className="flex items-center justify-between pt-3 border-t border-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="text-neutral-400 hover:text-white flex items-center gap-1 font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Jogo</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="text-red-400 hover:text-red-300 flex items-center gap-1 font-semibold"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair da Conta</span>
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Admin Top Banner */}
      <div className="rounded-2xl p-6 bg-gradient-to-r from-red-950 via-neutral-900 to-black border-2 border-red-600/60 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center font-black">
              N
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-white">PAINEL ADMINISTRATIVO – ADMIN N</h1>
          </div>
          <p className="text-xs text-neutral-300 mt-1">
            Gestão operacional da plataforma, tesouraria, controle de mesas e contas de recebimento.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setAdminTab('kpis')}
            className="px-3 py-2 rounded-xl bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center gap-2 transition-colors"
            title="Ver utilizadores online em tempo real"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{onlineUsers.length} Online</span>
            {guestConnectionsCount > 0 && (
              <span className="text-[10px] text-emerald-300/80">+{guestConnectionsCount} visit.</span>
            )}
          </button>

          <button
            onClick={handleManualRefresh}
            disabled={isRefreshingOverview}
            className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow disabled:opacity-60"
            title="Atualizar dados do servidor"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshingOverview ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>

          {/* Sair do Modo Admin */}
          <button
            onClick={lockAdmin}
            className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow"
            title="Bloquear painel administrativo e retornar à visão do jogador"
          >
            <Lock className="w-3.5 h-3.5 text-yellow-400" />
            <span>Sair do Admin</span>
          </button>

          {/* Sair da Conta / Logout Total */}
          <button
            onClick={logout}
            className="px-3.5 py-2 rounded-xl bg-red-950/80 hover:bg-red-900 border border-red-600 text-red-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow"
            title="Terminar sessão completamente e ir para a tela de login"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Terminar Sessão</span>
          </button>
        </div>
      </div>

      {(adminActionError || roomError) && (
        <div className="p-3 rounded-xl bg-red-950/80 border border-red-500/60 text-xs text-red-200 font-bold flex items-center justify-between gap-2">
          <span>{adminActionError || roomError}</span>
          <button
            type="button"
            onClick={() => {
              setAdminActionError(null);
              clearRoomError();
            }}
            className="text-red-300 hover:text-white px-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Admin Navigation Tabs */}
      <div className="flex overflow-x-auto gap-2 p-1 bg-neutral-900 border border-neutral-800 rounded-xl text-xs font-bold scrollbar-none">
        {[
          { id: 'kpis', label: 'A. Dashboard Geral', icon: TrendingUp },
          { id: 'players', label: `B. Gestão Jogadores (${totalUsers})`, icon: Users },
          { id: 'finances', label: `C. Validações (${pendingDeposits.length + pendingWithdrawals.length})`, icon: DollarSign },
          { id: 'bonus', label: `🎁 Conceder Bónus (${grantedBonuses.length})`, icon: Gift },
          { id: 'sms', label: `💬 SMS & Prémios${unreadAdminSmsCount > 0 ? ` (${unreadAdminSmsCount})` : ''}`, icon: MessageSquareText },
          { id: 'treasury', label: 'D. Tesouraria (Banca N)', icon: FileText },
          { id: 'rooms', label: `E. Mesas & Bots (${rooms.length})`, icon: Swords },
          { id: 'support', label: `F. Mensagens Suporte (${allTickets.length})`, icon: MessageSquare },
          { id: 'payments', label: 'G. Formas de Pagamento (IBAN/MCX)', icon: CreditCard },
          { id: 'rules', label: 'H. Taxas & Tabuleiros', icon: Percent },
          { id: 'jet', label: 'I. Palanca Jet & RTP', icon: Plane }
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setAdminTab(tab.id as typeof adminTab)}
              className={`px-4 py-2.5 rounded-lg whitespace-nowrap flex items-center gap-2 transition-all ${
                adminTab === tab.id
                  ? 'bg-red-600 text-white shadow-md shadow-red-950'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* A. DASHBOARD GERAL */}
      {adminTab === 'kpis' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
              <span className="text-neutral-400 text-xs">Total de Utilizadores</span>
              <span className="text-2xl font-black text-white tabular-nums block mt-1">
                {totalUsers.toLocaleString('pt-AO')}
              </span>
              <span className="text-[10px] text-emerald-400 mt-1 block">
                {activeUsersCount} contas ativas
              </span>
            </div>

            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
              <span className="text-neutral-400 text-xs">Partidas Realizadas</span>
              <span className="text-2xl font-black text-white tabular-nums block mt-1">
                {totalMatches.toLocaleString('pt-AO')}
              </span>
              <span className="text-[10px] text-yellow-400 mt-1 block">{rooms.length} mesas ativas</span>
            </div>

            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
              <span className="text-neutral-400 text-xs">Depósitos Confirmados KZ</span>
              <span className="text-2xl font-black text-amber-400 tabular-nums block mt-1">
                {totalKzDeposits.toLocaleString('pt-AO')} <span className="text-xs">Kz</span>
              </span>
              <span className="text-[10px] text-neutral-400 mt-1 block">{allTransactions.length} registos totais</span>
            </div>

            <div className="p-4 rounded-xl bg-neutral-900 border border-neutral-800">
              <span className="text-neutral-400 text-xs">Depósitos Confirmados USDT</span>
              <span className="text-2xl font-black text-emerald-400 tabular-nums block mt-1">
                {totalUsdtDeposits.toLocaleString('pt-AO')} <span className="text-xs">USDT</span>
              </span>
              <span className="text-[10px] text-emerald-400 mt-1 block">TRC20 / Binance / Bybit</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
              <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                Comissões Acumuladas da Plataforma ({platformConfig.commissionPercent}%)
              </span>
              <div className="text-2xl font-black text-yellow-400">
                {totalPlatformCommissionKz.toLocaleString('pt-AO')} Kz
              </div>
              <div className="text-lg font-bold text-emerald-400">
                + {totalPlatformCommissionUsdt.toLocaleString('pt-AO')} USDT
              </div>
              <span className="text-[11px] text-neutral-400 block pt-1 border-t border-neutral-800">
                Receita líquida retida pela casa em partidas reais finalizadas.
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
              <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                Operações Pendentes de Validação
              </span>
              <div className="text-2xl font-black text-white">
                {pendingDeposits.length} Depósitos · {pendingWithdrawals.length} Levantamentos
              </div>
              <span className="text-[11px] text-yellow-400 block pt-1 border-t border-neutral-800">
                Requer aprovação manual dos comprovativos pelo auditor.
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-neutral-900 border border-neutral-800 space-y-2">
              <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
                Reservas dos Jogadores (Carteiras)
              </span>
              <div className="text-xl font-black text-white tabular-nums">
                {treasuryBreakdown.playerReservesKz.toLocaleString('pt-AO')} Kz
              </div>
              <div className="text-sm font-bold text-emerald-400 tabular-nums">
                + {treasuryBreakdown.playerReservesUsdt.toLocaleString('pt-AO')} USDT
              </div>
              <span className="text-[11px] text-neutral-400 block pt-1 border-t border-neutral-800">
                Soma dos saldos reais sob custódia do servidor.
              </span>
            </div>
          </div>

          {/* LIVE ONLINE USERS MONITOR (REAL-TIME) */}
          <div className="rounded-2xl p-6 bg-neutral-900 border border-emerald-500/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-800 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <h3 className="text-base font-black text-white">
                    Quem Está Online Agora em Tempo Real ({onlineUsers.length})
                  </h3>
                </div>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Atualização instantânea via WebSocket sempre que um utilizador entra, sai ou muda de sala.
                  {guestConnectionsCount > 0
                    ? ` · ${guestConnectionsCount} ligação(ões) no ecrã inicial sem login.`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOnlineOnlyFilter(true);
                  setAdminTab('players');
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-bold text-emerald-300 border border-emerald-700/40 shrink-0"
              >
                Filtrar na Gestão de Jogadores →
              </button>
            </div>

            {onlineUsers.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">
                Nenhum utilizador autenticado ligado neste momento.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {onlineUsers.map((ou) => {
                  const playerSummary = allPlayers.find((ap) => ap.id === ou.userId);
                  const currentDiff = playerSummary?.botDifficulty === 'hard' ? 'hard' : 'medium';
                  const isBusy = busyActionId === `botdiff_${ou.userId}`;
                  const onlineRoom = ou.roomId ? rooms.find((r) => r.id === ou.roomId) : undefined;
                  const roomHasBot = Boolean(onlineRoom?.players.some((p) => p.isBot));
                  const roomHasOpenSeat = Boolean(onlineRoom && onlineRoom.players.length < onlineRoom.maxPlayers);
                  const adminAlreadyInRoom = Boolean(
                    onlineRoom?.players.some((p) => p.adminControlled && p.userId === currentUser.id)
                  );
                  const canAdminPlay =
                    !adminAlreadyInRoom &&
                    (roomHasBot || roomHasOpenSeat) &&
                    !onlineRoom?.players.some((p) => p.userId === currentUser.id && !p.isBot && !p.adminControlled);
                  return (
                    <div
                      key={ou.userId}
                      className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <img
                              src={resolvePlayerAvatar(ou.avatar, ou.name)}
                              alt={ou.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-14 rounded-xl object-contain object-bottom bg-neutral-900 border border-emerald-500/70"
                            />
                            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-neutral-950" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-white truncate">{ou.name}</span>
                              {ou.isAdmin && (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-600/30 text-red-300 border border-red-500/50">
                                  ADMIN
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-mono text-neutral-400 block truncate">
                              {ou.phone || ou.category}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] text-neutral-500 font-mono shrink-0">
                          {new Date(ou.connectedAt).toLocaleTimeString('pt-AO', {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                          {ou.connectionsCount > 1 ? ` · ${ou.connectionsCount}x` : ''}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/80 flex-wrap">
                        {ou.status === 'IN_ROOM' && ou.roomId ? (
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 truncate">
                              Mesa: {ou.roomCode || ou.roomName}
                            </span>
                            <button
                              type="button"
                              onClick={() => spectateRoomAsAdmin(ou.roomId!)}
                              className="text-[10px] font-bold text-white bg-neutral-800 hover:bg-neutral-700 px-2 py-0.5 rounded border border-neutral-700"
                            >
                              {adminAlreadyInRoom ? 'Abrir Tabuleiro' : 'Assistir'}
                            </button>
                            {canAdminPlay && (
                              <button
                                type="button"
                                onClick={() => takeoverBotInRoom(ou.roomId!)}
                                className="text-[10px] font-bold text-amber-200 bg-amber-600/25 hover:bg-amber-600/40 px-2 py-0.5 rounded border border-amber-500/60"
                              >
                                {roomHasBot ? 'Trocar c/ Bot' : 'Entrar c/ Bot'}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-800/60">
                            ● No Lobby / App
                          </span>
                        )}

                        {playerSummary && (
                          <div className="inline-flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openWithdrawAccessModal(playerSummary)}
                              className={`px-2 py-0.5 rounded text-[9px] font-black border flex items-center gap-1 ${
                                playerSummary.withdrawEnabled
                                  ? 'bg-emerald-500 text-black border-emerald-300'
                                  : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border-emerald-500/50'
                              }`}
                              title={
                                playerSummary.withdrawEnabled
                                  ? 'Botão de Saque ativo para este jogador (clique para gerir)'
                                  : 'Enviar botão de Saque para este jogador'
                              }
                            >
                              <Banknote className="w-2.5 h-2.5" />
                              {playerSummary.withdrawEnabled ? 'Saque Ativo ✓' : 'Enviar Saque'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openPlayerSms(ou.userId)}
                              className="px-2 py-0.5 rounded text-[9px] font-black border bg-yellow-500/20 border-yellow-500/50 text-yellow-200 hover:bg-yellow-500/35"
                              title="Enviar SMS ou Premiar este jogador"
                            >
                              SMS / Premiar
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setAdminActionError(null);
                                setBusyActionId(`botdiff_${ou.userId}`);
                                const res = await adminSetUserBotDifficulty(ou.userId, 'medium');
                                setBusyActionId(null);
                                if (!res.ok) setAdminActionError(res.error || 'Erro ao definir Bot Médio.');
                              }}
                              className={`px-2 py-0.5 rounded text-[9px] font-black border ${
                                currentDiff === 'medium'
                                  ? 'bg-blue-600/40 border-blue-400 text-blue-100'
                                  : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:text-white'
                              }`}
                            >
                              Médio
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setAdminActionError(null);
                                setBusyActionId(`botdiff_${ou.userId}`);
                                const res = await adminSetUserBotDifficulty(ou.userId, 'hard');
                                setBusyActionId(null);
                                if (!res.ok) setAdminActionError(res.error || 'Erro ao definir Bot Difícil.');
                              }}
                              className={`px-2 py-0.5 rounded text-[9px] font-black border ${
                                currentDiff === 'hard'
                                  ? 'bg-red-600/45 border-red-400 text-red-100'
                                  : 'bg-neutral-900 border-neutral-700 text-neutral-400 hover:text-white'
                              }`}
                            >
                              Difícil
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* B. GESTÃO DE JOGADORES */}
      {adminTab === 'players' && (
        <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Base de Jogadores Cadastrados ({allPlayers.length})</h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Exclusivo Administrador: defina o Bot (Médio / Difícil) para cada utilizador mesmo antes de iniciar sessão ou começar uma partida.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlineOnlyFilter((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                  onlineOnlyFilter
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                    : 'bg-neutral-950 border-neutral-700 text-neutral-300 hover:text-white'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${onlineUsers.length > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-500'}`} />
                <span>Só Online ({onlineUsers.length})</span>
              </button>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Pesquisar por nome, telefone..."
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-950 text-neutral-400 border-b border-neutral-800 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="p-3">Jogador</th>
                  <th className="p-3">Online</th>
                  <th className="p-3">Telefone (+244)</th>
                  <th className="p-3">Categoria</th>
                  <th className="p-3">Saldo KZ</th>
                  <th className="p-3">Saldo USDT</th>
                  <th className="p-3">Partidas / Vitórias</th>
                  <th className="p-3">Bot (Exclusivo Admin)</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {filteredPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-6 text-center text-neutral-500">
                      Nenhum jogador encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredPlayers.map((player) => {
                    const userBotDiff = player.botDifficulty === 'hard' ? 'hard' : 'medium';
                    const isBotBusy = busyActionId === `botdiff_${player.id}`;
                    const livePresence = onlinePresenceByUserId.get(player.id);
                    return (
                      <tr key={player.id} className="hover:bg-neutral-800/40">
                        <td className="p-3">
                          <div>
                            <span className="font-bold text-white block">{player.name}</span>
                            <span className="text-[10px] text-neutral-400">{player.email || 'Sem e-mail'}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          {livePresence ? (
                            <div className="flex flex-col gap-0.5">
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-300 bg-emerald-950/70 border border-emerald-600/50 px-2 py-0.5 rounded w-fit">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                Online
                              </span>
                              {livePresence.roomCode && (
                                <span className="text-[9px] font-mono text-yellow-400">
                                  Mesa {livePresence.roomCode}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] font-semibold text-neutral-500 bg-neutral-950 border border-neutral-800 px-2 py-0.5 rounded">
                              Offline
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-neutral-300">{player.phone}</td>
                        <td className="p-3 font-semibold text-yellow-400">{player.category}</td>
                        <td className="p-3 tabular-nums font-bold text-white">
                          <span>{player.kzBalance.toLocaleString('pt-AO')} Kz</span>
                        </td>
                        <td className="p-3 tabular-nums font-bold text-emerald-400">{player.usdtBalance} USDT</td>
                        <td className="p-3 text-neutral-300">{player.matchesPlayed} / {player.wins}</td>
                        <td className="p-3">
                          <div className="inline-flex items-center gap-1 bg-neutral-950 p-1 rounded-lg border border-neutral-800">
                            <button
                              type="button"
                              disabled={isBotBusy}
                              onClick={async () => {
                                setAdminActionError(null);
                                setBusyActionId(`botdiff_${player.id}`);
                                const res = await adminSetUserBotDifficulty(player.id, 'medium');
                                setBusyActionId(null);
                                if (!res.ok) setAdminActionError(res.error || 'Erro ao definir Bot Médio.');
                              }}
                              className={`px-2.5 py-1 rounded text-[10px] font-black transition-all disabled:opacity-50 ${
                                userBotDiff === 'medium'
                                  ? 'bg-blue-600/40 border border-blue-400 text-blue-100'
                                  : 'text-neutral-400 hover:text-white border border-transparent'
                              }`}
                            >
                              Médio
                            </button>
                            <button
                              type="button"
                              disabled={isBotBusy}
                              onClick={async () => {
                                setAdminActionError(null);
                                setBusyActionId(`botdiff_${player.id}`);
                                const res = await adminSetUserBotDifficulty(player.id, 'hard');
                                setBusyActionId(null);
                                if (!res.ok) setAdminActionError(res.error || 'Erro ao definir Bot Difícil.');
                              }}
                              className={`px-2.5 py-1 rounded text-[10px] font-black transition-all disabled:opacity-50 ${
                                userBotDiff === 'hard'
                                  ? 'bg-red-600/45 border border-red-400 text-red-100'
                                  : 'text-neutral-400 hover:text-white border border-transparent'
                              }`}
                            >
                              Difícil
                            </button>
                          </div>
                        </td>
                        <td className="p-3">
                          {player.isSuspended ? (
                            <span className="text-red-400 font-bold bg-red-950/80 px-2 py-0.5 rounded text-[10px]">
                              Suspenso
                            </span>
                          ) : (
                            <span className="text-emerald-400 font-bold bg-emerald-950/60 px-2 py-0.5 rounded text-[10px]">
                              Ativo
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openWithdrawAccessModal(player)}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 border ${
                                player.withdrawEnabled
                                  ? 'bg-emerald-500 text-black border-emerald-300 hover:brightness-110'
                                  : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border-emerald-500/50'
                              }`}
                              title={
                                player.withdrawEnabled
                                  ? 'Botão de Saque ativo para este jogador (clique para gerir)'
                                  : 'Enviar botão de Saque para este jogador'
                              }
                            >
                              <Banknote className="w-3 h-3" />
                              {player.withdrawEnabled ? 'Saque Ativo ✓' : 'Enviar Saque'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openPlayerSms(player.id)}
                              className="px-2.5 py-1 rounded text-[11px] font-bold bg-yellow-500/20 hover:bg-yellow-500/35 text-yellow-200 border border-yellow-500/50 flex items-center gap-1"
                              title="Enviar SMS ou Premiar este jogador"
                            >
                              <MessageSquareText className="w-3 h-3" />
                              SMS
                            </button>
                            <button
                              disabled={busyActionId === `suspend_${player.id}`}
                              onClick={async () => {
                                setAdminActionError(null);
                                setBusyActionId(`suspend_${player.id}`);
                                const res = await adminToggleUserSuspension(player.id);
                                setBusyActionId(null);
                                if (!res.ok) setAdminActionError(res.error || 'Erro ao atualizar estado do jogador.');
                              }}
                              className={`px-3 py-1 rounded text-[11px] font-bold flex items-center gap-1 disabled:opacity-50 ${
                                player.isSuspended
                                  ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                                  : 'bg-red-700 text-white hover:bg-red-600'
                              }`}
                            >
                              {player.isSuspended ? (
                                <>
                                  <Unlock className="w-3 h-3" /> Reativar
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3" /> Suspender
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* C. GESTÃO FINANCEIRA (Validação de Depósitos e Levantamentos) */}
      {adminTab === 'finances' && (
        <div className="space-y-6">
          {/* Pending Deposits Section */}
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Depósitos e Desbloqueios de Tabuleiro Aguardando Validação</h3>
                <p className="text-xs text-neutral-400">Verifique a autenticidade do comprovativo e aprove o crédito ou o desbloqueio de tabuleiro premium.</p>
              </div>
              <button
                onClick={handleExportCsv}
                className="text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar Relatório (CSV)
              </button>
            </div>

            {pendingDeposits.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">Nenhum depósito ou desbloqueio pendente de validação no momento.</p>
            ) : (
              <div className="space-y-3">
                {pendingDeposits.map((tx) => {
                  const isThemeUnlock = tx.type === 'THEME_UNLOCK';
                  const busy = busyActionId === tx.id;
                  return (
                    <div key={tx.id} className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white text-sm">{tx.userName}</span>
                          <span className="text-[10px] bg-neutral-800 text-yellow-400 px-2 py-0.5 rounded font-mono">
                            {tx.reference}
                          </span>
                          {isThemeUnlock && (
                            <span className="text-[10px] bg-purple-950 text-purple-300 border border-purple-500/60 px-2 py-0.5 rounded font-black uppercase">
                              DESBLOQUEIO DE TABULEIRO: {tx.themeName || tx.themeId}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-400 mt-1">
                          <span>Método: <b>{tx.method}</b></span>
                          <span>·</span>
                          <span>Valor: <b className="text-emerald-400">{tx.amount.toLocaleString('pt-AO')} {tx.currency}</b></span>
                          <span>·</span>
                          <span>Data: {tx.createdAt}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {tx.proofUrl && (
                          <button
                            onClick={() => setSelectedProofTx(tx)}
                            className="px-3 py-1.5 bg-neutral-800 text-neutral-300 rounded-lg text-xs font-bold hover:text-white flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Ver Comprovativo
                          </button>
                        )}
                        <button
                          disabled={busy}
                          onClick={async () => {
                            setAdminActionError(null);
                            setBusyActionId(tx.id);
                            const res = await adminApproveDeposit(tx.id);
                            setBusyActionId(null);
                            if (!res.ok) setAdminActionError(res.error || 'Erro ao aprovar operação.');
                          }}
                          className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-500 flex items-center gap-1 shadow disabled:opacity-50"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          {isThemeUnlock ? 'Confirmar & Desbloquear' : 'Aprovar'}
                        </button>
                        <button
                          disabled={busy}
                          onClick={async () => {
                            setAdminActionError(null);
                            setBusyActionId(tx.id);
                            const res = await adminRejectDeposit(tx.id);
                            setBusyActionId(null);
                            if (!res.ok) setAdminActionError(res.error || 'Erro ao rejeitar operação.');
                          }}
                          className="px-3 py-1.5 bg-red-700 text-white rounded-lg text-xs font-bold hover:bg-red-600 flex items-center gap-1 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Rejeitar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Withdrawals Section */}
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">
                  Solicitações de Saque / Levantamento para Validação ({pendingWithdrawals.length})
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Confira os dados bancários informados pelo jogador antes de validar e liquidar o pagamento.
                </p>
              </div>
            </div>
            {pendingWithdrawals.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">Nenhum pedido de saque pendente de validação.</p>
            ) : (
              <div className="space-y-3">
                {pendingWithdrawals.map((tx) => {
                  const busy = busyActionId === tx.id;
                  return (
                    <div key={tx.id} className="p-4 rounded-xl bg-neutral-950 border border-yellow-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white text-sm">{tx.userName}</span>
                          <span className="text-[10px] bg-neutral-800 text-yellow-400 px-2 py-0.5 rounded font-mono">
                            {tx.reference}
                          </span>
                          <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded font-bold">
                            {tx.method}
                          </span>
                          <span className="text-[10px] text-neutral-500">{tx.createdAt}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-400">
                          <span>Valor do Saque: <b className="text-emerald-400">{tx.amount.toLocaleString('pt-AO')} {tx.currency}</b></span>
                          <span>·</span>
                          <span className="text-white font-medium break-words">{tx.notes}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          disabled={busy}
                          onClick={async () => {
                            setAdminActionError(null);
                            setBusyActionId(tx.id);
                            const res = await adminApproveWithdrawal(tx.id);
                            setBusyActionId(null);
                            if (!res.ok) setAdminActionError(res.error || 'Erro ao validar saque.');
                          }}
                          className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-500 flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          Validar Saque
                        </button>
                        <button
                          disabled={busy}
                          onClick={async () => {
                            setAdminActionError(null);
                            setBusyActionId(tx.id);
                            const res = await adminRejectWithdrawal(tx.id);
                            setBusyActionId(null);
                            if (!res.ok) setAdminActionError(res.error || 'Erro ao rejeitar saque.');
                          }}
                          className="px-3 py-1.5 bg-red-700 text-white rounded-lg text-xs font-bold hover:bg-red-600 flex items-center gap-1 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Rejeitar (Estornar)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* CONFIRMED DEPOSITS ARCHIVE & EXPRESS VS IBAN TOTALS */}
          {(() => {
            const confirmedDeposits = allTransactions.filter(
              (t) => (t.type === 'DEPOSIT' || t.type === 'THEME_UNLOCK') && (t.status === 'Confirmado' || t.status === 'Pago')
            );
            const totalExpressKz = confirmedDeposits
              .filter((t) => t.currency === 'KZ' && t.method === 'MULTICAIXA_EXPRESS')
              .reduce((acc, t) => acc + t.amount, 0);
            const totalIbanKz = confirmedDeposits
              .filter((t) => t.currency === 'KZ' && t.method === 'IBAN')
              .reduce((acc, t) => acc + t.amount, 0);
            const totalExpressUsdt = confirmedDeposits
              .filter((t) => t.currency === 'USDT' && (t.method === 'BINANCE' || t.method === 'BYBIT'))
              .reduce((acc, t) => acc + t.amount, 0);

            return (
              <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <CreditCard className="w-5 h-5 text-emerald-400" />
                      Registo de Depósitos Validados & Comprovativos por Jogador
                    </h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Histórico completo de depósitos validados com totais discriminados por Multicaixa Express e Transferência IBAN.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold bg-emerald-950 text-emerald-300 border border-emerald-800 px-3 py-1.5 rounded-xl">
                      {confirmedDeposits.length} Depósitos Validados
                    </span>
                  </div>
                </div>

                {/* Express vs IBAN Totals Breakdown Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
                    <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                      Total Multicaixa Express (KZ)
                    </span>
                    <span className="text-xl font-black text-emerald-400 tabular-nums block">
                      {totalExpressKz.toLocaleString('pt-AO')} Kz
                    </span>
                    <span className="text-[10px] text-neutral-500 block">
                      {confirmedDeposits.filter((t) => t.currency === 'KZ' && t.method === 'MULTICAIXA_EXPRESS').length} depósitos validados
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
                    <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                      Total Transferência IBAN (KZ)
                    </span>
                    <span className="text-xl font-black text-yellow-400 tabular-nums block">
                      {totalIbanKz.toLocaleString('pt-AO')} Kz
                    </span>
                    <span className="text-[10px] text-neutral-500 block">
                      {confirmedDeposits.filter((t) => t.currency === 'KZ' && t.method === 'IBAN').length} depósitos validados
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1">
                    <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
                      Total Crypto / USDT
                    </span>
                    <span className="text-xl font-black text-cyan-300 tabular-nums block">
                      {totalExpressUsdt.toLocaleString('pt-AO')} USDT
                    </span>
                    <span className="text-[10px] text-neutral-500 block">
                      {confirmedDeposits.filter((t) => t.currency === 'USDT').length} depósitos validados
                    </span>
                  </div>
                </div>

                {/* Confirmed Deposits Table */}
                {confirmedDeposits.length === 0 ? (
                  <p className="text-xs text-neutral-500 py-6 text-center">
                    Ainda não existem depósitos validados registados no sistema.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-neutral-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-950 text-neutral-400 border-b border-neutral-800 uppercase text-[10px]">
                        <tr>
                          <th className="p-3">Data</th>
                          <th className="p-3">Jogador</th>
                          <th className="p-3">Método</th>
                          <th className="p-3">Referência</th>
                          <th className="p-3">Valor Creditado</th>
                          <th className="p-3">Comprovativo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800/80">
                        {confirmedDeposits.map((tx) => (
                          <tr key={tx.id} className="hover:bg-neutral-950/50">
                            <td className="p-3 text-neutral-400 whitespace-nowrap">{tx.createdAt}</td>
                            <td className="p-3 font-bold text-white">{tx.userName}</td>
                            <td className="p-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-800 text-neutral-200">
                                {tx.method}
                              </span>
                            </td>
                            <td className="p-3 font-mono text-yellow-400">{tx.reference}</td>
                            <td className="p-3 font-mono font-black text-emerald-400 tabular-nums">
                              +{tx.amount.toLocaleString('pt-AO')} {tx.currency}
                            </td>
                            <td className="p-3">
                              {tx.proofUrl ? (
                                <button
                                  type="button"
                                  onClick={() => setSelectedProofTx(tx)}
                                  className="px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-yellow-400 font-bold rounded-lg flex items-center gap-1 text-[11px]"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Ver Ficheiro
                                </button>
                              ) : (
                                <span className="text-[10px] text-neutral-500 italic">Sem ficheiro</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* C.2 CONCEDER BÓNUS */}
      {adminTab === 'bonus' && (
        <div className="space-y-6">
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
              <div>
                <span className="text-[10px] uppercase font-black tracking-widest text-yellow-400 block">
                  Crédito Direto em Saldo Real (Transação SQL Atómica)
                </span>
                <h2 className="text-xl font-black text-white flex items-center gap-2 mt-0.5">
                  <Gift className="w-5 h-5 text-yellow-400" />
                  Conceder Bónus a Jogador
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  O bónus credita imediatamente o saldo real do jogador, regista na carteira e envia notificação em tempo real + Web Push.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="text-xs bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-3 py-2 rounded-lg flex items-center gap-1.5 font-bold shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar Relatório (CSV)
              </button>
            </div>

            {bonusErrorMsg && (
              <div className="p-3.5 rounded-xl bg-red-950/80 border border-red-500 text-red-200 text-xs font-bold">
                {bonusErrorMsg}
              </div>
            )}

            {bonusSuccessMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500 text-emerald-200 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{bonusSuccessMsg}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setBonusErrorMsg(null);
                setBonusSuccessMsg(null);
                if (!selectedBonusPlayer) {
                  setBonusErrorMsg('Selecione um jogador válido.');
                  return;
                }
                if (selectedBonusPlayer.isSuspended) {
                  setBonusErrorMsg('Não é possível conceder bónus a uma conta suspensa.');
                  return;
                }
                const maxPerOp = bonusCurrency === 'KZ' ? 5_000_000 : 5_000;
                if (!Number.isFinite(bonusAmount) || bonusAmount <= 0) {
                  setBonusErrorMsg('O valor do bónus deve ser superior a zero.');
                  return;
                }
                if (bonusAmount > maxPerOp) {
                  setBonusErrorMsg(
                    `Limite máximo por operação: ${maxPerOp.toLocaleString('pt-AO')} ${bonusCurrency === 'KZ' ? 'Kz' : 'USDT'}.`
                  );
                  return;
                }
                setBonusConfirmOpen(true);
              }}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  Escolher Jogador:
                </label>
                <select
                  value={bonusUserId}
                  onChange={(e) => setBonusUserId(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-yellow-500"
                >
                  {allPlayers.length === 0 ? (
                    <option value="">Nenhum jogador registado</option>
                  ) : (
                    allPlayers.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.isSuspended}>
                        {p.name} ({p.phone}) · {p.kzBalance.toLocaleString('pt-AO')} Kz / {p.usdtBalance} USDT
                        {p.isSuspended ? ' [SUSPENSO]' : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  Moeda do Bónus:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBonusCurrency('KZ');
                      if (bonusAmount < 100) setBonusAmount(5000);
                    }}
                    className={`py-2.5 rounded-xl border text-xs font-black transition-all ${
                      bonusCurrency === 'KZ'
                        ? 'bg-red-600 border-red-500 text-white'
                        : 'bg-neutral-950 border-neutral-700 text-neutral-300 hover:border-neutral-600'
                    }`}
                  >
                    Kwanza (KZ)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBonusCurrency('USDT');
                      if (bonusAmount > 5000) setBonusAmount(10);
                    }}
                    className={`py-2.5 rounded-xl border text-xs font-black transition-all ${
                      bonusCurrency === 'USDT'
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-neutral-950 border-neutral-700 text-neutral-300 hover:border-neutral-600'
                    }`}
                  >
                    Tether (USDT)
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  Valor ({bonusCurrency === 'KZ' ? 'Máx 5.000.000 Kz' : 'Máx 5.000 USDT'}):
                </label>
                <input
                  type="number"
                  min={bonusCurrency === 'KZ' ? 1 : 0.01}
                  max={bonusCurrency === 'KZ' ? 5000000 : 5000}
                  step={bonusCurrency === 'KZ' ? 1 : 0.01}
                  required
                  value={bonusAmount}
                  onChange={(e) => setBonusAmount(Number(e.target.value))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-yellow-400 focus:outline-none focus:border-yellow-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-300 block mb-1">
                  Motivo <span className="text-[10px] text-neutral-500 font-normal">(opcional)</span>:
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={bonusReason}
                  onChange={(e) => setBonusReason(e.target.value)}
                  placeholder="Ex: Bónus de Boas-Vindas / Prémio Torneio"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-yellow-500"
                />
              </div>

              <div className="md:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busyActionId === 'grant_bonus' || allPlayers.length === 0}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-red-600 via-red-500 to-yellow-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl shadow-red-950 disabled:opacity-50"
                >
                  <Gift className="w-4 h-4" />
                  <span>{busyActionId === 'grant_bonus' ? 'A PROCESSAR...' : 'Conceder Bónus'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Granted Bonuses List */}
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Bónus Concedidos ({grantedBonuses.length})</h3>
              <span className="text-xs text-neutral-400">Incluídos na exportação CSV</span>
            </div>

            {grantedBonuses.length === 0 ? (
              <p className="text-xs text-neutral-500 py-6 text-center">
                Ainda não foram concedidos bónus pela administração.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-950 text-neutral-400 border-b border-neutral-800 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="p-3">Data</th>
                      <th className="p-3">Jogador</th>
                      <th className="p-3">Valor</th>
                      <th className="p-3">Motivo</th>
                      <th className="p-3">Admin</th>
                      <th className="p-3">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {grantedBonuses.map((tx) => (
                      <tr key={tx.id} className="hover:bg-neutral-800/40">
                        <td className="p-3 text-neutral-400 whitespace-nowrap">{tx.createdAt}</td>
                        <td className="p-3 font-bold text-white">{tx.userName}</td>
                        <td className="p-3 font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                          +{tx.amount.toLocaleString('pt-AO')} {tx.currency}
                        </td>
                        <td className="p-3 text-neutral-300">{tx.reason || tx.notes || 'Bónus administrativo'}</td>
                        <td className="p-3 text-yellow-400 font-semibold">{tx.grantedBy || 'Administrador N'}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800">
                            {tx.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* D. TESOURARIA – MINHA BANCA */}
      {adminTab === 'treasury' && (
        <div className="space-y-6">
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="border-b border-neutral-800 pb-3">
              <span className="text-xs font-bold text-red-500 uppercase tracking-widest block">Área Exclusiva do Proprietário</span>
              <h2 className="text-xl font-black text-white mt-0.5">Tesouraria N – Minha Banca</h2>
              <p className="text-xs text-neutral-400">
                Segregação estrita entre receitas da plataforma (comissões e vendas de arenas) e reservas dos jogadores.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-neutral-950 to-neutral-900 border border-amber-500/40 space-y-3">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block">
                  Banca Nacional · Kwanza (KZ)
                </span>
                <div className="text-3xl font-black text-white tabular-nums">
                  {(totalPlatformCommissionKz + treasuryBreakdown.themeSalesKz).toLocaleString('pt-AO')} Kz
                </div>
                <div className="text-xs text-neutral-400 space-y-1.5 pt-2 border-t border-neutral-800">
                  <div className="flex justify-between">
                    <span>Comissões em Partidas:</span>
                    <span className="text-white font-bold">{totalPlatformCommissionKz.toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Desbloqueio de Tabuleiros:</span>
                    <span className="text-white font-bold">{treasuryBreakdown.themeSalesKz.toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Depositado (Confirmado):</span>
                    <span className="text-emerald-400 font-bold">{totalKzDeposits.toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Levantado (Pago):</span>
                    <span className="text-red-400 font-bold">{treasuryBreakdown.paidWithdrawalsKz.toLocaleString('pt-AO')} Kz</span>
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-gradient-to-br from-neutral-950 to-neutral-900 border border-emerald-500/40 space-y-3">
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                  Banca Internacional · Tether (USDT)
                </span>
                <div className="text-3xl font-black text-emerald-300 tabular-nums">
                  {(totalPlatformCommissionUsdt + treasuryBreakdown.themeSalesUsdt).toLocaleString('pt-AO')} USDT
                </div>
                <div className="text-xs text-neutral-400 space-y-1.5 pt-2 border-t border-neutral-800">
                  <div className="flex justify-between">
                    <span>Comissões em Partidas:</span>
                    <span className="text-white font-bold">{totalPlatformCommissionUsdt.toLocaleString('pt-AO')} USDT</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Desbloqueio de Tabuleiros:</span>
                    <span className="text-white font-bold">{treasuryBreakdown.themeSalesUsdt.toLocaleString('pt-AO')} USDT</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Depositado (Confirmado):</span>
                    <span className="text-emerald-400 font-bold">{totalUsdtDeposits.toLocaleString('pt-AO')} USDT</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Levantado (Pago):</span>
                    <span className="text-red-400 font-bold">{treasuryBreakdown.paidWithdrawalsUsdt.toLocaleString('pt-AO')} USDT</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* E. CONTROLO DE PARTIDAS, BOTS & HISTÓRICO */}
      {adminTab === 'rooms' && (
        <div className="space-y-6">
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Bot className="w-4 h-4 text-amber-400" />
                  Controlo de Salas & Modo Bot por Jogador ({rooms.length})
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Ative ou altere o modo Bot (Médio / Difícil) individualmente para cada jogador em qualquer mesa ativa.
                </p>
              </div>
            </div>

            {rooms.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">Nenhuma sala ativa neste momento.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {rooms.map((room) => (
                  <div key={room.id} className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">{room.name}</span>
                          <span className="text-[10px] font-mono text-yellow-400 bg-neutral-800 px-1.5 py-0.5 rounded">
                            {room.code}
                          </span>
                          <span className="text-[10px] font-bold bg-neutral-800 text-neutral-300 px-1.5 py-0.5 rounded">
                            {room.status}
                          </span>
                          {room.isPrivate && (
                            <span className="text-[10px] font-bold bg-amber-950/80 text-amber-300 border border-amber-700/50 px-1.5 py-0.5 rounded">
                              Sala Fechada
                            </span>
                          )}
                          {room.isDemo && (
                            <span className="text-[10px] font-bold bg-sky-950 text-sky-300 px-1.5 py-0.5 rounded">
                              DEMO
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-neutral-400 mt-1">
                          <span>{room.players.length}/{room.maxPlayers} Jogadores</span>
                          <span> · </span>
                          <span className="text-emerald-400">{room.prizePool.toLocaleString('pt-AO')} {room.currency}</span>
                          <span> · </span>
                          <span className="text-yellow-400">Vez: {room.boardState.currentTurnColor}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => spectateRoomAsAdmin(room.id)}
                          className="px-3 py-1.5 bg-neutral-800 text-white rounded-lg text-xs font-bold hover:bg-neutral-700 border border-neutral-700 flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-yellow-400" />
                          Assistir / Abrir Sala
                        </button>
                        {(room.players.some((p) => p.isBot) || room.players.length < room.maxPlayers) &&
                          !room.players.some((p) => p.userId === currentUser.id && !p.isBot) && (
                          <button
                            type="button"
                            onClick={() => takeoverBotInRoom(room.id)}
                            className="px-3 py-1.5 bg-amber-600/25 hover:bg-amber-600/40 text-amber-200 border border-amber-500/60 rounded-lg text-xs font-bold flex items-center gap-1"
                          >
                            <Bot className="w-3.5 h-3.5 text-amber-300" />
                            {room.players.some((p) => p.isBot) ? 'Trocar c/ Bot (Jogar)' : 'Entrar c/ Bot (Jogar)'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Room-level Admin Bot buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-neutral-800/80">
                      <button
                        type="button"
                        onClick={() => setRoomBotMode('medium', true, room.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border transition-colors ${
                          (room.botDifficulty || 'medium') === 'medium'
                            ? 'bg-blue-600/35 border-blue-400 text-blue-100'
                            : 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white'
                        }`}
                      >
                        Todos: Médio
                      </button>
                      <button
                        type="button"
                        onClick={() => setRoomBotMode('hard', true, room.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border transition-colors ${
                          room.botDifficulty === 'hard'
                            ? 'bg-red-600/40 border-red-400 text-red-100'
                            : 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:text-white'
                        }`}
                      >
                        Todos: Difícil
                      </button>
                      {room.players.length < room.maxPlayers && (
                        <>
                          <button
                            type="button"
                            onClick={() => addBotToRoom('medium', room.id)}
                            className="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/60 text-blue-200 text-[10px] font-bold flex items-center gap-1"
                          >
                            <Bot className="w-3 h-3" />
                            + Bot Médio
                          </button>
                          <button
                            type="button"
                            onClick={() => addBotToRoom('hard', room.id)}
                            className="px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 border border-red-500/60 text-red-200 text-[10px] font-bold flex items-center gap-1"
                          >
                            <Flame className="w-3 h-3" />
                            + Bot Difícil
                          </button>
                        </>
                      )}
                    </div>

                    {/* Per-player Bot Mode controls */}
                    {room.players.length === 0 ? (
                      <p className="text-[11px] text-neutral-500 italic">Sala vazia — aguarda jogadores entrarem.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {room.players.map((p) => {
                          const pDiff = p.botDifficulty || room.botDifficulty || 'medium';
                          const pBotActive = p.isBot || Boolean(p.botAutoPlay);
                          return (
                            <div
                              key={p.userId}
                              className="p-2 rounded-lg bg-neutral-900/90 border border-neutral-800 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: COLOR_HEX[p.color].bg }}
                                />
                                <span className="text-xs font-bold text-white truncate">{p.name}</span>
                                <span className="text-[10px] text-neutral-400">
                                  {p.isBot ? '· Bot IA' : p.botAutoPlay ? '· Auto-Bot' : '· Humano'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 flex-wrap shrink-0">
                                {p.isBot && (
                                  <button
                                    type="button"
                                    onClick={() => takeoverBotInRoom(room.id, p.userId)}
                                    className="px-2 py-1 rounded text-[10px] font-bold border bg-amber-600/25 border-amber-500/70 text-amber-200 hover:bg-amber-600/40 transition-all"
                                  >
                                    Trocar c/ este Bot
                                  </button>
                                )}
                                {!p.isBot && (
                                  <button
                                    type="button"
                                    onClick={() => setPlayerBotMode(p.userId, 'off', room.id)}
                                    className={`px-2 py-1 rounded text-[10px] font-bold border transition-all ${
                                      !p.botAutoPlay
                                        ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                                        : 'bg-neutral-950 border-neutral-700 text-neutral-400 hover:text-white'
                                    }`}
                                  >
                                    Manual
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setPlayerBotMode(p.userId, 'medium', room.id)}
                                  className={`px-2 py-1 rounded text-[10px] font-bold border transition-all ${
                                    pBotActive && pDiff === 'medium'
                                      ? 'bg-blue-600/40 border-blue-400 text-blue-100'
                                      : 'bg-neutral-950 border-neutral-700 text-neutral-400 hover:text-white'
                                  }`}
                                >
                                  Médio
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPlayerBotMode(p.userId, 'hard', room.id)}
                                  className={`px-2 py-1 rounded text-[10px] font-bold border transition-all ${
                                    pBotActive && pDiff === 'hard'
                                      ? 'bg-red-600/40 border-red-400 text-red-100'
                                      : 'bg-neutral-950 border-neutral-700 text-neutral-400 hover:text-white'
                                  }`}
                                >
                                  Difícil
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-yellow-400" />
                Histórico de Partidas Guardadas ({allMatches.length})
              </h3>
            </div>

            {allMatches.length === 0 ? (
              <p className="text-xs text-neutral-500 py-4 text-center">Ainda não existem partidas finalizadas registadas.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-950 text-neutral-400 border-b border-neutral-800 uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Sala</th>
                      <th className="p-3">Vencedor</th>
                      <th className="p-3">Modo</th>
                      <th className="p-3">Prémio</th>
                      <th className="p-3">Comissão Banca</th>
                      <th className="p-3">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800">
                    {allMatches.map((m) => (
                      <tr key={m.id} className="hover:bg-neutral-800/40">
                        <td className="p-3">
                          <span className="font-bold text-white block">{m.roomName}</span>
                          <span className="text-[10px] font-mono text-neutral-400">
                            {m.roomCode} · {m.gameType === 'palanca_jet' ? 'Palanca Jet' : m.gameType === 'puzzle_angola' ? 'Puzzle (Hist.)' : `${m.players.length} jog.`}
                          </span>
                        </td>
                        <td className="p-3 font-bold text-emerald-400">{m.winnerName || (m.gameType === 'palanca_jet' || m.gameType === 'puzzle_angola' ? 'Banca N' : '—')}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${m.isDemo ? 'bg-sky-950 text-sky-300' : 'bg-amber-950 text-amber-300'}`}>
                            {m.isDemo ? 'Treino' : 'Real'}
                          </span>
                        </td>
                        <td className="p-3 tabular-nums font-bold text-white">
                          {m.prizePool.toLocaleString('pt-AO')} {m.currency}
                        </td>
                        <td className="p-3 tabular-nums font-bold text-yellow-400">
                          {m.isDemo ? '0' : m.platformCommission.toLocaleString('pt-AO')} {m.currency}
                        </td>
                        <td className="p-3 text-neutral-400">{m.finishedAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* F. CHAT DE SUPORTE ADMINISTRATIVO */}
      {adminTab === 'support' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 rounded-2xl bg-neutral-900 border border-neutral-800 overflow-hidden h-[540px]">
          {/* Ticket List */}
          <div className="md:col-span-4 border-r border-neutral-800 bg-neutral-950 p-3 space-y-2 overflow-y-auto">
            <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block px-1">
              Tickets Abertos ({allTickets.length})
            </span>
            {allTickets.length === 0 ? (
              <p className="text-xs text-neutral-500 p-3 text-center">Sem tickets de suporte.</p>
            ) : (
              allTickets.map((t) => (
                <div
                  key={t.id}
                  onClick={() => setActiveTicketId(t.id)}
                  className={`p-3 rounded-xl cursor-pointer border transition-colors ${
                    t.id === selectedTicket?.id
                      ? 'bg-neutral-900 border-red-500'
                      : 'bg-neutral-900/40 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-xs">{t.userName}</span>
                    <span className="text-[10px] text-neutral-500">{t.userPhone}</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 truncate mt-1">{t.subject}</p>
                </div>
              ))
            )}
          </div>

          {/* Chat Window */}
          <div className="md:col-span-8 flex flex-col h-full p-4">
            {selectedTicket ? (
              <>
                <div className="border-b border-neutral-800 pb-2 mb-3">
                  <h4 className="font-bold text-white text-sm">{selectedTicket.userName} · {selectedTicket.subject}</h4>
                  <span className="text-[11px] text-neutral-400">Telefone: {selectedTicket.userPhone}</span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 text-xs mb-3">
                  {selectedTicket.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-xl max-w-[80%] ${
                        m.sender === 'admin'
                          ? 'ml-auto bg-red-600 text-white'
                          : 'mr-auto bg-neutral-800 text-neutral-200'
                      }`}
                    >
                      <p>{m.text}</p>
                      <span className="text-[9px] opacity-70 block text-right mt-1">{m.timestamp}</span>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAdminReply} className="flex gap-2">
                  <input
                    type="text"
                    value={adminReplyText}
                    onChange={(e) => setAdminReplyText(e.target.value)}
                    placeholder="Resposta do Administrador N ao jogador..."
                    className="flex-1 bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="submit"
                    disabled={busyActionId === `reply_${selectedTicket.id}`}
                    className="px-4 py-2 bg-red-600 text-white font-bold text-xs rounded-xl hover:bg-red-500 disabled:opacity-50"
                  >
                    Responder
                  </button>
                </form>
              </>
            ) : (
              <div className="flex items-center justify-center h-full text-neutral-500 text-xs">
                Selecione um ticket ao lado
              </div>
            )}
          </div>
        </div>
      )}

      {/* SMS FLUTUANTE & PRÉMIOS DIRETOS */}
      {adminTab === 'sms' && (() => {
        const activeTarget = smsSelectedAdminPlayerId || allPlayers[0]?.id || '__ONLINE__';
        const q = smsSearchTerm.trim().toLowerCase();

        const unreadByPlayer = new Map<string, number>();
        const lastMsgByPlayer = new Map<string, (typeof adminSmsMessages)[number]>();
        for (const m of adminSmsMessages) {
          if (m.senderRole === 'player' && !m.readByAdmin) {
            unreadByPlayer.set(m.playerId, (unreadByPlayer.get(m.playerId) || 0) + 1);
          }
          lastMsgByPlayer.set(m.playerId, m);
        }

        const sortedPlayers = [...allPlayers]
          .filter((p) => {
            if (!q) return true;
            return p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q);
          })
          .sort((a, b) => {
            const ua = unreadByPlayer.get(a.id) || 0;
            const ub = unreadByPlayer.get(b.id) || 0;
            if (ub !== ua) return ub - ua;
            const oa = onlinePresenceByUserId.has(a.id);
            const ob = onlinePresenceByUserId.has(b.id);
            if (oa !== ob) return oa ? -1 : 1;
            return a.name.localeCompare(b.name);
          });

        const selectedTargetPlayer =
          activeTarget !== '__ONLINE__' && activeTarget !== '__ALL__'
            ? allPlayers.find((p) => p.id === activeTarget) || null
            : null;

        const threadMessages =
          activeTarget === '__ONLINE__' || activeTarget === '__ALL__'
            ? (() => {
                const seen = new Set<string>();
                return adminSmsMessages
                  .filter((m) => m.kind === 'broadcast')
                  .filter((m) => {
                    const key = `${m.text}|${m.createdAt}`;
                    if (seen.has(key)) return false;
                    seen.add(key);
                    return true;
                  })
                  .slice(-40);
              })()
            : adminSmsMessages.filter((m) => m.playerId === activeTarget);

        const onlineNonAdminCount = onlineUsers.filter((u) => !u.isAdmin).length;

        return (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 rounded-2xl bg-neutral-900 border border-yellow-500/30 overflow-hidden min-h-[580px]">
            {/* Left Sidebar: Broadcasts & Player Threads */}
            <div className="md:col-span-4 border-r border-neutral-800 bg-neutral-950 p-3 flex flex-col gap-2.5 max-h-[620px]">
              <div className="space-y-1.5">
                <span className="text-[11px] font-black text-yellow-400 uppercase tracking-wider block px-1">
                  Canais SMS & Prémios
                </span>
                <button
                  type="button"
                  onClick={() => openPlayerSms('__ONLINE__')}
                  className={`w-full text-left p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-all ${
                    activeTarget === '__ONLINE__'
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-200'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-emerald-400" />
                    SMS Todos Online
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-300">
                    {onlineNonAdminCount} online
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => openPlayerSms('__ALL__')}
                  className={`w-full text-left p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-all ${
                    activeTarget === '__ALL__'
                      ? 'bg-red-950/70 border-red-500 text-red-200'
                      : 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-red-400" />
                    SMS Todos Jogadores
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-neutral-800 text-neutral-300">
                    {allPlayers.length}
                  </span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={smsSearchTerm}
                  onChange={(e) => setSmsSearchTerm(e.target.value)}
                  placeholder="Procurar jogador..."
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-yellow-500"
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {sortedPlayers.map((p) => {
                  const unread = unreadByPlayer.get(p.id) || 0;
                  const lastMsg = lastMsgByPlayer.get(p.id);
                  const isOnline = onlinePresenceByUserId.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openPlayerSms(p.id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                        activeTarget === p.id
                          ? 'bg-neutral-900 border-yellow-500'
                          : 'bg-neutral-900/40 border-neutral-800/80 hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-600'
                            }`}
                          />
                          <span className="font-bold text-white text-xs truncate">{p.name}</span>
                        </div>
                        {unread > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black shrink-0">
                            {unread}
                          </span>
                        ) : (
                          <span className="text-[10px] text-neutral-500 font-mono shrink-0">
                            {p.kzBalance.toLocaleString('pt-AO')} Kz
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-neutral-400 truncate mt-1">
                        {lastMsg ? lastMsg.text : p.phone}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Pane: Thread, Award Prize & Send SMS */}
            <div className="md:col-span-8 flex flex-col h-[620px] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3 mb-3">
                <div>
                  <h4 className="font-black text-white text-sm flex items-center gap-2">
                    {activeTarget === '__ONLINE__'
                      ? '📢 Enviar SMS para Todos os Jogadores Online'
                      : activeTarget === '__ALL__'
                        ? '📣 Enviar SMS para Todos os Jogadores'
                        : selectedTargetPlayer?.name || 'Jogador'}
                  </h4>
                  <span className="text-[11px] text-neutral-400">
                    {selectedTargetPlayer
                      ? `Tel: ${selectedTargetPlayer.phone} · Saldo Real: ${selectedTargetPlayer.kzBalance.toLocaleString('pt-AO')} Kz / ${selectedTargetPlayer.usdtBalance} USDT`
                      : 'As mensagens chegam instantaneamente na caixa SMS flutuante no canto inferior direito dos jogadores.'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {selectedTargetPlayer && (
                    <>
                      <button
                        type="button"
                        onClick={() => openWithdrawAccessModal(selectedTargetPlayer)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all ${
                          selectedTargetPlayer.withdrawEnabled
                            ? 'bg-emerald-500 text-black border-emerald-300'
                            : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border-emerald-500/50'
                        }`}
                        title={
                          selectedTargetPlayer.withdrawEnabled
                            ? 'Botão de Saque ativo para este jogador (clique para gerir)'
                            : 'Enviar botão de Saque para este jogador'
                        }
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>{selectedTargetPlayer.withdrawEnabled ? 'Saque Ativo ✓' : 'Enviar Saque'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSmsPrizeOpen((v) => !v)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all ${
                          smsPrizeOpen
                            ? 'bg-yellow-500 text-black border-yellow-300'
                            : 'bg-amber-500/20 hover:bg-amber-500/35 text-yellow-300 border-yellow-500/50'
                        }`}
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>Premiar Jogador</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSmsSelectedAdminPlayerId(activeTarget);
                      setSmsDrawerOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold border border-neutral-700"
                  >
                    Abrir Caixa Flutuante
                  </button>
                </div>
              </div>

              {smsFeedback && (
                <div
                  className={`mb-3 p-2.5 rounded-xl border text-xs font-bold ${
                    smsFeedback.type === 'ok'
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-200'
                      : 'bg-red-950/70 border-red-500 text-red-200'
                  }`}
                >
                  {smsFeedback.text}
                </div>
              )}

              {/* Direct Prize Panel */}
              {smsPrizeOpen && selectedTargetPlayer && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (busyActionId === 'sms_award_prize') return;
                    if (!(smsPrizeAmount > 0)) {
                      setSmsFeedback({ type: 'err', text: 'Indique um valor de prémio válido.' });
                      return;
                    }
                    setBusyActionId('sms_award_prize');
                    setSmsFeedback(null);
                    const res = await adminAwardPrizeSms({
                      playerId: selectedTargetPlayer.id,
                      currency: smsPrizeCurrency,
                      amount: smsPrizeAmount,
                      reason: smsPrizeReason.trim() || undefined
                    });
                    setBusyActionId(null);
                    if (!res.ok) {
                      setSmsFeedback({ type: 'err', text: res.error || 'Erro ao premiar jogador.' });
                      return;
                    }
                    setSmsPrizeReason('');
                    setSmsPrizeOpen(false);
                    setSmsFeedback({
                      type: 'ok',
                      text: `Prémio de ${smsPrizeAmount.toLocaleString('pt-AO')} ${smsPrizeCurrency === 'KZ' ? 'Kz' : 'USDT'} creditado e enviado por SMS para ${selectedTargetPlayer.name}!`
                    });
                  }}
                  className="mb-3 p-3.5 rounded-xl bg-gradient-to-br from-amber-950/60 to-neutral-950 border border-yellow-500/50 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-yellow-300 flex items-center gap-1.5">
                      <Gift className="w-4 h-4" />
                      Creditar Prémio & Notificar via Caixa SMS Flutuante
                    </span>
                    <div className="flex gap-1.5">
                      {(['KZ', 'USDT'] as Currency[]).map((cur) => (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => {
                            setSmsPrizeCurrency(cur);
                            setSmsPrizeAmount(cur === 'KZ' ? 2500 : 5);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black ${
                            smsPrizeCurrency === cur
                              ? 'bg-yellow-500 text-black'
                              : 'bg-neutral-800 text-neutral-300'
                          }`}
                        >
                          {cur}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(smsPrizeCurrency === 'KZ' ? [1000, 2500, 5000, 10000, 25000] : [2, 5, 10, 25, 50]).map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSmsPrizeAmount(preset)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                            smsPrizeAmount === preset
                              ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                              : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                          }`}
                        >
                          {preset.toLocaleString('pt-AO')} {smsPrizeCurrency === 'KZ' ? 'Kz' : 'USDT'}
                        </button>
                      )
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                    <input
                      type="number"
                      min={1}
                      step={smsPrizeCurrency === 'KZ' ? 100 : 0.5}
                      value={smsPrizeAmount}
                      onChange={(e) => setSmsPrizeAmount(Number(e.target.value) || 0)}
                      className="sm:col-span-2 bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-yellow-300 focus:outline-none focus:border-yellow-500"
                      placeholder="Valor"
                    />
                    <input
                      type="text"
                      value={smsPrizeReason}
                      onChange={(e) => setSmsPrizeReason(e.target.value)}
                      className="sm:col-span-2 bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-yellow-500"
                      placeholder="Motivo (ex: Prémio ativo)"
                    />
                    <button
                      type="submit"
                      disabled={busyActionId === 'sms_award_prize'}
                      className="sm:col-span-2 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-yellow-500 text-black font-black text-xs hover:brightness-110 disabled:opacity-50"
                    >
                      {busyActionId === 'sms_award_prize' ? 'A enviar...' : 'Creditar & Premiar'}
                    </button>
                  </div>
                </form>
              )}

              {/* Messages List */}
              <div className="flex-1 overflow-y-auto space-y-2.5 text-xs mb-3 pr-1">
                {threadMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-neutral-500 text-xs text-center px-6">
                    Sem mensagens nesta conversa. Envie uma SMS abaixo ou clique em &quot;Premiar Jogador&quot;.
                  </div>
                ) : (
                  threadMessages.map((m) => {
                    if (m.kind === 'prize') {
                      return (
                        <div
                          key={m.id}
                          className="ml-auto max-w-[82%] p-3 rounded-xl bg-gradient-to-br from-amber-950/80 to-emerald-950/70 border border-yellow-500/60 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[10px] font-black text-yellow-300 flex items-center gap-1">
                              <Gift className="w-3.5 h-3.5" /> Prémio Creditado
                            </span>
                            <span className="text-[10px] text-neutral-400">{m.createdAt}</span>
                          </div>
                          {m.prizeAmount && (
                            <p className="text-sm font-black text-emerald-400">
                              +{m.prizeAmount.toLocaleString('pt-AO')}{' '}
                              {m.prizeCurrency === 'KZ' ? 'Kz' : 'USDT'}
                            </p>
                          )}
                          <p className="text-neutral-100">{m.text}</p>
                        </div>
                      );
                    }

                    if (m.kind === 'broadcast') {
                      return (
                        <div
                          key={m.id}
                          className="ml-auto max-w-[85%] p-3 rounded-xl bg-red-950/50 border border-red-500/50 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black text-red-300 flex items-center gap-1">
                              <Megaphone className="w-3 h-3" /> Comunicado Geral
                            </span>
                            <span className="text-[10px] text-neutral-400">{m.createdAt}</span>
                          </div>
                          <p className="text-neutral-100">{m.text}</p>
                        </div>
                      );
                    }

                    const isFromAdmin = m.senderRole === 'admin';
                    return (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl max-w-[80%] ${
                          isFromAdmin
                            ? 'ml-auto bg-red-600 text-white'
                            : 'mr-auto bg-neutral-800 border border-neutral-700 text-neutral-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-[10px] font-black opacity-80">
                            {isFromAdmin ? m.senderName : m.playerName}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        <div className="flex items-center justify-end gap-1 mt-1">
                          <span className="text-[9px] opacity-75">{m.createdAt}</span>
                          {isFromAdmin && <CheckCheck className="w-3 h-3 opacity-80" />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Send SMS Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const clean = smsDraftText.trim();
                  if (!clean || busyActionId === 'sms_send') return;
                  setBusyActionId('sms_send');
                  setSmsFeedback(null);
                  const res = await adminSendSms({ playerId: activeTarget, text: clean });
                  setBusyActionId(null);
                  if (!res.ok) {
                    setSmsFeedback({ type: 'err', text: res.error || 'Erro ao enviar SMS.' });
                    return;
                  }
                  setSmsDraftText('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  maxLength={600}
                  value={smsDraftText}
                  onChange={(e) => setSmsDraftText(e.target.value)}
                  placeholder={
                    activeTarget === '__ONLINE__'
                      ? 'Escrever SMS para todos os jogadores online...'
                      : activeTarget === '__ALL__'
                        ? 'Escrever SMS para todos os jogadores...'
                        : `Enviar SMS para ${selectedTargetPlayer?.name || 'jogador'}...`
                  }
                  className="flex-1 bg-neutral-950 border border-neutral-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-yellow-500"
                />
                <button
                  type="submit"
                  disabled={busyActionId === 'sms_send' || !smsDraftText.trim()}
                  className="px-4 py-2.5 bg-gradient-to-r from-red-600 to-yellow-500 text-white font-black text-xs rounded-xl hover:brightness-110 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{busyActionId === 'sms_send' ? 'A enviar...' : 'Enviar SMS'}</span>
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {/* G. FORMAS DE PAGAMENTO – EDITAR IBAN, EXPRESS E USDT */}
      {adminTab === 'payments' && (
        <div className="space-y-6">
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
              <div>
                <span className="text-[10px] uppercase font-black tracking-widest text-yellow-400 block">
                  Gestão Financeira & Recebimentos
                </span>
                <h2 className="text-xl font-black text-white mt-0.5">
                  Configuração de Contas e Formas de Pagamento
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Altere a qualquer momento os dados de recebimento (IBAN, Multicaixa Express e Carteira USDT). As alterações são refletidas instantaneamente na carteira de todos os jogadores.
                </p>
              </div>

              <button
                type="button"
                onClick={async () => {
                  setPaymentError(null);
                  const res = await updatePaymentSettings({
                    mcxEntity,
                    mcxReference,
                    mcxPhone,
                    bankName,
                    accountHolder,
                    iban,
                    usdtAddress,
                    usdtNetwork,
                    binancePayId,
                    bybitUid
                  });
                  if (!res.ok) {
                    setPaymentError(res.error || 'Erro ao guardar formas de pagamento.');
                    return;
                  }
                  setPaymentSavedFeedback(true);
                  setTimeout(() => setPaymentSavedFeedback(false), 4000);
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-yellow-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-red-950 transition-all shrink-0 active:scale-95"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Alterações</span>
              </button>
            </div>

            {paymentError && (
              <div className="p-3 rounded-xl bg-red-950/80 border border-red-500 text-red-200 text-xs font-bold">
                {paymentError}
              </div>
            )}

            {/* Success Feedback Alert */}
            {paymentSavedFeedback && (
              <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-500 text-emerald-200 text-xs flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <b className="block text-sm text-white">Contas de recebimento salvas com sucesso!</b>
                  O IBAN ({iban}) e os dados do Multicaixa Express ({mcxEntity} / {mcxReference}) já estão ativos e visíveis para os jogadores na carteira.
                </div>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPaymentError(null);
                const res = await updatePaymentSettings({
                  mcxEntity,
                  mcxReference,
                  mcxPhone,
                  bankName,
                  accountHolder,
                  iban,
                  usdtAddress,
                  usdtNetwork,
                  binancePayId,
                  bybitUid
                });
                if (!res.ok) {
                  setPaymentError(res.error || 'Erro ao guardar formas de pagamento.');
                  return;
                }
                setPaymentSavedFeedback(true);
                setTimeout(() => setPaymentSavedFeedback(false), 4000);
              }}
              className="space-y-6"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Section 1: Multicaixa Express */}
                <div className="rounded-2xl p-5 bg-neutral-950 border border-red-900/40 space-y-4">
                  <div className="flex items-center gap-3 border-b border-neutral-800 pb-3">
                    <div className="w-10 h-10 rounded-xl bg-red-600/20 text-red-500 border border-red-500/40 flex items-center justify-center">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">Multicaixa Express (MCX)</h3>
                      <span className="text-[10px] text-neutral-400 block">Dados fornecidos aos jogadores no depósito KZ</span>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      Entidade Multicaixa:
                    </label>
                    <input
                      type="text"
                      required
                      value={mcxEntity}
                      onChange={(e) => setMcxEntity(e.target.value)}
                      placeholder="Ex: 99412"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-yellow-400 focus:outline-none focus:border-red-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      Referência MCX Padrão:
                    </label>
                    <input
                      type="text"
                      required
                      value={mcxReference}
                      onChange={(e) => setMcxReference(e.target.value)}
                      placeholder="Ex: 924 810 551"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white focus:outline-none focus:border-red-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      Telemóvel Suporte / Express (+244):
                    </label>
                    <input
                      type="text"
                      required
                      value={mcxPhone}
                      onChange={(e) => setMcxPhone(e.target.value)}
                      placeholder="Ex: +244 923 884 102"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono text-neutral-200 focus:outline-none focus:border-red-500"
                    />
                  </div>
                </div>

                {/* Section 2: Transferência Bancária (IBAN) */}
                <div className="rounded-2xl p-5 bg-neutral-950 border border-yellow-500/30 space-y-4">
                  <div className="flex items-center gap-3 border-b border-neutral-800 pb-3">
                    <div className="w-10 h-10 rounded-xl bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 flex items-center justify-center">
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">Transferência Bancária (IBAN AO06)</h3>
                      <span className="text-[10px] text-neutral-400 block">Conta para recebimento de transferências bancárias</span>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      Instituição Bancária:
                    </label>
                    <input
                      type="text"
                      required
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Ex: Banco Angolano de Investimentos (BAI)"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-yellow-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      Nome do Titular da Conta:
                    </label>
                    <input
                      type="text"
                      required
                      value={accountHolder}
                      onChange={(e) => setAccountHolder(e.target.value)}
                      placeholder="Ex: N – NÃO TE IRRITES PLATAFORMA LDA"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-yellow-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1">
                      Número de IBAN (AO06...):
                    </label>
                    <input
                      type="text"
                      required
                      value={iban}
                      onChange={(e) => setIban(e.target.value)}
                      placeholder="Ex: AO06.0040.0000.8419.2010.1018.4"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-yellow-400 focus:outline-none focus:border-yellow-500"
                    />
                  </div>
                </div>

                {/* Section 3: Carteiras USDT & Cripto */}
                <div className="md:col-span-2 rounded-2xl p-5 bg-neutral-950 border border-emerald-500/30 space-y-4">
                  <div className="flex items-center gap-3 border-b border-neutral-800 pb-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-white">Carteiras Internacionais USDT & Cripto</h3>
                      <span className="text-[10px] text-neutral-400 block">Endereço de recebimento Binance, Bybit e Airtm</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-neutral-300 block mb-1">
                        Endereço Oficial da Carteira USDT (TRC20):
                      </label>
                      <input
                        type="text"
                        required
                        value={usdtAddress}
                        onChange={(e) => setUsdtAddress(e.target.value)}
                        placeholder="Ex: TX9qK8x3k8wP29MNa9817ZbvxT69921b"
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-neutral-300 block mb-1">
                        Rede Padrão de Recebimento:
                      </label>
                      <select
                        value={usdtNetwork}
                        onChange={(e) => setUsdtNetwork(e.target.value)}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="TRC20">TRC20 (Tron Network - Recomendada)</option>
                        <option value="BEP20">BEP20 (BNB Smart Chain)</option>
                        <option value="ERC20">ERC20 (Ethereum)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-neutral-300 block mb-1">
                        Binance Pay ID:
                      </label>
                      <input
                        type="text"
                        value={binancePayId}
                        onChange={(e) => setBinancePayId(e.target.value)}
                        placeholder="Ex: 849201948"
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-yellow-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-neutral-300 block mb-1">
                        Bybit UID Oficial:
                      </label>
                      <input
                        type="text"
                        value={bybitUid}
                        onChange={(e) => setBybitUid(e.target.value)}
                        placeholder="Ex: 6291048"
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-yellow-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Real-time preview card */}
              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-neutral-400 block">
                  Pré-visualização do Depósito do Jogador
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-neutral-900/60 border border-neutral-800 space-y-1">
                    <span className="font-bold text-yellow-400 block">Multicaixa Express Ativo:</span>
                    <p className="text-neutral-300">Entidade: <b className="font-mono text-white">{mcxEntity}</b></p>
                    <p className="text-neutral-300">Referência: <b className="font-mono text-white">{mcxReference}</b></p>
                    <p className="text-neutral-300">Telemóvel: <b className="font-mono text-white">{mcxPhone}</b></p>
                  </div>
                  <div className="p-3 rounded-lg bg-neutral-900/60 border border-neutral-800 space-y-1">
                    <span className="font-bold text-yellow-400 block">Transferência Bancária Ativa:</span>
                    <p className="text-neutral-300">Banco: <b className="text-white">{bankName}</b></p>
                    <p className="text-neutral-300">Titular: <b className="text-white">{accountHolder}</b></p>
                    <p className="text-neutral-300">IBAN: <b className="font-mono text-white">{iban}</b></p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMcxEntity(paymentSettings.mcxEntity);
                    setMcxReference(paymentSettings.mcxReference);
                    setMcxPhone(paymentSettings.mcxPhone);
                    setBankName(paymentSettings.bankName);
                    setAccountHolder(paymentSettings.accountHolder);
                    setIban(paymentSettings.iban);
                    setUsdtAddress(paymentSettings.usdtAddress);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs"
                >
                  Restaurar Valores Anteriores
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-red-500 to-yellow-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl shadow-red-950 active:scale-95"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Formas de Pagamento</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* H. PERCENTAGENS DO VENCEDOR, COMISSÃO DA BANCA & PREÇOS DOS TABULEIROS BLOQUEADOS */}
      {adminTab === 'rules' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setRulesError(null);
              const res = await updatePlatformConfig({
                winnerPercent: winnerPctDraft,
                commissionPercent: commPctDraft,
                themePrices: themePricesDraft
              });
              if (!res.ok) {
                setRulesError(res.error || 'Erro ao guardar configurações.');
                return;
              }
              setRulesSavedFeedback(true);
              setTimeout(() => setRulesSavedFeedback(false), 4000);
            }}
            className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
              <div>
                <span className="text-[10px] uppercase font-black tracking-widest text-yellow-400 block">
                  Regras Financeiras & Loja de Arenas
                </span>
                <h2 className="text-xl font-black text-white mt-0.5">
                  Percentagem do Vencedor, Comissão da Banca e Preços dos Tabuleiros
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Defina quanto o campeão ganha por partida, a comissão retida pela Banca N e os valores de desbloqueio de cada tabuleiro bloqueado.
                </p>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-yellow-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-red-950 transition-all shrink-0 active:scale-95"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Taxas & Preços</span>
              </button>
            </div>

            {rulesError && (
              <div className="p-3 rounded-xl bg-red-950/80 border border-red-500 text-red-200 text-xs font-bold">
                {rulesError}
              </div>
            )}

            {rulesSavedFeedback && (
              <div className="p-4 rounded-xl bg-emerald-950/80 border border-emerald-500 text-emerald-200 text-xs flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <b className="block text-sm text-white">Configurações guardadas e sincronizadas em tempo real!</b>
                  Vencedor: <b>{winnerPctDraft}%</b> · Comissão da Banca: <b>{commPctDraft}%</b> · Preços dos tabuleiros atualizados para todos os jogadores.
                </div>
              </div>
            )}

            {/* Section 1: Winner & Bank Commission Split */}
            <div className="rounded-2xl p-5 bg-neutral-950 border border-yellow-500/30 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-yellow-500/20 text-yellow-400 border border-yellow-500/40 flex items-center justify-center">
                    <Percent className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white">Divisão do Prémio das Mesas</h3>
                    <span className="text-[10px] text-neutral-400 block">
                      A soma da percentagem do vencedor + comissão da banca fecha sempre em 100%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { w: 70, c: 30 },
                    { w: 75, c: 25 },
                    { w: 80, c: 20 },
                    { w: 85, c: 15 },
                    { w: 90, c: 10 }
                  ].map((preset) => (
                    <button
                      key={preset.w}
                      type="button"
                      onClick={() => {
                        setWinnerPctDraft(preset.w);
                        setCommPctDraft(preset.c);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                        winnerPctDraft === preset.w
                          ? 'bg-yellow-500/20 border-yellow-400 text-yellow-300'
                          : 'bg-neutral-900 border-neutral-700 text-neutral-300 hover:border-neutral-500'
                      }`}
                    >
                      {preset.w}% / {preset.c}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-4 rounded-xl bg-neutral-900 border border-emerald-500/30 space-y-2">
                  <label className="text-xs font-bold text-emerald-300 block">
                    Percentagem Ganha pelo Vencedor (%)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={winnerPctDraft}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, Math.round(Number(e.target.value) || 1)));
                        setWinnerPctDraft(val);
                        setCommPctDraft(100 - val);
                      }}
                      className="w-28 bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-lg font-mono font-black text-emerald-400 focus:outline-none focus:border-emerald-500"
                    />
                    <input
                      type="range"
                      min={1}
                      max={99}
                      value={winnerPctDraft}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, Math.round(Number(e.target.value))));
                        setWinnerPctDraft(val);
                        setCommPctDraft(100 - val);
                      }}
                      className="flex-1 accent-emerald-500"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-neutral-900 border border-red-500/30 space-y-2">
                  <label className="text-xs font-bold text-red-300 block">
                    Comissão da Banca N (%)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={commPctDraft}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, Math.round(Number(e.target.value) || 1)));
                        setCommPctDraft(val);
                        setWinnerPctDraft(100 - val);
                      }}
                      className="w-28 bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-lg font-mono font-black text-yellow-400 focus:outline-none focus:border-red-500"
                    />
                    <input
                      type="range"
                      min={1}
                      max={99}
                      value={commPctDraft}
                      onChange={(e) => {
                        const val = Math.min(99, Math.max(1, Math.round(Number(e.target.value))));
                        setCommPctDraft(val);
                        setWinnerPctDraft(100 - val);
                      }}
                      className="flex-1 accent-red-500"
                    />
                  </div>
                </div>
              </div>

              {/* Live Example Simulation */}
              <div className="p-3.5 rounded-xl bg-neutral-900/70 border border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-neutral-400">
                  Simulação (Mesa de 2 Jogadores × 10.000 Kz = <b className="text-white">20.000 Kz</b>):
                </span>
                <div className="flex items-center gap-4">
                  <span className="text-emerald-400 font-bold">
                    Vencedor ({winnerPctDraft}%): {Math.round(20000 * (winnerPctDraft / 100)).toLocaleString('pt-AO')} Kz
                  </span>
                  <span className="text-yellow-400 font-bold">
                    Banca ({commPctDraft}%): {(20000 - Math.round(20000 * (winnerPctDraft / 100))).toLocaleString('pt-AO')} Kz
                  </span>
                </div>
              </div>
            </div>

            {/* Section 2: Locked Board Themes Prices */}
            <div className="rounded-2xl p-5 bg-neutral-950 border border-purple-500/30 space-y-4">
              <div className="flex items-center gap-3 border-b border-neutral-800 pb-3">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 flex items-center justify-center">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">Valores dos Tabuleiros Bloqueados</h3>
                  <span className="text-[10px] text-neutral-400 block">
                    Edite o valor em Kwanzas (KZ) e em USDT para desbloquear cada arena premium
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {BOARD_THEME_LIST.filter((t) => !t.isFree).map((theme) => {
                  const cfg = themePricesDraft[theme.id] || {
                    priceKz: theme.priceKz,
                    priceUsdt: theme.priceUsdt
                  };
                  return (
                    <div
                      key={theme.id}
                      className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        {theme.artUrl ? (
                          <img
                            src={theme.artUrl}
                            alt={theme.name}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-neutral-800 flex items-center justify-center text-lg shrink-0">
                            {theme.centerSymbol}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-black text-white truncate">{theme.name}</h4>
                          <span className="text-[11px] text-yellow-400 font-semibold block truncate">
                            {theme.subtitle}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-neutral-300 block mb-1">
                            Valor em Kwanzas (KZ):
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={cfg.priceKz}
                            onChange={(e) => {
                              const nextKz = Math.max(0, Math.round(Number(e.target.value) || 0));
                              setThemePricesDraft((prev) => ({
                                ...prev,
                                [theme.id]: { ...cfg, priceKz: nextKz }
                              }));
                            }}
                            className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-yellow-400 focus:outline-none focus:border-yellow-500"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-neutral-300 block mb-1">
                            Valor em USDT:
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={cfg.priceUsdt}
                            onChange={(e) => {
                              const nextUsdt = Math.max(0, Number(e.target.value) || 0);
                              setThemePricesDraft((prev) => ({
                                ...prev,
                                [theme.id]: { ...cfg, priceUsdt: nextUsdt }
                              }));
                            }}
                            className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-emerald-400 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setWinnerPctDraft(DEFAULT_PLATFORM_CONFIG.winnerPercent);
                  setCommPctDraft(DEFAULT_PLATFORM_CONFIG.commissionPercent);
                  setThemePricesDraft(DEFAULT_PLATFORM_CONFIG.themePrices);
                }}
                className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Padrão (75% / 25%)</span>
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-red-500 to-yellow-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl shadow-red-950 active:scale-95"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Percentagens & Preços</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* I. PALANCA JET & RTP DA BANCA */}
      {adminTab === 'jet' && (
        <div className="space-y-6">
          {/* RTP, Real Bets & Bank Profit KPIs */}
          <div className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
              <div>
                <span className="text-[10px] uppercase font-black tracking-widest text-amber-400 block">
                  Telemetria Real · Rondas Crash & Banca
                </span>
                <h2 className="text-xl font-black text-white flex items-center gap-2 mt-0.5">
                  <Plane className="w-5 h-5 text-yellow-400" />
                  Palanca Jet · Estatísticas e Margem da Banca
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Monitorização em tempo real de apostas reais (KZ), prémios pagos, lucro líquido e maiores vitórias.
                </p>
              </div>
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isRefreshingOverview}
                className="px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshingOverview ? 'animate-spin' : ''}`} />
                <span>Atualizar RTP</span>
              </button>
            </div>

            {(() => {
              const st = adminOverview?.jetStats || {
                totalRealBets: 0,
                totalRealWageredKz: 0,
                totalRealPayoutKz: 0,
                houseProfitKz: 0,
                rtpPercent: 0,
                roundsToday: 0,
                totalRounds: 0,
                biggestWins: []
              };
              const houseMargin = st.totalRealWageredKz > 0 ? 100 - st.rtpPercent : 0;
              return (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                      <span className="text-[10px] text-neutral-400 uppercase font-bold block">Rondas Hoje / Total</span>
                      <span className="text-xl font-black text-white tabular-nums block mt-1">
                        {st.roundsToday.toLocaleString('pt-AO')}
                      </span>
                      <span className="text-[10px] text-neutral-400 block mt-1">
                        {st.totalRounds.toLocaleString('pt-AO')} rondas totais · {st.totalRealBets} apostas reais
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                      <span className="text-[10px] text-neutral-400 uppercase font-bold block">Total Apostado (KZ)</span>
                      <span className="text-xl font-black text-amber-400 tabular-nums block mt-1">
                        {st.totalRealWageredKz.toLocaleString('pt-AO')} Kz
                      </span>
                      <span className="text-[10px] text-neutral-500 block mt-1">
                        Volume real em voos
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                      <span className="text-[10px] text-neutral-400 uppercase font-bold block">Prémios Pagos (KZ)</span>
                      <span className="text-xl font-black text-emerald-400 tabular-nums block mt-1">
                        {st.totalRealPayoutKz.toLocaleString('pt-AO')} Kz
                      </span>
                      <span className="text-[10px] text-neutral-500 block mt-1">
                        Levantamentos no voo
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800">
                      <span className="text-[10px] text-neutral-400 uppercase font-bold block">Lucro da Banca</span>
                      <span className={`text-xl font-black tabular-nums block mt-1 ${st.houseProfitKz >= 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                        {st.houseProfitKz.toLocaleString('pt-AO')} Kz
                      </span>
                      <span className="text-[10px] text-neutral-500 block mt-1">
                        Apostado − Prémios
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-950 border border-cyan-800/40">
                      <span className="text-[10px] text-cyan-300 uppercase font-bold block">RTP Real Observado</span>
                      <span className="text-2xl font-black text-cyan-300 tabular-nums block mt-1">
                        {st.rtpPercent.toFixed(1)}%
                      </span>
                      <span className="text-[10px] text-neutral-500 block mt-1">
                        Teórico: {(100 - jetDraft.houseEdgePercent).toFixed(1)}%
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-950 border border-red-800/40">
                      <span className="text-[10px] text-red-300 uppercase font-bold block">Margem Observada</span>
                      <span className="text-2xl font-black text-red-400 tabular-nums block mt-1">
                        {houseMargin.toFixed(1)}%
                      </span>
                      <span className="text-[10px] text-neutral-500 block mt-1">
                        Alvo: {jetDraft.houseEdgePercent}%
                      </span>
                    </div>
                  </div>

                  {/* Biggest Wins Table */}
                  <div className="pt-2 space-y-2">
                    <h3 className="text-sm font-black text-white">Maiores Vitórias no Palanca Jet</h3>
                    {st.biggestWins.length === 0 ? (
                      <p className="text-xs text-neutral-500 py-3">
                        Ainda não existem vitórias reais registadas no Palanca Jet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-neutral-900 text-neutral-400 border-b border-neutral-800 uppercase text-[10px]">
                            <tr>
                              <th className="p-3">Ronda</th>
                              <th className="p-3">Jogador</th>
                              <th className="p-3">Aposta</th>
                              <th className="p-3">Multiplicador</th>
                              <th className="p-3">Ganho</th>
                              <th className="p-3">Data</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-800/80">
                            {st.biggestWins.map((win) => (
                              <tr key={win.id} className="hover:bg-neutral-900/50">
                                <td className="p-3 font-mono font-bold text-yellow-400">#{win.roundNumber}</td>
                                <td className="p-3 font-bold text-white">{win.maskedName}</td>
                                <td className="p-3 font-mono tabular-nums text-neutral-300">
                                  {win.amount.toLocaleString('pt-AO')} Kz
                                </td>
                                <td className="p-3 font-mono font-black text-cyan-300">
                                  {win.cashoutMultiplier.toFixed(2)}x
                                </td>
                                <td className="p-3 font-mono font-black text-emerald-400 tabular-nums">
                                  +{win.payout.toLocaleString('pt-AO')} Kz
                                </td>
                                <td className="p-3 text-neutral-400 whitespace-nowrap">{win.createdAt}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>

          {/* Palanca Jet Live Parameters Form */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingJetConfig) return;
              setJetConfigError(null);
              setJetSavedFeedback(false);

              const clampedEdge = Math.min(8, Math.max(4, Math.round(jetDraft.houseEdgePercent * 10) / 10));
              const nextJet = sanitizeJetConfig({
                ...jetDraft,
                houseEdgePercent: clampedEdge
              });
              const nextMinWithdraw = Math.max(100, Math.round(Number(minWithdrawKzDraft) || 500));

              setSavingJetConfig(true);
              const res = await updatePlatformConfig({
                minWithdrawKz: nextMinWithdraw,
                jetConfig: nextJet
              });
              setSavingJetConfig(false);
              if (!res.ok) {
                setJetConfigError(res.error || 'Erro ao guardar configurações do Palanca Jet.');
                return;
              }
              setJetDraft(nextJet);
              setMinWithdrawKzDraft(nextMinWithdraw);
              setJetSavedFeedback(true);
              setTimeout(() => setJetSavedFeedback(false), 4000);
            }}
            className="rounded-2xl p-6 bg-neutral-900 border border-neutral-800 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
              <div>
                <h3 className="text-lg font-black text-white">Configurações do Palanca Jet & Levantamento Mínimo</h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  As alterações são aplicadas nas próximas rondas e propagadas via WebSocket sem reinício do servidor.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingJetConfig}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-yellow-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-red-950 shrink-0 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingJetConfig ? 'A Guardar...' : 'Guardar Config. Palanca Jet'}</span>
              </button>
            </div>

            {jetConfigError && (
              <div className="p-3 rounded-xl bg-red-950/80 border border-red-500 text-red-200 text-xs font-bold">
                {jetConfigError}
              </div>
            )}

            {jetSavedFeedback && (
              <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500 text-emerald-200 text-xs flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Configuração do Palanca Jet, RTP e levantamento mínimo guardada em tempo real!</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">Estado do Jogo</label>
                <button
                  type="button"
                  onClick={() => setJetDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-black border transition-all ${
                    jetDraft.enabled
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                      : 'bg-red-950/70 border-red-500 text-red-300'
                  }`}
                >
                  {jetDraft.enabled ? 'ATIVO (Apostas Abertas)' : 'PAUSADO (Manutenção)'}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">Modo a Dinheiro Real</label>
                <button
                  type="button"
                  onClick={() =>
                    setJetDraft((prev) => ({ ...prev, realMoneyEnabled: !prev.realMoneyEnabled }))
                  }
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-black border transition-all ${
                    jetDraft.realMoneyEnabled
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300'
                      : 'bg-amber-950/70 border-amber-500 text-amber-300'
                  }`}
                >
                  {jetDraft.realMoneyEnabled ? 'ATIVO (Real + Demo)' : 'PAUSADO (Só Demo)'}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">
                  Margem da Casa (4% – 8%) · RTP {(100 - jetDraft.houseEdgePercent).toFixed(1)}%
                </label>
                <input
                  type="number"
                  min={4}
                  max={8}
                  step={0.5}
                  value={jetDraft.houseEdgePercent}
                  onChange={(e) =>
                    setJetDraft((prev) => ({
                      ...prev,
                      houseEdgePercent: Math.min(8, Math.max(4, Number(e.target.value) || 5))
                    }))
                  }
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-yellow-400 focus:outline-none focus:border-yellow-500"
                />
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">
                  Levantamento Mínimo (Kz)
                </label>
                <input
                  type="number"
                  min={100}
                  max={1000000}
                  step={100}
                  value={minWithdrawKzDraft}
                  onChange={(e) =>
                    setMinWithdrawKzDraft(Math.max(100, Math.round(Number(e.target.value) || 500)))
                  }
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-emerald-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">Aposta Mínima (Kz)</label>
                <input
                  type="number"
                  min={50}
                  max={100000}
                  step={50}
                  value={jetDraft.minBetKz}
                  onChange={(e) =>
                    setJetDraft((prev) => ({
                      ...prev,
                      minBetKz: Math.max(50, Math.round(Number(e.target.value) || 100))
                    }))
                  }
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-yellow-500"
                />
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">Aposta Máxima (Kz)</label>
                <input
                  type="number"
                  min={100}
                  max={5000000}
                  step={500}
                  value={jetDraft.maxBetKz}
                  onChange={(e) =>
                    setJetDraft((prev) => ({
                      ...prev,
                      maxBetKz: Math.max(100, Math.round(Number(e.target.value) || 50000))
                    }))
                  }
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-white focus:outline-none focus:border-yellow-500"
                />
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">Ganho Máximo / Aposta (Kz)</label>
                <input
                  type="number"
                  min={1000}
                  max={50000000}
                  step={5000}
                  value={jetDraft.maxWinKz}
                  onChange={(e) =>
                    setJetDraft((prev) => ({
                      ...prev,
                      maxWinKz: Math.max(1000, Math.round(Number(e.target.value) || 500000))
                    }))
                  }
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-amber-300 focus:outline-none focus:border-yellow-500"
                />
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
                <label className="text-xs font-bold text-neutral-300 block">Tempo de Apostas (seg)</label>
                <input
                  type="number"
                  min={4}
                  max={30}
                  step={1}
                  value={jetDraft.bettingDurationSec}
                  onChange={(e) =>
                    setJetDraft((prev) => ({
                      ...prev,
                      bettingDurationSec: Math.min(30, Math.max(4, Math.round(Number(e.target.value) || 8)))
                    }))
                  }
                  className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-cyan-300 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setJetDraft(DEFAULT_JET_CONFIG);
                  setMinWithdrawKzDraft(500);
                }}
                className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Padrão (5% Margem)</span>
              </button>
              <button
                type="submit"
                disabled={savingJetConfig}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-red-500 to-yellow-500 hover:brightness-110 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl shadow-red-950 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingJetConfig ? 'A Guardar...' : 'Guardar Config. Palanca Jet'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PROOF VIEW MODAL */}
      {selectedProofTx && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="text-base font-bold text-white">Comprovativo de Depósito</h3>
              <button
                onClick={() => setSelectedProofTx(null)}
                className="text-neutral-400 hover:text-white font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-neutral-700 max-h-72">
              <img
                src={selectedProofTx.proofUrl}
                alt="Comprovativo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="text-xs space-y-1 bg-neutral-950 p-3 rounded-xl border border-neutral-800">
              <p><b>Jogador:</b> {selectedProofTx.userName}</p>
              <p><b>Valor:</b> {selectedProofTx.amount.toLocaleString('pt-AO')} {selectedProofTx.currency}</p>
              <p><b>Referência:</b> {selectedProofTx.reference}</p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={async () => {
                  const res = await adminApproveDeposit(selectedProofTx.id);
                  if (!res.ok) {
                    setAdminActionError(res.error || 'Erro ao aprovar comprovativo.');
                    return;
                  }
                  setSelectedProofTx(null);
                }}
                className="flex-1 py-2.5 bg-emerald-600 text-white font-bold text-xs rounded-xl hover:bg-emerald-500"
              >
                Aprovar Agora
              </button>
              <button
                onClick={() => setSelectedProofTx(null)}
                className="py-2.5 px-4 bg-neutral-800 text-neutral-300 font-bold text-xs rounded-xl hover:bg-neutral-700"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BONUS CONFIRMATION MODAL */}
      {bonusConfirmOpen && selectedBonusPlayer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-neutral-900 border-2 border-yellow-500/60 rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-yellow-500/20 border border-yellow-500/40 flex items-center justify-center text-yellow-400 shrink-0">
                <Gift className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Confirmar Bónus</h3>
                <p className="text-xs text-neutral-300 mt-0.5">
                  Conceder <b className="text-yellow-400">{bonusAmount.toLocaleString('pt-AO')} {bonusCurrency === 'KZ' ? 'Kz' : 'USDT'}</b> a{' '}
                  <b className="text-white">{selectedBonusPlayer.name}</b>?
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs space-y-1 text-neutral-300">
              <p><b>Jogador:</b> {selectedBonusPlayer.name} ({selectedBonusPlayer.phone})</p>
              <p><b>Valor a creditar:</b> +{bonusAmount.toLocaleString('pt-AO')} {bonusCurrency === 'KZ' ? 'Kz' : 'USDT'}</p>
              {bonusReason.trim() && <p><b>Motivo:</b> {bonusReason.trim()}</p>}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={busyActionId === 'grant_bonus'}
                onClick={() => setBonusConfirmOpen(false)}
                className="flex-1 py-2.5 bg-neutral-800 text-neutral-300 font-bold text-xs rounded-xl hover:bg-neutral-700 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyActionId === 'grant_bonus'}
                onClick={async () => {
                  if (busyActionId === 'grant_bonus') return;
                  setBusyActionId('grant_bonus');
                  setBonusErrorMsg(null);
                  const res = await adminGrantBonus({
                    userId: selectedBonusPlayer.id,
                    currency: bonusCurrency,
                    amount: bonusAmount,
                    reason: bonusReason.trim() || undefined
                  });
                  setBusyActionId(null);
                  setBonusConfirmOpen(false);
                  if (!res.ok) {
                    setBonusErrorMsg(res.error || 'Não foi possível conceder o bónus.');
                    return;
                  }
                  setBonusSuccessMsg(
                    `Bónus de ${bonusAmount.toLocaleString('pt-AO')} ${bonusCurrency === 'KZ' ? 'Kz' : 'USDT'} concedido a ${selectedBonusPlayer.name}!`
                  );
                  setBonusReason('');
                }}
                className="flex-1 py-2.5 bg-gradient-to-r from-red-600 to-yellow-500 text-white font-black text-xs rounded-xl hover:brightness-110 disabled:opacity-50"
              >
                {busyActionId === 'grant_bonus' ? 'A conceder...' : 'Confirmar Crédito'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Enviar / Gerir Botão de Saque por Jogador */}
      {withdrawTargetPlayer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-emerald-500/50 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/50 flex items-center justify-center">
                  <Banknote className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h4 className="font-black text-white text-base">Enviar Saque para Jogador</h4>
                  <p className="text-xs text-neutral-400">
                    O botão &ldquo;Sacar Valor&rdquo; só aparece para o jogador se for enviado aqui.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawTargetPlayer(null)}
                className="text-neutral-400 hover:text-white text-sm font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs space-y-1.5 text-neutral-300">
              <div className="flex items-center justify-between">
                <span>
                  <b>Jogador:</b> {withdrawTargetPlayer.name}
                  {withdrawTargetPlayer.phone ? ` (${withdrawTargetPlayer.phone})` : ''}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black ${
                    withdrawTargetPlayer.withdrawEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                      : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {withdrawTargetPlayer.withdrawEnabled ? 'Saque Ativo' : 'Oculto'}
                </span>
              </div>
              <p>
                <b>Saldo Real Atual:</b>{' '}
                <span className="text-white font-bold tabular-nums">
                  {withdrawTargetPlayer.kzBalance.toLocaleString('pt-AO')} Kz
                </span>{' '}
                ·{' '}
                <span className="text-emerald-400 font-bold tabular-nums">
                  {withdrawTargetPlayer.usdtBalance.toLocaleString('pt-AO')} USDT
                </span>
              </p>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWithdrawSendWithCredit(false)}
                  className={`py-2 px-3 rounded-xl text-xs font-black border text-left transition-all ${
                    !withdrawSendWithCredit
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <span className="block">Liberar Saldo Atual</span>
                  <span className="text-[10px] font-medium opacity-80">Mostra botão de saque</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawSendWithCredit(true)}
                  className={`py-2 px-3 rounded-xl text-xs font-black border text-left transition-all ${
                    withdrawSendWithCredit
                      ? 'bg-yellow-500/20 border-yellow-400 text-yellow-200'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                  }`}
                >
                  <span className="block">Enviar Valor + Saque</span>
                  <span className="text-[10px] font-medium opacity-80">Credita &amp; libera saque</span>
                </button>
              </div>

              {withdrawSendWithCredit && (
                <div className="p-3 rounded-xl bg-neutral-950 border border-yellow-500/30 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                        Moeda
                      </label>
                      <select
                        value={withdrawSendCurrency}
                        onChange={(e) => {
                          const nextCur = e.target.value as Currency;
                          setWithdrawSendCurrency(nextCur);
                          setWithdrawSendAmount(nextCur === 'KZ' ? 5000 : 10);
                        }}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-2 text-xs text-white font-bold focus:outline-none focus:border-yellow-500"
                      >
                        <option value="KZ">Kwanza (KZ)</option>
                        <option value="USDT">USDT</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                        Valor a Enviar
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={withdrawSendCurrency === 'KZ' ? 500 : 1}
                        value={withdrawSendAmount}
                        onChange={(e) => setWithdrawSendAmount(Math.max(0, Number(e.target.value)))}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-2 text-xs text-white font-bold tabular-nums focus:outline-none focus:border-yellow-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-neutral-400 uppercase block mb-1">
                      Mensagem / Motivo (opcional)
                    </label>
                    <input
                      type="text"
                      value={withdrawSendReason}
                      onChange={(e) => setWithdrawSendReason(e.target.value)}
                      placeholder="Ex: Prémio liberado para saque bancário"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-2 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-yellow-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {withdrawModalFeedback && (
              <div
                className={`p-2.5 rounded-xl border text-xs font-bold ${
                  withdrawModalFeedback.type === 'ok'
                    ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
                    : 'bg-red-950/70 border-red-500/60 text-red-300'
                }`}
              >
                {withdrawModalFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              {withdrawTargetPlayer.withdrawEnabled && (
                <button
                  type="button"
                  disabled={busyActionId === `withdraw_access_${withdrawTargetPlayer.id}`}
                  onClick={async () => {
                    setWithdrawModalFeedback(null);
                    setBusyActionId(`withdraw_access_${withdrawTargetPlayer.id}`);
                    const res = await adminSendWithdrawToPlayer({
                      userId: withdrawTargetPlayer.id,
                      enabled: false
                    });
                    setBusyActionId(null);
                    if (!res.ok) {
                      setWithdrawModalFeedback({ type: 'err', text: res.error || 'Erro ao ocultar saque.' });
                      return;
                    }
                    setWithdrawTargetPlayer((prev) => (prev ? { ...prev, withdrawEnabled: false } : null));
                    setWithdrawModalFeedback({
                      type: 'ok',
                      text: `Botão de Saque removido da tela de ${withdrawTargetPlayer.name}.`
                    });
                  }}
                  className="px-3 py-2.5 bg-red-900/60 hover:bg-red-800 text-red-200 border border-red-700 font-bold text-xs rounded-xl disabled:opacity-50"
                >
                  Ocultar Saque
                </button>
              )}

              <button
                type="button"
                disabled={busyActionId === `withdraw_access_${withdrawTargetPlayer.id}`}
                onClick={() => setWithdrawTargetPlayer(null)}
                className="flex-1 py-2.5 bg-neutral-800 text-neutral-300 font-bold text-xs rounded-xl hover:bg-neutral-700 disabled:opacity-50"
              >
                Fechar
              </button>

              <button
                type="button"
                disabled={
                  busyActionId === `withdraw_access_${withdrawTargetPlayer.id}` ||
                  (withdrawSendWithCredit && (!Number.isFinite(withdrawSendAmount) || withdrawSendAmount <= 0))
                }
                onClick={async () => {
                  if (withdrawSendWithCredit && (!Number.isFinite(withdrawSendAmount) || withdrawSendAmount <= 0)) {
                    setWithdrawModalFeedback({ type: 'err', text: 'Indique um valor válido para enviar.' });
                    return;
                  }
                  setWithdrawModalFeedback(null);
                  setBusyActionId(`withdraw_access_${withdrawTargetPlayer.id}`);
                  const res = await adminSendWithdrawToPlayer({
                    userId: withdrawTargetPlayer.id,
                    enabled: true,
                    amount: withdrawSendWithCredit ? withdrawSendAmount : undefined,
                    currency: withdrawSendWithCredit ? withdrawSendCurrency : undefined,
                    reason: withdrawSendReason.trim() || undefined
                  });
                  setBusyActionId(null);
                  if (!res.ok) {
                    setWithdrawModalFeedback({ type: 'err', text: res.error || 'Não foi possível enviar o saque.' });
                    return;
                  }
                  setWithdrawTargetPlayer((prev) =>
                    prev
                      ? {
                          ...prev,
                          withdrawEnabled: true,
                          kzBalance:
                            withdrawSendWithCredit && withdrawSendCurrency === 'KZ'
                              ? prev.kzBalance + withdrawSendAmount
                              : prev.kzBalance,
                          usdtBalance:
                            withdrawSendWithCredit && withdrawSendCurrency === 'USDT'
                              ? prev.usdtBalance + withdrawSendAmount
                              : prev.usdtBalance
                        }
                      : null
                  );
                  setWithdrawModalFeedback({
                    type: 'ok',
                    text: withdrawSendWithCredit
                      ? `Enviado ${withdrawSendAmount.toLocaleString('pt-AO')} ${withdrawSendCurrency === 'KZ' ? 'Kz' : 'USDT'} e botão de Saque liberado para ${withdrawTargetPlayer.name}!`
                      : `Botão de Saque enviado e ativo na tela de ${withdrawTargetPlayer.name}!`
                  });
                }}
                className="flex-1 py-2.5 bg-gradient-to-r from-emerald-500 to-yellow-500 text-black font-black text-xs rounded-xl hover:brightness-110 disabled:opacity-50"
              >
                {busyActionId === `withdraw_access_${withdrawTargetPlayer.id}`
                  ? 'A enviar...'
                  : withdrawSendWithCredit
                    ? 'Enviar Valor & Saque'
                    : 'Enviar Botão de Saque'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
