/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { ItemCategory, ItemRarity, BoardThemeId, CollectibleItem } from '../types';
import { Shield, Sparkles, Lock, Unlock, CheckCircle, Award, Zap, Palette } from 'lucide-react';
import { AvatarEditorModal } from './AvatarEditorModal';

const CATEGORY_LABELS: Record<ItemCategory, { label: string; icon: string }> = {
  cabeca: { label: 'Cabeça / Capacete', icon: '👑' },
  roupa: { label: 'Roupa / Armadura', icon: '🛡️' },
  calcado: { label: 'Calçado', icon: '👟' },
  arma: { label: 'Arma / Espada', icon: '🗡️' },
  costas: { label: 'Costas / Capa', icon: '🦾' },
  acessorio: { label: 'Acessório', icon: '✨' },
  dado: { label: 'Dado Equipado', icon: '🎲' },
  dinheiro: { label: 'Item de Dinheiro', icon: '💰' }
};

const RARITY_COLORS: Record<ItemRarity, { bg: string; text: string; border: string }> = {
  comum: { bg: 'bg-neutral-800/80', text: 'text-neutral-300', border: 'border-neutral-600' },
  raro: { bg: 'bg-blue-950/80', text: 'text-blue-400', border: 'border-blue-600' },
  epico: { bg: 'bg-purple-950/80', text: 'text-purple-400', border: 'border-purple-600' },
  lendario: { bg: 'bg-amber-950/80', text: 'text-amber-400', border: 'border-amber-500' },
  mitico: { bg: 'bg-red-950/80', text: 'text-red-400', border: 'border-red-500 shadow-lg shadow-red-950' }
};

const THEME_LABELS: Record<BoardThemeId, string> = {
  classic: 'Clássico',
  kingdoms: 'Reinos Medievais',
  football: 'Futebol',
  future: 'Cyber Neon',
  gang: 'Bairro Gang',
  egyptian: 'Egípcio'
};

export const InventoryView: React.FC = () => {
  const { currentUser, collectibleCatalog, unlockCollectibleItem } = useGame();
  const [selectedCategory, setSelectedCategory] = useState<ItemCategory | 'all'>('all');
  const [selectedRarity, setSelectedRarity] = useState<ItemRarity | 'all'>('all');
  const [selectedTheme, setSelectedTheme] = useState<BoardThemeId | 'all'>('all');
  const [showAvatarEditor, setShowAvatarEditor] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ id: string; text: string } | null>(null);

  if (!currentUser) return null;

  const unlockedMap = new Map<string, 'UNLOCKED' | 'PENDING_APPROVAL'>();
  (currentUser.inventory || []).forEach((item) => {
    unlockedMap.set(item.itemId, item.status);
  });

  const filteredItems = collectibleCatalog.filter((item) => {
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    if (selectedRarity !== 'all' && item.rarity !== selectedRarity) return false;
    if (selectedTheme !== 'all' && item.theme !== selectedTheme) return false;
    return true;
  });

  const handleUnlockRequest = async (item: CollectibleItem) => {
    const res = await unlockCollectibleItem(item.id);
    if (!res.ok) {
      setActionFeedback({ id: item.id, text: res.error || 'Erro ao desbloquear item.' });
      return;
    }
    setActionFeedback({ id: item.id, text: 'Pedido enviado com sucesso!' });
  };

  // Compute total strength & bonus
  let totalStrength = 100;
  let totalBonus = 0;
  Object.values(currentUser.equippedItems || {}).forEach((itemId) => {
    if (!itemId) return;
    const item = collectibleCatalog.find((i) => i.id === itemId);
    if (item) {
      totalStrength += item.strength;
      totalBonus += item.prizeBonusPercent;
    }
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl p-6 sm:p-8 bg-gradient-to-r from-[#17181f] via-[#1a1219] to-[#121318] border border-yellow-500/30 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-yellow-400" />
            <h1 className="text-xl sm:text-2xl font-black text-white">
              Inventário RPG & Coleção de Itens (NPC)
            </h1>
          </div>
          <p className="text-xs text-neutral-300 max-w-2xl">
            Colecione espadas, armaduras, dados lendários e itens de dinheiro. Equipe o seu avatar NPC de corpo inteiro e aumente a sua Força N e bónus de prémio nas partidas!
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAvatarEditor(true)}
          className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl hover:brightness-110 active:scale-95 transition-all shrink-0"
        >
          <Palette className="w-4 h-4" />
          Abrir Editor de Avatar NPC
        </button>
      </div>

      {/* Stats Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-yellow-500/20 text-yellow-400 flex items-center justify-center font-bold">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-neutral-400">Força N Total</span>
            <span className="text-xl font-black text-white block tabular-nums">{totalStrength}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-neutral-400">Bónus de Prémio</span>
            <span className="text-xl font-black text-emerald-400 block tabular-nums">+{totalBonus.toFixed(1)}%</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-neutral-400">Itens Desbloqueados</span>
            <span className="text-xl font-black text-white block tabular-nums">
              {unlockedMap.size} / {collectibleCatalog.length}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold text-neutral-400">Categoria Atual</span>
            <span className="text-xl font-black text-yellow-400 block">{currentUser.category}</span>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="p-4 rounded-2xl bg-neutral-900 border border-neutral-800 flex flex-wrap items-center gap-3">
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value as ItemCategory | 'all')}
          className="bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none focus:border-yellow-500"
        >
          <option value="all">Todas as Categorias</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.icon} {v.label}
            </option>
          ))}
        </select>

        <select
          value={selectedRarity}
          onChange={(e) => setSelectedRarity(e.target.value as ItemRarity | 'all')}
          className="bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none focus:border-yellow-500"
        >
          <option value="all">Todas as Raridades</option>
          <option value="comum">Comum</option>
          <option value="raro">Raro</option>
          <option value="epico">Épico</option>
          <option value="lendario">Lendário</option>
          <option value="mitico">Mítico</option>
        </select>

        <select
          value={selectedTheme}
          onChange={(e) => setSelectedTheme(e.target.value as BoardThemeId | 'all')}
          className="bg-neutral-950 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none focus:border-yellow-500"
        >
          <option value="all">Todos os Temas</option>
          {Object.entries(THEME_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {/* Items Catalog Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {filteredItems.map((item) => {
          const status = unlockedMap.get(item.id);
          const isUnlocked = status === 'UNLOCKED' || item.unlockType === 'default';
          const isPending = status === 'PENDING_APPROVAL';
          const rarityStyle = RARITY_COLORS[item.rarity] || RARITY_COLORS.comum;

          return (
            <div
              key={item.id}
              className={`rounded-2xl border ${rarityStyle.border} bg-neutral-900/90 p-4 flex flex-col justify-between space-y-4 shadow-xl relative overflow-hidden`}
            >
              {/* Top badge */}
              <div className="flex items-center justify-between">
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border ${rarityStyle.bg} ${rarityStyle.text} ${rarityStyle.border}`}
                >
                  {item.rarity}
                </span>
                <span className="text-[10px] font-bold text-neutral-400">
                  {THEME_LABELS[item.theme]}
                </span>
              </div>

              {/* Icon & Name */}
              <div className="text-center space-y-2 py-2">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-center text-4xl shadow-inner">
                  {item.iconSymbol}
                </div>
                <h3 className="text-sm font-black text-white">{item.name}</h3>
              </div>

              {/* Attributes breakdown */}
              <div className="bg-neutral-950/80 rounded-xl p-2.5 border border-neutral-800 space-y-1 text-[11px]">
                <div className="flex justify-between font-bold">
                  <span className="text-neutral-400">Força N:</span>
                  <span className="text-yellow-400">+{item.strength}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span className="text-neutral-400">Bónus Prémio:</span>
                  <span className="text-emerald-400">+{item.prizeBonusPercent}%</span>
                </div>
              </div>

              {/* Unlock Action */}
              <div>
                {isUnlocked ? (
                  <div className="w-full py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5">
                    <CheckCircle className="w-4 h-4" /> Desbloqueado
                  </div>
                ) : isPending ? (
                  <div className="w-full py-2.5 rounded-xl bg-amber-950/60 border border-amber-500/50 text-amber-300 font-bold text-xs text-center">
                    Em Análise pelo Admin
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleUnlockRequest(item)}
                    className="w-full py-2.5 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md"
                  >
                    <Unlock className="w-4 h-4" /> Requerer Item
                  </button>
                )}

                {actionFeedback?.id === item.id && (
                  <p className="text-[10px] text-center text-yellow-400 mt-1 font-bold">
                    {actionFeedback.text}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <AvatarEditorModal isOpen={showAvatarEditor} onClose={() => setShowAvatarEditor(false)} />
    </div>
  );
};
