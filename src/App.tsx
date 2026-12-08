/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { Navbar } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { LudoBoard } from './components/LudoBoard';
import { RoomsView } from './components/RoomsView';
import { WalletView } from './components/WalletView';
import { RankingView } from './components/RankingView';
import { SupportView } from './components/SupportView';
import { AdminPanel } from './components/AdminPanel';
import { PalancaJetView } from './components/PalancaJetView';
import { InventoryView } from './components/InventoryView';
import { AuthView } from './components/AuthView';
import { FloatingSmsBox } from './components/FloatingSmsBox';
import { WithdrawModal } from './components/WithdrawModal';
import { AppNotification } from './types';
import { Gift, Bell, X, Wallet, Swords, Banknote } from 'lucide-react';

function MainLayout() {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    isLoggedIn,
    authLoading,
    notifications,
    markNotificationsRead,
    canQuickWithdraw,
    openWithdrawModal
  } = useGame();
  const [bannerQueue, setBannerQueue] = useState<AppNotification[]>([]);
  const shownIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isLoggedIn) {
      shownIdsRef.current.clear();
      setBannerQueue([]);
      return;
    }

    const newlyArrived = notifications.filter((n) => !n.read && !shownIdsRef.current.has(n.id));
    if (newlyArrived.length === 0) return;

    const newIds = newlyArrived.map((n) => n.id);
    newIds.forEach((id) => shownIdsRef.current.add(id));
    setBannerQueue((prev) => [...newlyArrived, ...prev].slice(0, 4));

    // Mark as read on the server once displayed to the player
    const markTimer = setTimeout(() => {
      void markNotificationsRead(newIds);
    }, 1500);

    return () => clearTimeout(markTimer);
  }, [isLoggedIn, notifications, markNotificationsRead]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0c0d10] text-neutral-100 flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#0a0a0f] border-2 border-yellow-500/80 shadow-lg shadow-red-950/60 mb-4 animate-pulse">
          <img
            src="/assets/aistudio/image_e1d79dfc.png"
            alt="N – Não Te Irrites"
            className="w-full h-full object-cover"
          />
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-yellow-400">
          A carregar a sua conta...
        </p>
      </div>
    );
  }

  if (!isLoggedIn) {
    return <AuthView />;
  }

  return (
    <div className="min-h-screen bg-[#0c0d10] text-neutral-100 flex flex-col font-sans selection:bg-red-600 selection:text-white">
      {/* Top Bar */}
      <Navbar />

      {/* Top-Right Floating Admin SMS & Prize Chat */}
      <FloatingSmsBox />

      {/* Quick Withdraw Modal (Bank Details + Confirmation) */}
      <WithdrawModal />

      {/* Unread / Live In-App Notifications Toast Stack */}
      {bannerQueue.length > 0 && (
        <div className="fixed bottom-20 right-3 sm:right-5 z-[80] max-w-sm w-[calc(100%-1.5rem)] space-y-2">
          {bannerQueue.map((notif) => (
            <div
              key={notif.id}
              className="rounded-2xl bg-[#14151c] border border-yellow-500/60 p-4 shadow-2xl shadow-black/80 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-3"
            >
              <div className="w-9 h-9 rounded-xl bg-yellow-500/20 border border-yellow-500/40 flex items-center justify-center text-yellow-400 shrink-0 mt-0.5">
                {notif.type === 'bonus' ? <Gift className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-black text-white">{notif.title}</span>
                  <button
                    type="button"
                    aria-label="Fechar notificação"
                    onClick={() => setBannerQueue((prev) => prev.filter((item) => item.id !== notif.id))}
                    className="text-neutral-400 hover:text-white p-0.5 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-neutral-300 mt-0.5 leading-snug">{notif.body}</p>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <span className="text-[10px] text-neutral-500">{notif.createdAt}</span>
                  {(notif.type === 'bonus' || notif.type === 'deposit' || notif.type === 'withdraw' || notif.type === 'system') && (
                    <div className="flex items-center gap-2.5">
                      {(notif.type === 'bonus' || (notif.type === 'deposit' && !notif.title.toLowerCase().includes('rejeitad'))) && canQuickWithdraw && (
                        <button
                          type="button"
                          onClick={() => {
                            setBannerQueue((prev) => prev.filter((item) => item.id !== notif.id));
                            openWithdrawModal({
                              currency: currentUser.withdrawAllowedCurrency || 'KZ',
                              amount: Number(currentUser.withdrawAllowedAmount || 0),
                              fixedFromAdmin: true
                            });
                          }}
                          className="text-[10px] font-black text-black bg-gradient-to-r from-emerald-400 to-yellow-400 px-2.5 py-1 rounded-lg hover:brightness-110 flex items-center gap-1"
                        >
                          <Banknote className="w-3 h-3" />
                          Sacar Valor ({Number(currentUser.withdrawAllowedAmount || 0).toLocaleString('pt-AO')}{' '}
                          {(currentUser.withdrawAllowedCurrency || 'KZ') === 'KZ' ? 'Kz' : 'USDT'})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('wallet');
                          setBannerQueue((prev) => prev.filter((item) => item.id !== notif.id));
                        }}
                        className="text-[10px] font-bold text-yellow-400 hover:text-yellow-300 flex items-center gap-1"
                      >
                        <Wallet className="w-3 h-3" />
                        Ver Carteira
                      </button>
                    </div>
                  )}
                  {notif.type === 'invite' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('rooms');
                        setBannerQueue((prev) => prev.filter((item) => item.id !== notif.id));
                      }}
                      className="text-[10px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
                    >
                      <Swords className="w-3 h-3" />
                      Ver Salas
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 pb-16">
        {activeTab === 'dashboard' && <DashboardView />}
        {activeTab === 'game' && <LudoBoard />}
        {activeTab === 'rooms' && <RoomsView />}
        {activeTab === 'jet' && <PalancaJetView />}
        {activeTab === 'inventory' && <InventoryView />}
        {activeTab === 'wallet' && <WalletView />}
        {activeTab === 'ranking' && <RankingView />}
        {activeTab === 'support' && <SupportView />}
        {activeTab === 'admin' && <AdminPanel />}
      </main>

      {/* Footer */}
      <footer className="border-t border-neutral-800/80 bg-neutral-950/90 py-8 px-4 text-xs text-neutral-500">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg overflow-hidden bg-[#0a0a0f] border border-yellow-500/40 shrink-0">
              <img
                src="/assets/aistudio/image_e1d79dfc.png"
                alt="N – Não Te Irrites"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <span className="font-bold text-white block">N – NÃO TE IRRITES</span>
              <span className="text-[11px] text-neutral-400">Plataforma Angolana de Jogos Multiplayer</span>
            </div>
          </div>

          <div className="text-center md:text-right text-[11px] text-neutral-400 space-y-1">
            <p className="flex items-center justify-center md:justify-end gap-1">
              <span>Desenvolvido com identidade 100% Angolana</span>
              <span className="text-red-500 font-bold">🇦🇴</span>
            </p>
            <p className="text-neutral-500 text-[10px]">
              Modo demonstrativo pré-regulatório · Banco Nacional de Angola (BNA) & ISJ · Termos e Jogo Responsável +18
            </p>
          </div>
        </div>
      </footer>

    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <MainLayout />
    </GameProvider>
  );
}
