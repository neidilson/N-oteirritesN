/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { Shield, Sparkles, Check, X, Award, Zap, User as UserIcon } from 'lucide-react';

export const AdminItemsTab: React.FC = () => {
  const { adminOverview, refreshAdminOverview, adminApproveItemRequest, adminGrantCollectibleItem } = useGame();
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!adminOverview) return null;

  const catalog = adminOverview.collectibleItems || [];
  const players = adminOverview.players || [];

  // Find all pending item unlock requests across players
  const pendingRequests: { userId: string; userName: string; itemId: string; itemName: string; acquiredAt: string }[] = [];
  players.forEach((p) => {
    const fullUser = adminOverview.players.find((u) => u.id === p.id);
    // @ts-ignore
    const inv = p.inventory || [];
    inv.forEach((rec: any) => {
      if (rec.status === 'PENDING_APPROVAL') {
        const item = catalog.find((i) => i.id === rec.itemId);
        pendingRequests.push({
          userId: p.id,
          userName: p.name,
          itemId: rec.itemId,
          itemName: item?.name || rec.itemId,
          acquiredAt: rec.acquiredAt
        });
      }
    });
  });

  const handleApproval = async (userId: string, itemId: string, approve: boolean) => {
    setFeedback(null);
    const res = await adminApproveItemRequest(userId, itemId, approve);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Erro ao processar pedido.' });
      return;
    }
    setFeedback({ type: 'ok', text: approve ? 'Item aprovado e atribuído ao jogador!' : 'Pedido rejeitado.' });
    await refreshAdminOverview();
  };

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!selectedPlayerId || !selectedItemId) {
      setFeedback({ type: 'err', text: 'Selecione um jogador e um item.' });
      return;
    }
    const res = await adminGrantCollectibleItem(selectedPlayerId, selectedItemId);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Erro ao atribuir item.' });
      return;
    }
    setFeedback({ type: 'ok', text: 'Item atribuído manualmente com sucesso!' });
    setSelectedItemId('');
    await refreshAdminOverview();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <div>
          <h3 className="text-lg font-black text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-yellow-400" />
            Gestão de Itens Colecionáveis & Aprovações (RPG)
          </h3>
          <p className="text-xs text-neutral-400">
            Aprove pedidos pendentes de itens épicos/lendários/míticos ou atribua itens diretamente aos jogadores.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
              : 'bg-red-950/70 border-red-500/60 text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Pending Approval Requests */}
      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-4">
        <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
          <span>⏳ Pedidos Pendentes de Aprovação ({pendingRequests.length})</span>
        </h4>

        {pendingRequests.length === 0 ? (
          <p className="text-xs text-neutral-500 py-4 text-center">
            Nenhum pedido de item pendente de aprovação neste momento.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingRequests.map((req, idx) => (
              <div
                key={`${req.userId}_${req.itemId}_${idx}`}
                className="p-4 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="font-black text-white text-sm flex items-center gap-2">
                    <UserIcon className="w-4 h-4 text-yellow-400" /> {req.userName}
                  </div>
                  <p className="text-xs text-neutral-300 mt-0.5">
                    Requer o item: <strong className="text-yellow-400">{req.itemName}</strong>
                  </p>
                  <span className="text-[10px] text-neutral-500">Solicitado em: {req.acquiredAt}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleApproval(req.userId, req.itemId, false)}
                    className="px-3 py-1.5 rounded-lg bg-red-950/80 hover:bg-red-900 text-red-300 font-bold text-xs border border-red-800 flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" /> Rejeitar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproval(req.userId, req.itemId, true)}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-md"
                  >
                    <Check className="w-3.5 h-3.5" /> Aprovar e Atribuir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manual Item Dispatch */}
      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-4">
        <h4 className="text-sm font-black text-white uppercase tracking-wider">
          🎁 Atribuição Manual de Item a Jogador
        </h4>

        <form onSubmit={handleManualGrant} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={selectedPlayerId}
            onChange={(e) => setSelectedPlayerId(e.target.value)}
            className="bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2.5 text-xs text-white font-bold focus:outline-none focus:border-yellow-500"
          >
            <option value="">Selecione o Jogador...</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.category})
              </option>
            ))}
          </select>

          <select
            value={selectedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
            className="bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2.5 text-xs text-white font-bold focus:outline-none focus:border-yellow-500"
          >
            <option value="">Selecione o Item Colecionável...</option>
            {catalog.map((i) => (
              <option key={i.id} value={i.id}>
                {i.iconSymbol} {i.name} ({i.rarity.toUpperCase()})
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="py-2.5 px-4 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-black font-black text-xs uppercase tracking-wider shadow-lg transition-all"
          >
            Atribuir Item Agora
          </button>
        </form>
      </div>

      {/* Item Catalog List */}
      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-4">
        <h4 className="text-sm font-black text-white uppercase tracking-wider">
          📚 Catálogo Oficial de Itens do Servidor ({catalog.length})
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[400px] overflow-y-auto pr-1">
          {catalog.map((item) => (
            <div key={item.id} className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg bg-neutral-950 border border-neutral-800 flex items-center justify-center text-2xl shrink-0">
                {item.iconSymbol}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-black text-white text-xs truncate">{item.name}</div>
                <div className="text-[10px] text-yellow-400 font-bold uppercase tracking-wider">
                  {item.rarity} · Força +{item.strength}
                </div>
                <div className="text-[10px] text-neutral-400">
                  Tema: {item.theme}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
