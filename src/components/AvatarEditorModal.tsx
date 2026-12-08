/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { ItemCategory, CollectibleItem, AvatarEquipment, SavedLook } from '../types';
import { Shield, Sparkles, Check, X, Palette, Bookmark, RotateCcw, Award, Zap } from 'lucide-react';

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

const COLOR_PRESETS = [
  { name: 'Vermelho Real', hex: '#ef4444' },
  { name: 'Azul Cyber', hex: '#3b82f6' },
  { name: 'Verde Esmeralda', hex: '#10b981' },
  { name: 'Dourado Faraó', hex: '#f59e0b' },
  { name: 'Roxo Místico', hex: '#8b5cf6' },
  { name: 'Preto Sombrio', hex: '#1f2937' },
  { name: 'Rosa Neon', hex: '#ec4899' }
];

export const AvatarEditorModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose
}) => {
  const { currentUser, updateAvatarEquipment, collectibleCatalog } = useGame();
  const [activeTab, setActiveTab] = useState<'customize' | 'looks'>('customize');

  const [equipped, setEquipped] = useState<AvatarEquipment>(
    currentUser?.equippedItems || {
      cabeca: null,
      roupa: null,
      calcado: null,
      arma: null,
      costas: null,
      acessorio: null,
      dado: null,
      dinheiro: null
    }
  );
  const [clothingColor, setClothingColor] = useState<string>(
    currentUser?.clothingColor || '#ef4444'
  );
  const [lookName, setLookName] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!isOpen || !currentUser) return null;

  // Unlocked item IDs from inventory
  const unlockedIds = new Set([
    ...(currentUser.inventory?.filter((i) => i.status === 'UNLOCKED').map((i) => i.itemId) || [])
  ]);

  const ownedItems = collectibleCatalog.filter(
    (item) => unlockedIds.has(item.id) || item.unlockType === 'default'
  );

  // Compute stats preview
  let totalStrength = 100;
  let totalLuck = 10;
  let totalPrestige = 20;
  let totalWealth = 50;
  let totalBonus = 0;

  Object.values(equipped).forEach((itemId) => {
    if (!itemId) return;
    const item = collectibleCatalog.find((i) => i.id === itemId);
    if (item) {
      totalStrength += item.strength;
      totalLuck += item.visualLuck;
      totalPrestige += item.prestige;
      totalWealth += item.wealth;
      totalBonus += item.prizeBonusPercent;
    }
  });

  const handleEquip = (category: ItemCategory, itemId: string | null) => {
    setEquipped((prev) => ({ ...prev, [category]: itemId }));
    setFeedback(null);
  };

  const handleSave = async () => {
    setFeedback(null);
    const res = await updateAvatarEquipment({
      equippedItems: equipped,
      clothingColor,
      savedLooks: currentUser.savedLooks || []
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Erro ao guardar equipamento.' });
      return;
    }
    setFeedback({ type: 'ok', text: 'Avatar e equipamento atualizados com sucesso!' });
    setTimeout(() => {
      onClose();
    }, 900);
  };

  const handleSaveLook = async () => {
    if (!lookName.trim()) {
      setFeedback({ type: 'err', text: 'Atribua um nome ao visual.' });
      return;
    }
    const newLook: SavedLook = {
      id: `look_${Date.now()}`,
      name: lookName.trim(),
      equipped: { ...equipped },
      color: clothingColor
    };
    const updatedLooks = [...(currentUser.savedLooks || []), newLook];
    const res = await updateAvatarEquipment({
      equippedItems: equipped,
      clothingColor,
      savedLooks: updatedLooks
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Erro ao guardar look.' });
      return;
    }
    setLookName('');
    setFeedback({ type: 'ok', text: `Look "${newLook.name}" guardado com sucesso!` });
  };

  const handleApplyLook = (look: SavedLook) => {
    setEquipped({ ...look.equipped });
    setClothingColor(look.color);
    setFeedback({ type: 'ok', text: `Look "${look.name}" aplicado!` });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#12131a] border border-yellow-500/40 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
          <div>
            <h3 className="text-xl font-black text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-400" />
              Editor de Personagem & Avatar NPC
            </h3>
            <p className="text-xs text-neutral-400">
              Personalize o seu avatar de corpo inteiro, vista equipamentos lendários e aumente a sua Força N.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('customize')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              activeTab === 'customize'
                ? 'bg-yellow-500 text-black shadow-lg shadow-yellow-500/20'
                : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            🎨 Equipar & Cores
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('looks')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              activeTab === 'looks'
                ? 'bg-yellow-500 text-black shadow-lg shadow-yellow-500/20'
                : 'bg-neutral-900 text-neutral-300 hover:bg-neutral-800'
            }`}
          >
            💾 Meus Looks Guardados ({currentUser.savedLooks?.length || 0})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Left Column: Big NPC Avatar Preview & Stats */}
          <div className="md:col-span-5 bg-neutral-950/80 border border-neutral-800 rounded-2xl p-5 flex flex-col items-center justify-between space-y-5">
            <div className="text-center">
              <span className="text-[10px] font-black uppercase tracking-widest text-yellow-400">
                {currentUser.category} · Força N: {totalStrength}
              </span>
              <h4 className="text-base font-black text-white mt-0.5">{currentUser.name}</h4>
            </div>

            {/* NPC Full Body Visual Preview */}
            <div className="relative w-44 h-56 rounded-2xl bg-gradient-to-b from-neutral-900 to-black border-2 border-yellow-500/30 flex flex-col items-center justify-center p-3 shadow-inner shadow-black overflow-hidden group">
              {/* Clothing Color Glow */}
              <div
                className="absolute inset-x-0 bottom-0 h-32 opacity-30 blur-xl transition-all duration-300"
                style={{ backgroundColor: clothingColor }}
              />

              {/* Head / Helmet */}
              <div className="relative z-10 w-14 h-14 rounded-full bg-neutral-800 border border-yellow-500/50 flex items-center justify-center text-2xl shadow-lg mb-1">
                {equipped.cabeca
                  ? ownedItems.find((i) => i.id === equipped.cabeca)?.iconSymbol || '👑'
                  : '👤'}
              </div>

              {/* Outfit / Armor */}
              <div
                className="relative z-10 w-24 h-20 rounded-xl border border-white/20 flex items-center justify-center text-3xl shadow-xl transition-all duration-300"
                style={{ backgroundColor: `${clothingColor}33`, borderColor: clothingColor }}
              >
                {equipped.roupa
                  ? ownedItems.find((i) => i.id === equipped.roupa)?.iconSymbol || '🛡️'
                  : '🧥'}
              </div>

              {/* Weapon & Accessory overlay */}
              <div className="absolute top-4 right-3 z-20 text-xl animate-bounce">
                {equipped.arma && (
                  <span>{ownedItems.find((i) => i.id === equipped.arma)?.iconSymbol || '🗡️'}</span>
                )}
              </div>
              <div className="absolute top-4 left-3 z-20 text-xl">
                {equipped.acessorio && (
                  <span>{ownedItems.find((i) => i.id === equipped.acessorio)?.iconSymbol || '✨'}</span>
                )}
              </div>

              {/* Footer symbols */}
              <div className="relative z-10 flex gap-2 mt-2 text-sm">
                {equipped.dado && <span>{ownedItems.find((i) => i.id === equipped.dado)?.iconSymbol || '🎲'}</span>}
                {equipped.dinheiro && <span>{ownedItems.find((i) => i.id === equipped.dinheiro)?.iconSymbol || '💰'}</span>}
              </div>
            </div>

            {/* RPG Attributes Panel */}
            <div className="w-full space-y-2 bg-neutral-900/80 rounded-xl p-3 border border-neutral-800 text-xs">
              <div className="flex justify-between font-bold">
                <span className="text-neutral-400 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-yellow-400" /> Força N:
                </span>
                <span className="text-yellow-400 tabular-nums">{totalStrength}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-neutral-400 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Sorte Visual:
                </span>
                <span className="text-cyan-400 tabular-nums">{totalLuck}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-neutral-400 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-purple-400" /> Prestígio:
                </span>
                <span className="text-purple-400 tabular-nums">{totalPrestige}</span>
              </div>
              <div className="flex justify-between font-bold border-t border-neutral-800 pt-1.5">
                <span className="text-neutral-400">Bónus de Prémio:</span>
                <span className="text-emerald-400 tabular-nums">+{totalBonus.toFixed(1)}%</span>
              </div>
            </div>
          </div>

          {/* Right Column: Slot Equipper & Color customizer */}
          <div className="md:col-span-7 space-y-6">
            {activeTab === 'customize' ? (
              <>
                {/* Clothing Color Selector */}
                <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 space-y-3">
                  <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-yellow-400" /> Cor Base da Roupa / Estilo
                  </label>
                  <div className="flex flex-wrap gap-2.5">
                    {COLOR_PRESETS.map((p) => (
                      <button
                        key={p.hex}
                        type="button"
                        onClick={() => setClothingColor(p.hex)}
                        className={`w-8 h-8 rounded-full border-2 transition-transform hover:scale-110 ${
                          clothingColor === p.hex ? 'border-white scale-110 shadow-lg' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: p.hex }}
                        title={p.name}
                      />
                    ))}
                    <input
                      type="color"
                      value={clothingColor}
                      onChange={(e) => setClothingColor(e.target.value)}
                      className="w-8 h-8 rounded-full bg-transparent cursor-pointer border border-neutral-700 p-0.5"
                      title="Cor Personalizada"
                    />
                  </div>
                </div>

                {/* Equipment Slots Grid */}
                <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 space-y-4">
                  <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">
                    Slots de Equipamento (NPC)
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[320px] overflow-y-auto pr-1">
                    {(Object.keys(CATEGORY_LABELS) as ItemCategory[]).map((cat) => {
                      const catInfo = CATEGORY_LABELS[cat];
                      const availableItems = ownedItems.filter((i) => i.category === cat);
                      const currentEquippedId = equipped[cat];

                      return (
                        <div
                          key={cat}
                          className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex flex-col justify-between space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-white flex items-center gap-1.5">
                              <span>{catInfo.icon}</span> {catInfo.label}
                            </span>
                            {currentEquippedId && (
                              <button
                                type="button"
                                onClick={() => handleEquip(cat, null)}
                                className="text-[10px] text-red-400 hover:text-red-300 font-bold"
                              >
                                Desequipar
                              </button>
                            )}
                          </div>

                          <select
                            value={currentEquippedId || ''}
                            onChange={(e) => handleEquip(cat, e.target.value || null)}
                            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-yellow-400 font-bold focus:outline-none focus:border-yellow-500"
                          >
                            <option value="">(Nenhum equipado)</option>
                            {availableItems.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.iconSymbol} {item.name} (+{item.strength} Força)
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Save look creator */}
                <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 flex gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Nome deste visual (ex: Guerreiro Real)"
                    value={lookName}
                    onChange={(e) => setLookName(e.target.value)}
                    className="flex-1 bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-yellow-500"
                  />
                  <button
                    type="button"
                    onClick={handleSaveLook}
                    className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-yellow-400 font-black text-xs flex items-center gap-1.5 shrink-0"
                  >
                    <Bookmark className="w-4 h-4" /> Guardar Look
                  </button>
                </div>
              </>
            ) : (
              /* Looks Tab */
              <div className="bg-neutral-950/80 border border-neutral-800 rounded-2xl p-4 space-y-4 max-h-[380px] overflow-y-auto">
                <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">
                  Meus Looks Guardados
                </h4>
                {(!currentUser.savedLooks || currentUser.savedLooks.length === 0) ? (
                  <p className="text-xs text-neutral-500 py-6 text-center">
                    Ainda não guardou nenhum visual. Configure o seu equipamento e clique em "Guardar Look".
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {currentUser.savedLooks.map((look) => (
                      <div
                        key={look.id}
                        className="p-3 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-black text-white text-sm flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full inline-block border border-white/30"
                              style={{ backgroundColor: look.color }}
                            />
                            {look.name}
                          </div>
                          <p className="text-[10px] text-neutral-400 mt-0.5">
                            {Object.values(look.equipped).filter(Boolean).length} itens equipados
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyLook(look)}
                          className="px-3 py-1.5 rounded-lg bg-yellow-500 hover:bg-yellow-400 text-black font-black text-xs"
                        >
                          Aplicar Look
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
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

        {/* Footer actions */}
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-neutral-800 text-neutral-300 font-bold text-xs hover:bg-neutral-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black text-xs shadow-lg hover:brightness-110 flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" /> Aplicar e Salvar no Perfil
          </button>
        </div>
      </div>
    </div>
  );
};
