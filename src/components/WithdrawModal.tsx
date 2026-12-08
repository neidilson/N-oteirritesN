import React, { useState, useEffect } from 'react';
import { useGame } from '../context/GameContext';
import { Currency, PaymentMethod, Transaction } from '../types';
import {
  X,
  Banknote,
  Building,
  Smartphone,
  CreditCard,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  Wallet
} from 'lucide-react';

const ANGOLAN_BANKS = [
  'BAI – Banco Angolano de Investimentos',
  'BFA – Banco de Fomento Angola',
  'BIC – Banco BIC',
  'Banco Millennium Atlântico',
  'Banco Sol',
  'Standard Bank Angola',
  'Banco Económico',
  'Banco Keve',
  'BDA / BPC / Outro'
];

export const WithdrawModal: React.FC = () => {
  const {
    currentUser,
    platformConfig,
    withdrawModalOpen,
    withdrawPrefill,
    closeWithdrawModal,
    requestWithdrawal,
    setActiveTab
  } = useGame();

  const [currency, setCurrency] = useState<Currency>('KZ');
  const [method, setMethod] = useState<PaymentMethod>('IBAN');
  const [amount, setAmount] = useState<number>(500);
  const [bankName, setBankName] = useState<string>(ANGOLAN_BANKS[0]);
  const [accountHolder, setAccountHolder] = useState<string>('');
  const [ibanInput, setIbanInput] = useState<string>('');
  const [expressPhone, setExpressPhone] = useState<string>('');
  const [cryptoAddress, setCryptoAddress] = useState<string>('');
  const [cryptoNetwork, setCryptoNetwork] = useState<string>('TRC20');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedTx, setSubmittedTx] = useState<Transaction | null>(null);
  const [submittedDestination, setSubmittedDestination] = useState<string>('');

  const minKz = Math.max(100, Math.round(platformConfig.minWithdrawKz ?? 500));
  const minUsdt = 5;
  const isFixedFromAdmin = Boolean(withdrawPrefill?.fixedFromAdmin && Number(withdrawPrefill?.amount || 0) > 0);

  useEffect(() => {
    if (!withdrawModalOpen) return;

    setErrorMsg(null);
    setSubmittedTx(null);
    setSubmittedDestination('');
    setAccountHolder(currentUser.name || '');
    setExpressPhone(currentUser.phone || '');

    const targetCurrency: Currency =
      withdrawPrefill?.currency ||
      currentUser.withdrawAllowedCurrency ||
      (currentUser.kzBalance > 0 ? 'KZ' : currentUser.usdtBalance > 0 ? 'USDT' : 'KZ');

    setCurrency(targetCurrency);
    setMethod(targetCurrency === 'KZ' ? 'IBAN' : 'BINANCE');

    if (withdrawPrefill?.fixedFromAdmin && Number(withdrawPrefill?.amount || 0) > 0) {
      const fixedAmt = Number(withdrawPrefill.amount);
      setAmount(targetCurrency === 'KZ' ? Math.round(fixedAmt) : Number(fixedAmt.toFixed(4)));
      return;
    }

    if (targetCurrency === 'KZ') {
      const preferred = withdrawPrefill?.amount
        ? Math.min(currentUser.kzBalance, withdrawPrefill.amount)
        : currentUser.kzBalance;
      setAmount(preferred > 0 ? Math.floor(preferred) : minKz);
    } else {
      const preferred = withdrawPrefill?.amount
        ? Math.min(currentUser.usdtBalance, withdrawPrefill.amount)
        : currentUser.usdtBalance;
      setAmount(preferred > 0 ? Number(preferred.toFixed(2)) : minUsdt);
    }
  }, [
    withdrawModalOpen,
    withdrawPrefill,
    currentUser.name,
    currentUser.phone,
    currentUser.kzBalance,
    currentUser.usdtBalance,
    currentUser.withdrawAllowedCurrency,
    minKz
  ]);

  if (!withdrawModalOpen) return null;

  const availableBalance = currency === 'KZ' ? currentUser.kzBalance : currentUser.usdtBalance;
  const minAmount = currency === 'KZ' ? minKz : minUsdt;
  const fee = currency === 'KZ' ? 100 : 1;

  const handleCurrencyChange = (nextCurrency: Currency) => {
    if (isFixedFromAdmin) return;
    setCurrency(nextCurrency);
    setErrorMsg(null);
    if (nextCurrency === 'KZ') {
      setMethod('IBAN');
      setAmount(currentUser.kzBalance > 0 ? Math.floor(currentUser.kzBalance) : minKz);
    } else {
      setMethod('BINANCE');
      setAmount(currentUser.usdtBalance > 0 ? Number(currentUser.usdtBalance.toFixed(2)) : minUsdt);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (!Number.isFinite(amount) || amount < minAmount) {
      setErrorMsg(`O valor mínimo para saque é ${minAmount.toLocaleString('pt-AO')} ${currency}.`);
      return;
    }

    if (amount > availableBalance) {
      setErrorMsg(`Saldo real insuficiente (${availableBalance.toLocaleString('pt-AO')} ${currency} disponível).`);
      return;
    }

    let formattedDestination = '';
    if (currency === 'KZ') {
      if (method === 'IBAN') {
        const cleanIban = ibanInput.trim().toUpperCase();
        const cleanHolder = accountHolder.trim();
        const cleanBank = bankName.trim();
        if (cleanIban.length < 10) {
          setErrorMsg('Informe um IBAN válido (ex: AO06...).');
          return;
        }
        if (!cleanHolder) {
          setErrorMsg('Informe o nome do titular da conta bancária.');
          return;
        }
        formattedDestination = `IBAN: ${cleanIban} | Banco: ${cleanBank || 'N/D'} | Titular: ${cleanHolder}`;
      } else {
        const cleanPhone = expressPhone.trim();
        const cleanHolder = accountHolder.trim();
        if (cleanPhone.length < 9) {
          setErrorMsg('Informe o número de telemóvel Multicaixa Express válido.');
          return;
        }
        formattedDestination = `Express: ${cleanPhone}${cleanHolder ? ` | Titular: ${cleanHolder}` : ''}`;
      }
    } else {
      const cleanAddress = cryptoAddress.trim();
      if (cleanAddress.length < 5) {
        setErrorMsg('Informe o endereço da carteira USDT ou Pay ID / UID.');
        return;
      }
      formattedDestination = `${method} (${cryptoNetwork}): ${cleanAddress}`;
    }

    setSubmitting(true);
    const res = await requestWithdrawal({
      currency,
      amount,
      method,
      destination: formattedDestination,
      network: currency === 'USDT' ? cryptoNetwork : undefined
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível registrar o pedido de saque.');
      return;
    }

    setSubmittedDestination(formattedDestination);
    setSubmittedTx(res.transaction || null);
  };

  return (
    <div className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-lg w-full rounded-2xl bg-[#11131a] border-2 border-emerald-500/60 shadow-2xl shadow-black/95 overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-950/90 via-[#151821] to-amber-950/80 border-b border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-yellow-500 flex items-center justify-center text-black shadow-lg shrink-0">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">Sacar Valor da Conta</h3>
              <p className="text-[11px] text-emerald-300">
                Preencha os seus dados bancários para validação do Administrador N
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar janela de saque"
            onClick={closeWithdrawModal}
            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Balances Summary */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
              <span className="text-[10px] font-bold uppercase text-neutral-400 block">
                Saldo Real KZ
              </span>
              <span className="text-lg font-black text-white tabular-nums">
                {currentUser.kzBalance.toLocaleString('pt-AO')} Kz
              </span>
              {currentUser.kzReserved > 0 && (
                <span className="text-[10px] text-yellow-400 block mt-0.5">
                  Em validação: {currentUser.kzReserved.toLocaleString('pt-AO')} Kz
                </span>
              )}
            </div>
            <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800">
              <span className="text-[10px] font-bold uppercase text-neutral-400 block">
                Saldo Real USDT
              </span>
              <span className="text-lg font-black text-emerald-400 tabular-nums">
                {currentUser.usdtBalance.toLocaleString('pt-AO')} USDT
              </span>
              {currentUser.usdtReserved > 0 && (
                <span className="text-[10px] text-yellow-400 block mt-0.5">
                  Em validação: {currentUser.usdtReserved.toLocaleString('pt-AO')} USDT
                </span>
              )}
            </div>
          </div>

          {submittedTx ? (
            <div className="space-y-4 py-2">
              <div className="p-4 rounded-2xl bg-emerald-950/50 border border-emerald-500/70 space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-black text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>Pedido de Saque Confirmado!</span>
                </div>
                <p className="text-xs text-neutral-200 leading-relaxed">
                  O seu pedido de saque de{' '}
                  <b className="text-yellow-300">
                    {submittedTx.amount.toLocaleString('pt-AO')} {submittedTx.currency}
                  </b>{' '}
                  foi registado e enviado ao <b>Administrador N</b> para validação e pagamento.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs space-y-1.5 text-neutral-300">
                <div className="flex justify-between">
                  <span className="text-neutral-500">Referência:</span>
                  <span className="font-mono font-bold text-yellow-400">{submittedTx.reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">Estado:</span>
                  <span className="font-bold text-amber-300">{submittedTx.status} (Aguarda Admin)</span>
                </div>
                <div className="pt-1 border-t border-neutral-800">
                  <span className="text-neutral-500 block mb-0.5">Dados Bancários / Destino:</span>
                  <span className="font-semibold text-white break-words">{submittedDestination}</span>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    closeWithdrawModal();
                    setActiveTab('wallet');
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Wallet className="w-3.5 h-3.5 text-yellow-400" />
                  Ver na Carteira
                </button>
                <button
                  type="button"
                  onClick={closeWithdrawModal}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-yellow-500 text-black font-black text-xs hover:brightness-110"
                >
                  Concluir
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-950/80 border border-red-500 text-red-200 text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Currency Selector */}
              <div className="grid grid-cols-2 gap-2 bg-neutral-950 p-1 rounded-xl border border-neutral-800">
                <button
                  type="button"
                  disabled={isFixedFromAdmin}
                  onClick={() => handleCurrencyChange('KZ')}
                  className={`py-2 rounded-lg text-xs font-black transition-all disabled:opacity-60 ${
                    currency === 'KZ'
                      ? 'bg-red-600 text-white shadow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Kwanza (KZ)
                </button>
                <button
                  type="button"
                  disabled={isFixedFromAdmin}
                  onClick={() => handleCurrencyChange('USDT')}
                  className={`py-2 rounded-lg text-xs font-black transition-all disabled:opacity-60 ${
                    currency === 'USDT'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  USDT (Cripto)
                </button>
              </div>

              {/* Amount Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-neutral-300">
                    Valor a Sacar ({currency})
                  </label>
                  {isFixedFromAdmin ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-950 text-[10px] font-black text-emerald-300 border border-emerald-500/50">
                      Valor Fixo Liberado pelo Admin (24h)
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setAmount(
                            currency === 'KZ'
                              ? Math.floor(availableBalance * 0.5)
                              : Number((availableBalance * 0.5).toFixed(2))
                          )
                        }
                        className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-[10px] font-bold text-neutral-300"
                      >
                        50%
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAmount(
                            currency === 'KZ'
                              ? Math.floor(availableBalance)
                              : Number(availableBalance.toFixed(2))
                          )
                        }
                        className="px-2 py-0.5 rounded bg-emerald-900/60 hover:bg-emerald-800/70 text-[10px] font-black text-emerald-300 border border-emerald-600/40"
                      >
                        Tudo ({availableBalance.toLocaleString('pt-AO')})
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  min={minAmount}
                  max={availableBalance > 0 ? availableBalance : undefined}
                  step={currency === 'KZ' ? 100 : 1}
                  value={amount}
                  readOnly={isFixedFromAdmin}
                  disabled={isFixedFromAdmin}
                  onChange={(e) => {
                    if (!isFixedFromAdmin) setAmount(Number(e.target.value) || 0);
                  }}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-xl px-4 py-2.5 text-sm font-mono font-black text-yellow-300 focus:outline-none focus:border-emerald-500 disabled:opacity-80 disabled:cursor-not-allowed"
                />
                <div className="flex justify-between text-[10px] text-neutral-400">
                  <span>Mínimo: {minAmount.toLocaleString('pt-AO')} {currency}</span>
                  <span>Taxa: {fee} {currency} · Retém apenas este saque</span>
                </div>
              </div>

              {/* Banking / Payout Method */}
              {currency === 'KZ' ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-neutral-300 block mb-1.5">
                      Forma de Recebimento Bancário
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setMethod('IBAN')}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          method === 'IBAN'
                            ? 'bg-yellow-500/20 border-yellow-400 text-yellow-300'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Building className="w-4 h-4" />
                        Transferência IBAN
                      </button>
                      <button
                        type="button"
                        onClick={() => setMethod('MULTICAIXA_EXPRESS')}
                        className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          method === 'MULTICAIXA_EXPRESS'
                            ? 'bg-red-600/25 border-red-500 text-red-200'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <Smartphone className="w-4 h-4" />
                        Multicaixa Express
                      </button>
                    </div>
                  </div>

                  {method === 'IBAN' ? (
                    <div className="space-y-2.5 p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                      <div>
                        <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                          Banco
                        </label>
                        <select
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-yellow-500"
                        >
                          {ANGOLAN_BANKS.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                          Nome do Titular da Conta
                        </label>
                        <input
                          type="text"
                          required
                          value={accountHolder}
                          onChange={(e) => setAccountHolder(e.target.value)}
                          placeholder="Nome completo conforme conta bancária"
                          className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-yellow-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                          IBAN Bancário (AO06...)
                        </label>
                        <input
                          type="text"
                          required
                          value={ibanInput}
                          onChange={(e) => setIbanInput(e.target.value)}
                          placeholder="Ex: AO06 0040 0000 0000 0000 0000 0"
                          className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono text-yellow-300 focus:outline-none focus:border-yellow-500"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5 p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                      <div>
                        <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                          Nome do Titular
                        </label>
                        <input
                          type="text"
                          required
                          value={accountHolder}
                          onChange={(e) => setAccountHolder(e.target.value)}
                          placeholder="Nome do titular no Express"
                          className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                          Nº Telemóvel Multicaixa Express (+244)
                        </label>
                        <input
                          type="text"
                          required
                          value={expressPhone}
                          onChange={(e) => setExpressPhone(e.target.value)}
                          placeholder="Ex: +244 923 000 000"
                          className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-red-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                        Plataforma
                      </label>
                      <select
                        value={method}
                        onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="BINANCE">Binance / Carteira</option>
                        <option value="BYBIT">Bybit</option>
                        <option value="AIRTM">Airtm</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                        Rede
                      </label>
                      <select
                        value={cryptoNetwork}
                        onChange={(e) => setCryptoNetwork(e.target.value)}
                        className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="TRC20">TRC20 (Tron)</option>
                        <option value="BEP20">BEP20 (BSC)</option>
                        <option value="ERC20">ERC20 (ETH)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-neutral-400 block mb-1">
                      Endereço USDT / Pay ID / UID
                    </label>
                    <input
                      type="text"
                      required
                      value={cryptoAddress}
                      onChange={(e) => setCryptoAddress(e.target.value)}
                      placeholder="Ex: TX9qK8... ou ID da conta"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-neutral-950/90 border border-neutral-800 text-[11px] text-neutral-400 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Ao confirmar, o valor será reservado e o <b>Administrador N</b> receberá os seus
                  dados bancários para validar e efetuar a transferência.
                </span>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={closeWithdrawModal}
                  className="px-4 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || availableBalance < minAmount}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-yellow-500 text-black font-black text-xs uppercase tracking-wider hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'A Enviar Pedido...'
                      : `Confirmar Saque (${amount.toLocaleString('pt-AO')} ${currency})`}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
