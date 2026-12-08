import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useGame } from '../context/GameContext';
import { Currency, AdminSmsMessage } from '../types';
import {
  MessageSquareText,
  Send,
  Gift,
  X,
  Minimize2,
  Megaphone,
  Sparkles,
  Users,
  Shield,
  CheckCheck,
  Banknote
} from 'lucide-react';

export const FloatingSmsBox: React.FC = () => {
  const {
    currentUser,
    isLoggedIn,
    isAdminUnlocked,
    adminOverview,
    onlineUsers,
    wsConnected,
    smsMessages,
    adminSmsMessages,
    unreadSmsCount,
    unreadAdminSmsCount,
    smsDrawerOpen,
    setSmsDrawerOpen,
    smsSelectedAdminPlayerId,
    setSmsSelectedAdminPlayerId,
    sendPlayerSms,
    markPlayerSmsRead,
    adminSendSms,
    adminAwardPrizeSms,
    adminMarkSmsRead,
    canQuickWithdraw,
    openWithdrawModal,
    adminSendWithdrawToPlayer
  } = useGame();

  const [panelMode, setPanelMode] = useState<'admin' | 'player'>('player');
  const [textInput, setTextInput] = useState('');
  const [sending, setSending] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  // Admin prize award mini-panel state inside floating box
  const [showPrizeForm, setShowPrizeForm] = useState(false);
  const [prizeCurrency, setPrizeCurrency] = useState<Currency>('KZ');
  const [prizeAmount, setPrizeAmount] = useState<number>(2500);
  const [prizeReason, setPrizeReason] = useState('');
  const [awardingPrize, setAwardingPrize] = useState(false);

  // Floating preview toast when closed and a new unread SMS arrives
  const [previewSms, setPreviewSms] = useState<AdminSmsMessage | null>(null);
  const seenPreviewIdsRef = useRef<Set<string>>(new Set());
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isAdminUnlocked) {
      setPanelMode('admin');
    } else {
      setPanelMode('player');
    }
  }, [isAdminUnlocked]);

  // Show quick top-right preview card when a new unread admin message arrives while collapsed
  useEffect(() => {
    if (!isLoggedIn) {
      seenPreviewIdsRef.current.clear();
      setPreviewSms(null);
      return;
    }

    const latestUnread = [...smsMessages]
      .reverse()
      .find((m) => m.senderRole === 'admin' && !m.readByPlayer);

    if (latestUnread && !seenPreviewIdsRef.current.has(latestUnread.id)) {
      seenPreviewIdsRef.current.add(latestUnread.id);
      if (!smsDrawerOpen) {
        setPreviewSms(latestUnread);
      }
    }
  }, [isLoggedIn, smsMessages, smsDrawerOpen]);

  // Auto-mark player SMS as read when opened in player view
  useEffect(() => {
    if (smsDrawerOpen && panelMode === 'player' && unreadSmsCount > 0) {
      void markPlayerSmsRead();
    }
  }, [smsDrawerOpen, panelMode, unreadSmsCount, markPlayerSmsRead]);

  // Auto-mark admin SMS as read for selected player when opened in admin view
  useEffect(() => {
    if (
      smsDrawerOpen &&
      isAdminUnlocked &&
      panelMode === 'admin' &&
      smsSelectedAdminPlayerId &&
      smsSelectedAdminPlayerId !== '__ONLINE__' &&
      smsSelectedAdminPlayerId !== '__ALL__'
    ) {
      const hasUnread = adminSmsMessages.some(
        (m) => m.playerId === smsSelectedAdminPlayerId && m.senderRole === 'player' && !m.readByAdmin
      );
      if (hasUnread) {
        void adminMarkSmsRead(smsSelectedAdminPlayerId);
      }
    }
  }, [
    smsDrawerOpen,
    isAdminUnlocked,
    panelMode,
    smsSelectedAdminPlayerId,
    adminSmsMessages,
    adminMarkSmsRead
  ]);

  // Scroll to bottom when thread changes or drawer opens
  useEffect(() => {
    if (smsDrawerOpen) {
      const t = setTimeout(() => {
        scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return () => clearTimeout(t);
    }
  }, [smsDrawerOpen, smsMessages.length, adminSmsMessages.length, panelMode, smsSelectedAdminPlayerId]);

  const onlineUserIds = useMemo(() => new Set(onlineUsers.map((u) => u.userId)), [onlineUsers]);

  const adminPlayerOptions = useMemo(() => {
    const players = adminOverview?.players ?? [];
    const byId = new Map<
      string,
      {
        id: string;
        name: string;
        phone: string;
        kzBalance: number;
        usdtBalance: number;
        withdrawEnabled: boolean;
        unread: number;
        online: boolean;
      }
    >();

    for (const p of players) {
      byId.set(p.id, {
        id: p.id,
        name: p.name,
        phone: p.phone,
        kzBalance: p.kzBalance,
        usdtBalance: p.usdtBalance,
        withdrawEnabled: Boolean(p.withdrawEnabled),
        unread: 0,
        online: onlineUserIds.has(p.id)
      });
    }

    for (const ou of onlineUsers) {
      if (ou.isAdmin) continue;
      if (!byId.has(ou.userId)) {
        byId.set(ou.userId, {
          id: ou.userId,
          name: ou.name,
          phone: ou.phone || '',
          kzBalance: 0,
          usdtBalance: 0,
          withdrawEnabled: false,
          unread: 0,
          online: true
        });
      }
    }

    for (const m of adminSmsMessages) {
      if (!byId.has(m.playerId)) {
        byId.set(m.playerId, {
          id: m.playerId,
          name: m.playerName,
          phone: '',
          kzBalance: 0,
          usdtBalance: 0,
          withdrawEnabled: false,
          unread: 0,
          online: onlineUserIds.has(m.playerId)
        });
      }
      if (m.senderRole === 'player' && !m.readByAdmin) {
        const entry = byId.get(m.playerId)!;
        entry.unread += 1;
      }
    }

    return Array.from(byId.values()).sort((a, b) => {
      if (b.unread !== a.unread) return b.unread - a.unread;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [adminOverview?.players, onlineUsers, onlineUserIds, adminSmsMessages]);

  // Pick a default target in admin mode if unset
  const activeAdminTarget = useMemo(() => {
    if (smsSelectedAdminPlayerId) return smsSelectedAdminPlayerId;
    if (adminPlayerOptions.length > 0) return adminPlayerOptions[0].id;
    return '__ONLINE__';
  }, [smsSelectedAdminPlayerId, adminPlayerOptions]);

  const selectedPlayerInfo = useMemo(
    () => adminPlayerOptions.find((p) => p.id === activeAdminTarget) || null,
    [adminPlayerOptions, activeAdminTarget]
  );

  const activeThreadMessages = useMemo(() => {
    if (panelMode === 'player' || !isAdminUnlocked) {
      return smsMessages;
    }
    if (activeAdminTarget === '__ONLINE__' || activeAdminTarget === '__ALL__') {
      // Show recent broadcast SMS sent by Admin
      const seenBroadcastKey = new Set<string>();
      return adminSmsMessages
        .filter((m) => m.kind === 'broadcast')
        .filter((m) => {
          const key = `${m.text}|${m.createdAt}`;
          if (seenBroadcastKey.has(key)) return false;
          seenBroadcastKey.add(key);
          return true;
        })
        .slice(-25);
    }
    return adminSmsMessages.filter((m) => m.playerId === activeAdminTarget);
  }, [panelMode, isAdminUnlocked, smsMessages, adminSmsMessages, activeAdminTarget]);

  if (!isLoggedIn) return null;

  const totalBadge = isAdminUnlocked
    ? unreadAdminSmsCount + (panelMode === 'player' ? unreadSmsCount : 0)
    : unreadSmsCount;

  const handleSendSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const clean = textInput.trim();
    if (!clean) return;

    setFeedbackError(null);
    setFeedbackSuccess(null);
    setSending(true);

    const res =
      isAdminUnlocked && panelMode === 'admin'
        ? await adminSendSms({ playerId: activeAdminTarget, text: clean })
        : await sendPlayerSms(clean);

    setSending(false);
    if (!res.ok) {
      setFeedbackError(res.error || 'Não foi possível enviar a SMS.');
      return;
    }
    setTextInput('');
    if (isAdminUnlocked && panelMode === 'admin') {
      setFeedbackSuccess(
        activeAdminTarget === '__ONLINE__'
          ? 'SMS enviada para todos os jogadores online!'
          : activeAdminTarget === '__ALL__'
            ? 'SMS enviada para todos os jogadores!'
            : `SMS enviada para ${selectedPlayerInfo?.name || 'jogador'}.`
      );
      setTimeout(() => setFeedbackSuccess(null), 2500);
    }
  };

  const handleAwardPrize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (awardingPrize || !selectedPlayerInfo) return;
    if (!(prizeAmount > 0)) {
      setFeedbackError('Indique um valor de prémio válido.');
      return;
    }

    setFeedbackError(null);
    setFeedbackSuccess(null);
    setAwardingPrize(true);

    const res = await adminAwardPrizeSms({
      playerId: selectedPlayerInfo.id,
      currency: prizeCurrency,
      amount: prizeAmount,
      reason: prizeReason.trim() || undefined
    });

    setAwardingPrize(false);
    if (!res.ok) {
      setFeedbackError(res.error || 'Erro ao enviar prémio.');
      return;
    }

    setPrizeReason('');
    setShowPrizeForm(false);
    setFeedbackSuccess(
      `Prémio de ${prizeAmount.toLocaleString('pt-AO')} ${prizeCurrency === 'KZ' ? 'Kz' : 'USDT'} creditado a ${selectedPlayerInfo.name}!`
    );
    setTimeout(() => setFeedbackSuccess(null), 3500);
  };

  const latestMessageIsPrize = smsMessages.some(
    (m) => m.senderRole === 'admin' && !m.readByPlayer && m.kind === 'prize'
  );

  return (
    <div className="fixed bottom-4 right-3 sm:right-5 z-[75] flex flex-col items-end gap-2 max-w-[calc(100vw-1.5rem)]">
      {/* Collapsed Bottom-Right Floating Action Pills + Live Preview Above */}
      {!smsDrawerOpen && (
        <>
          {/* Compact floating live preview toast above pill when an unread Admin SMS arrives */}
          {previewSms && (
            <div className="w-[290px] sm:w-[320px] rounded-2xl bg-[#14161f]/95 backdrop-blur-md border border-yellow-500/70 p-3 shadow-2xl shadow-black/90 text-left">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {previewSms.kind === 'prize' ? (
                    <Gift className="w-4 h-4 text-yellow-400 shrink-0" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  )}
                  <span className="text-[11px] font-black text-yellow-300">
                    {previewSms.kind === 'prize'
                      ? 'Prémio do Administrador N!'
                      : previewSms.kind === 'broadcast'
                        ? 'Comunicado Admin N'
                        : 'Nova SMS do Admin N'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Fechar pré-visualização"
                  onClick={() => setPreviewSms(null)}
                  className="text-neutral-400 hover:text-white p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {previewSms.kind === 'prize' && previewSms.prizeAmount && (
                <p className="text-xs font-black text-emerald-400 mt-1">
                  +{previewSms.prizeAmount.toLocaleString('pt-AO')}{' '}
                  {previewSms.prizeCurrency === 'KZ' ? 'Kz' : 'USDT'}
                </p>
              )}
              <p className="text-[11px] text-neutral-200 mt-1 line-clamp-2 leading-snug">
                {previewSms.text}
              </p>
              <div className="flex items-center gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewSms(null);
                    setPanelMode('player');
                    setSmsDrawerOpen(true);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-gradient-to-r from-red-600 to-yellow-500 text-white text-[10px] font-black uppercase tracking-wider hover:brightness-110"
                >
                  Abrir & Responder
                </button>
                {previewSms.kind === 'prize' && canQuickWithdraw && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewSms(null);
                      openWithdrawModal({
                        currency: currentUser.withdrawAllowedCurrency || previewSms.prizeCurrency || 'KZ',
                        amount: Number(currentUser.withdrawAllowedAmount || previewSms.prizeAmount || 0),
                        fixedFromAdmin: true
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-black text-[10px] font-black uppercase tracking-wider hover:brightness-110 flex items-center gap-1 shrink-0"
                  >
                    <Banknote className="w-3 h-3" />
                    Sacar
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {canQuickWithdraw && (
              <button
                type="button"
                onClick={() =>
                  openWithdrawModal({
                    currency: currentUser.withdrawAllowedCurrency || 'KZ',
                    amount: Number(currentUser.withdrawAllowedAmount || 0),
                    fixedFromAdmin: true
                  })
                }
                className="flex items-center gap-2 pl-2.5 pr-3 py-1.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-yellow-500 text-black border border-emerald-300/80 shadow-xl shadow-black/80 hover:brightness-110 active:scale-95 transition-all"
                title="Sacar valor fixo liberado pelo administrador (válido por 24h)"
              >
                <div className="w-7 h-7 rounded-xl bg-black/20 flex items-center justify-center shrink-0">
                  <Banknote className="w-4 h-4 text-black" />
                </div>
                <div className="text-left leading-tight">
                  <span className="text-[11px] font-black tracking-tight block">Sacar Valor</span>
                  <span className="text-[10px] font-extrabold text-black/80 block tabular-nums">
                    {Number(currentUser.withdrawAllowedAmount || 0).toLocaleString('pt-AO')}{' '}
                    {(currentUser.withdrawAllowedCurrency || 'KZ') === 'KZ' ? 'Kz' : 'USDT'}
                  </span>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setPreviewSms(null);
                setSmsDrawerOpen(true);
              }}
              className={`group flex items-center gap-2 pl-2.5 pr-3 py-1.5 rounded-2xl border shadow-xl shadow-black/80 transition-all active:scale-95 ${
                totalBadge > 0
                  ? latestMessageIsPrize
                    ? 'bg-gradient-to-r from-amber-950/95 via-[#181510]/95 to-emerald-950/95 border-yellow-400 text-white animate-pulse'
                    : 'bg-[#171214]/95 border-red-500 text-white'
                  : 'bg-[#12141c]/90 hover:bg-[#191c27] border-yellow-500/40 hover:border-yellow-400 text-neutral-100'
              }`}
              title="Abrir Caixa de SMS do Administrador N"
            >
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                  latestMessageIsPrize
                    ? 'bg-yellow-500 text-black'
                    : 'bg-gradient-to-br from-red-600 to-yellow-500 text-white'
                }`}
              >
                {latestMessageIsPrize ? (
                  <Gift className="w-3.5 h-3.5" />
                ) : (
                  <MessageSquareText className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="text-left leading-tight">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-black tracking-tight text-white">
                    {isAdminUnlocked ? 'SMS' : 'SMS Admin'}
                  </span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-amber-400'}`}
                    title={wsConnected ? 'Ligação em tempo real ativa' : 'A reconectar...'}
                  />
                </div>
                <span className="text-[9px] text-neutral-400 block">
                  {totalBadge > 0
                    ? `${totalBadge} nova${totalBadge > 1 ? 's' : ''}`
                    : isAdminUnlocked
                      ? 'Enviar & Premiar'
                      : 'Chat Admin'}
                </span>
              </div>
              {totalBadge > 0 && (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center shadow">
                  {totalBadge > 99 ? '99+' : totalBadge}
                </span>
              )}
            </button>
          </div>
        </>
      )}

      {/* Expanded Floating SMS Box */}
      {smsDrawerOpen && (
        <div className="w-[calc(100vw-1.5rem)] sm:w-[390px] rounded-2xl bg-[#101219]/98 backdrop-blur-md border border-yellow-500/60 shadow-2xl shadow-black/95 flex flex-col overflow-hidden max-h-[70vh]">
          {/* Header */}
          <div className="px-3.5 py-2.5 bg-gradient-to-r from-red-950/90 via-[#18141a] to-amber-950/70 border-b border-neutral-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-red-600 to-yellow-500 flex items-center justify-center text-white shrink-0 shadow">
                <MessageSquareText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-white truncate">
                    Caixa SMS · Admin N
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${wsConnected ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  />
                </div>
                <span className="text-[10px] text-yellow-300/90 block truncate">
                  {isAdminUnlocked && panelMode === 'admin'
                    ? 'Modo Administrador · Conversar & Premiar'
                    : `Canal Direto · ${currentUser.name.split(' ')[0]}`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSmsDrawerOpen(false)}
              aria-label="Minimizar caixa SMS"
              className="p-1.5 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700/70"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Admin vs Player Mode Switcher when Admin is unlocked */}
          {isAdminUnlocked && (
            <div className="px-3 py-2 bg-neutral-950 border-b border-neutral-800 space-y-2 shrink-0">
              <div className="grid grid-cols-2 gap-1.5 bg-neutral-900 p-1 rounded-xl border border-neutral-800">
                <button
                  type="button"
                  onClick={() => setPanelMode('admin')}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-black flex items-center justify-center gap-1 transition-all ${
                    panelMode === 'admin'
                      ? 'bg-red-600 text-white shadow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Shield className="w-3 h-3" />
                  <span>Enviar / Premiar</span>
                  {unreadAdminSmsCount > 0 && (
                    <span className="px-1.5 rounded-full bg-yellow-400 text-black text-[9px] font-black">
                      {unreadAdminSmsCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPanelMode('player')}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-black flex items-center justify-center gap-1 transition-all ${
                    panelMode === 'player'
                      ? 'bg-yellow-500 text-black shadow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3 h-3" />
                  <span>Visão Jogador</span>
                  {unreadSmsCount > 0 && (
                    <span className="px-1.5 rounded-full bg-red-600 text-white text-[9px] font-black">
                      {unreadSmsCount}
                    </span>
                  )}
                </button>
              </div>

              {panelMode === 'admin' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <select
                      value={activeAdminTarget}
                      onChange={(e) => {
                        setSmsSelectedAdminPlayerId(e.target.value);
                        setFeedbackError(null);
                      }}
                      className="flex-1 bg-neutral-900 border border-neutral-700 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white focus:outline-none focus:border-yellow-500"
                    >
                      <option value="__ONLINE__">
                        📢 Todos Online ({onlineUsers.filter((u) => !u.isAdmin).length})
                      </option>
                      <option value="__ALL__">
                        📣 Todos Cadastrados ({adminPlayerOptions.length})
                      </option>
                      {adminPlayerOptions.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.online ? '🟢' : '⚪'} {p.name}
                          {p.unread > 0 ? ` (${p.unread} nova${p.unread > 1 ? 's' : ''})` : ''}
                        </option>
                      ))}
                    </select>

                    {selectedPlayerInfo && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            if (awardingPrize) return;
                            setFeedbackError(null);
                            setFeedbackSuccess(null);
                            setAwardingPrize(true);
                            const nextEnabled = !selectedPlayerInfo.withdrawEnabled;
                            const res = await adminSendWithdrawToPlayer({
                              userId: selectedPlayerInfo.id,
                              enabled: nextEnabled
                            });
                            setAwardingPrize(false);
                            if (!res.ok) {
                              setFeedbackError(res.error || 'Erro ao atualizar saque.');
                              return;
                            }
                            setFeedbackSuccess(
                              nextEnabled
                                ? `Botão de Saque enviado para ${selectedPlayerInfo.name}!`
                                : `Botão de Saque removido de ${selectedPlayerInfo.name}.`
                            );
                            setTimeout(() => setFeedbackSuccess(null), 3000);
                          }}
                          className={`px-2 py-1.5 rounded-xl text-[10px] font-black flex items-center gap-1 border transition-all ${
                            selectedPlayerInfo.withdrawEnabled
                              ? 'bg-emerald-500 text-black border-emerald-300'
                              : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border-emerald-500/50'
                          }`}
                          title={
                            selectedPlayerInfo.withdrawEnabled
                              ? 'Saque ativo para este jogador (clique para ocultar)'
                              : 'Enviar botão de Saque para este jogador'
                          }
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{selectedPlayerInfo.withdrawEnabled ? 'Saque Ativo' : 'Env. Saque'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPrizeForm((v) => !v)}
                          className={`px-2 py-1.5 rounded-xl text-[10px] font-black flex items-center gap-1 border transition-all ${
                            showPrizeForm
                              ? 'bg-yellow-500 text-black border-yellow-300'
                              : 'bg-amber-500/20 hover:bg-amber-500/30 text-yellow-300 border-yellow-500/50'
                          }`}
                          title="Premiar jogador com saldo real + SMS"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          <span>Premiar</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {selectedPlayerInfo && (
                    <div className="flex items-center justify-between text-[10px] text-neutral-400 px-1">
                      <span>
                        Saldo: <b className="text-white">{selectedPlayerInfo.kzBalance.toLocaleString('pt-AO')} Kz</b> ·{' '}
                        <b className="text-emerald-400">{selectedPlayerInfo.usdtBalance} USDT</b>
                      </span>
                      <span className={selectedPlayerInfo.online ? 'text-emerald-400 font-bold' : 'text-neutral-500'}>
                        {selectedPlayerInfo.online ? '● Online' : 'Offline'}
                      </span>
                    </div>
                  )}

                  {/* Inline Admin Prize Form */}
                  {showPrizeForm && selectedPlayerInfo && (
                    <form
                      onSubmit={handleAwardPrize}
                      className="p-2.5 rounded-xl bg-gradient-to-br from-amber-950/60 to-neutral-900 border border-yellow-500/50 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-yellow-300 uppercase tracking-wider flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5" />
                          Premiar {selectedPlayerInfo.name.split(' ')[0]}
                        </span>
                        <div className="flex gap-1">
                          {(['KZ', 'USDT'] as Currency[]).map((cur) => (
                            <button
                              key={cur}
                              type="button"
                              onClick={() => {
                                setPrizeCurrency(cur);
                                setPrizeAmount(cur === 'KZ' ? 2500 : 5);
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                prizeCurrency === cur
                                  ? 'bg-yellow-500 text-black'
                                  : 'bg-neutral-800 text-neutral-300'
                              }`}
                            >
                              {cur}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex gap-1 flex-wrap">
                        {(prizeCurrency === 'KZ' ? [1000, 2500, 5000, 10000] : [2, 5, 10, 25]).map(
                          (preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setPrizeAmount(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                prizeAmount === preset
                                  ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                                  : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                              }`}
                            >
                              {preset.toLocaleString('pt-AO')}
                            </button>
                          )
                        )}
                      </div>

                      <div className="grid grid-cols-5 gap-1.5">
                        <input
                          type="number"
                          min={1}
                          step={prizeCurrency === 'KZ' ? 100 : 0.5}
                          value={prizeAmount}
                          onChange={(e) => setPrizeAmount(Number(e.target.value) || 0)}
                          placeholder="Valor"
                          className="col-span-2 bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-yellow-300 focus:outline-none focus:border-yellow-500"
                        />
                        <input
                          type="text"
                          value={prizeReason}
                          onChange={(e) => setPrizeReason(e.target.value)}
                          placeholder="Motivo (opcional)"
                          className="col-span-3 bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none focus:border-yellow-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={awardingPrize}
                        className="w-full py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-yellow-500 text-black font-black text-[11px] uppercase tracking-wider hover:brightness-110 disabled:opacity-50"
                      >
                        {awardingPrize
                          ? 'A creditar...'
                          : `Creditar +${prizeAmount.toLocaleString('pt-AO')} ${prizeCurrency === 'KZ' ? 'Kz' : 'USDT'} & Enviar SMS`}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Feedback Banners */}
          {feedbackError && (
            <div className="px-3 py-1.5 bg-red-950/90 border-b border-red-600/60 text-[11px] font-bold text-red-200 shrink-0">
              {feedbackError}
            </div>
          )}
          {feedbackSuccess && (
            <div className="px-3 py-1.5 bg-emerald-950/90 border-b border-emerald-600/60 text-[11px] font-bold text-emerald-200 shrink-0">
              {feedbackSuccess}
            </div>
          )}

          {/* Messages Thread */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[210px] max-h-[340px] bg-[#0b0d12]">
            {activeThreadMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-yellow-400">
                  <MessageSquareText className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-neutral-200">
                  {isAdminUnlocked && panelMode === 'admin'
                    ? 'Sem SMS nesta conversa ainda'
                    : 'Caixa SMS do Administrador N'}
                </p>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  {isAdminUnlocked && panelMode === 'admin'
                    ? 'Envie uma SMS direta ou clique em "Premiar" para creditar saldo e notificar ao vivo.'
                    : 'Receba aqui avisos, mensagens diretas e prémios do Administrador. Pode responder em tempo real.'}
                </p>
              </div>
            ) : (
              activeThreadMessages.map((msg) => {
                const isOwnSide =
                  isAdminUnlocked && panelMode === 'admin'
                    ? msg.senderRole === 'admin'
                    : msg.senderRole === 'player';

                if (msg.kind === 'prize') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-xl p-3 bg-gradient-to-br from-amber-950/85 via-neutral-900 to-emerald-950/75 border border-yellow-500/70 shadow-lg space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider text-yellow-300 flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5 text-yellow-400" />
                          Prémio Admin N
                        </span>
                        <span className="text-[9px] text-neutral-400">{msg.createdAt}</span>
                      </div>
                      {msg.prizeAmount && (
                        <div className="text-sm font-black text-emerald-400 tabular-nums">
                          +{msg.prizeAmount.toLocaleString('pt-AO')}{' '}
                          {msg.prizeCurrency === 'KZ' ? 'Kz' : 'USDT'}
                        </div>
                      )}
                      <p className="text-[11px] text-neutral-100 leading-snug">{msg.text}</p>
                      {!(isAdminUnlocked && panelMode === 'admin') && canQuickWithdraw && (
                        <button
                          type="button"
                          onClick={() => {
                            setSmsDrawerOpen(false);
                            openWithdrawModal({
                              currency: currentUser.withdrawAllowedCurrency || msg.prizeCurrency || 'KZ',
                              amount: Number(currentUser.withdrawAllowedAmount || msg.prizeAmount || 0),
                              fixedFromAdmin: true
                            });
                          }}
                          className="mt-1.5 w-full py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-yellow-500 text-black font-black text-[10px] uppercase tracking-wider hover:brightness-110 flex items-center justify-center gap-1"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>
                            Sacar {Number(currentUser.withdrawAllowedAmount || 0).toLocaleString('pt-AO')}{' '}
                            {(currentUser.withdrawAllowedCurrency || 'KZ') === 'KZ' ? 'Kz' : 'USDT'}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                }

                if (msg.kind === 'broadcast') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-xl p-2.5 bg-red-950/40 border border-red-500/40 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black text-red-300 flex items-center gap-1">
                          <Megaphone className="w-3 h-3" />
                          Comunicado · {msg.senderName}
                        </span>
                        <span className="text-[9px] text-neutral-400">{msg.createdAt}</span>
                      </div>
                      <p className="text-xs text-neutral-100 leading-snug">{msg.text}</p>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isOwnSide ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-snug shadow ${
                        isOwnSide
                          ? 'bg-gradient-to-br from-red-600 to-red-700 text-white rounded-br-sm'
                          : msg.senderRole === 'admin'
                            ? 'bg-neutral-900 border border-yellow-500/50 text-neutral-100 rounded-bl-sm'
                            : 'bg-neutral-800 border border-neutral-700 text-neutral-100 rounded-bl-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span
                          className={`text-[9px] font-black uppercase ${
                            isOwnSide
                              ? 'text-red-100/90'
                              : msg.senderRole === 'admin'
                                ? 'text-yellow-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {isOwnSide ? 'Você' : msg.senderName}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      <div className="flex items-center justify-end gap-1 mt-1">
                        <span className="text-[9px] opacity-75">{msg.createdAt}</span>
                        {isOwnSide && <CheckCheck className="w-3 h-3 opacity-80" />}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Compose Input */}
          <form
            onSubmit={handleSendSms}
            className="p-2.5 bg-neutral-950 border-t border-neutral-800 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              maxLength={600}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                isAdminUnlocked && panelMode === 'admin'
                  ? activeAdminTarget === '__ONLINE__'
                    ? 'Enviar SMS para todos online...'
                    : activeAdminTarget === '__ALL__'
                      ? 'Enviar SMS para todos...'
                      : `Escrever SMS para ${selectedPlayerInfo?.name.split(' ')[0] || 'jogador'}...`
                  : 'Responder ao Administrador N...'
              }
              className="flex-1 bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-yellow-500"
            />
            <button
              type="submit"
              disabled={sending || !textInput.trim()}
              aria-label="Enviar SMS"
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-red-600 to-yellow-500 text-white font-black text-xs hover:brightness-110 disabled:opacity-40 flex items-center gap-1 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
