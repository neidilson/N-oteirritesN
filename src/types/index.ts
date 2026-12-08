export type Currency = 'KZ' | 'USDT';

export type PlayerCategory = 'Bronze' | 'Prata' | 'Ouro' | 'Platina' | 'Diamante' | 'Lenda N';

export type UserRole = 'player' | 'admin';

export type PieceExpression =
  | 'confident'   // 😎 Confiante
  | 'laughing'    // 😂 A rir
  | 'rich'        // 🤑 Feliz com moedas
  | 'celebrating' // 🏆 A comemorar
  | 'smiling'     // 😁 Sorridente
  | 'crying'      // 😭 A chorar
  | 'angry'       // 😡 Zangada
  | 'scared'      // 😱 Assustada
  | 'irritated'   // 🤬 Irritada
  | 'defeated';   // 💀 Derrotada

export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export type BoardThemeId =
  | 'classic'
  | 'kingdoms'
  | 'football'
  | 'future'
  | 'gang'
  | 'egyptian';

export type ItemCategory =
  | 'cabeca'
  | 'roupa'
  | 'calcado'
  | 'arma'
  | 'costas'
  | 'acessorio'
  | 'dado'
  | 'dinheiro';

export type ItemRarity = 'comum' | 'raro' | 'epico' | 'lendario' | 'mitico';

export interface CollectibleItem {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  theme: BoardThemeId;
  iconSymbol: string; // emoji or short icon code
  strength: number;
  visualLuck: number;
  prestige: number;
  wealth: number;
  prizeBonusPercent: number; // e.g. 0.5 for 0.5%
  unlockType: 'milestone_wins' | 'milestone_matches' | 'admin_only' | 'default';
  unlockValue: number;
  isActive: boolean;
}

export type AvatarEquipment = Record<ItemCategory, string | null>;

export interface SavedLook {
  id: string;
  name: string;
  equipped: AvatarEquipment;
  color: string;
}

export interface InventoryItemRecord {
  itemId: string;
  status: 'UNLOCKED' | 'PENDING_APPROVAL';
  acquiredAt: string;
}

export interface ItemGrantLog {
  id: string;
  userId: string;
  userName: string;
  itemId: string;
  itemName: string;
  action: 'GRANT' | 'REVOKE' | 'APPROVE' | 'REJECT';
  grantedBy: string;
  reason: string;
  createdAt: string;
  createdAtIso?: string;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  email: string;
  password?: string;
  avatar: string;
  role: UserRole;
  category: PlayerCategory;
  kzBalance: number; // Saldo Real em Kwanzas (levantável)
  usdtBalance: number; // Saldo Real em USDT
  demoKzBalance?: number; // Saldo Simulado/Demo em Kwanzas para treinar
  demoUsdtBalance?: number; // Saldo Simulado/Demo em USDT
  kzReserved: number;
  usdtReserved: number;
  dailyEntryLimitKz?: number | null; // Limite diário de apostas reais em KZ
  dailyLossLimitKz?: number | null; // Limite diário de perdas líquidas reais em KZ
  selfExcludedUntil?: string | null; // Data ISO até quando o jogador está em autoexclusão temporária
  matchesPlayed: number;
  wins: number;
  losses: number;
  totalEarnedKz: number;
  totalEarnedUsdt: number;
  totalLostKz: number;
  totalLostUsdt: number;
  unlockedThemes?: BoardThemeId[];
  selectedTheme?: BoardThemeId;
  equippedItems?: AvatarEquipment;
  clothingColor?: string;
  savedLooks?: SavedLook[];
  inventory?: InventoryItemRecord[];
  isIdentityVerified: boolean;
  isAgeVerified: boolean;
  isSuspended: boolean;
  withdrawEnabled?: boolean;
  withdrawAllowedAmount?: number | null;
  withdrawAllowedCurrency?: Currency | null;
  withdrawGrantedAt?: string | null;
  withdrawExpiresAt?: string | null;
  originalEarnedKz?: number | null;
  originalWins?: number | null;
  botDifficulty?: BotDifficulty;
  createdAt: string;
}

export interface Piece {
  id: number; // 0 to 3
  color: PlayerColor;
  // position:
  // -1 = home base (in the yard)
  // 0..51 = on the main 52-tile circuit
  // 100..104 = home straight track (tiles 1..5)
  // 200 = finished at the center goal
  position: number;
  expression: PieceExpression;
  bubbleText?: string;
}

export type BotDifficulty = 'medium' | 'hard';

export interface PlayerSlot {
  userId: string;
  name: string;
  avatar: string;
  color: PlayerColor;
  isReady: boolean;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  botAutoPlay?: boolean;
  isConnected: boolean;
  pieces: Piece[];
  category: PlayerCategory;
  rank?: number;
  resigned?: boolean;
  adminControlled?: boolean;
}

export interface SurrenderOffer {
  leaderColor: PlayerColor;
  leaderName: string;
  targetColors: PlayerColor[];
  respondedColors: PlayerColor[];
}

export interface GameBoardState {
  currentTurnColor: PlayerColor;
  diceValue: number;
  isRolling: boolean;
  hasRolled: boolean;
  eligiblePieces: number[]; // indices 0..3 of current player's pieces that can move
  winner: PlayerColor | null;
  turnTimer: number; // seconds left (e.g. 20)
  consecutiveSixes: number;
  lastAction: string | null;
  captureEvent: {
    captorColor: PlayerColor;
    capturedColor: PlayerColor;
    position: number;
    text: string;
  } | null;
  surrenderOffer?: SurrenderOffer | null;
  askedTwoGoalColors?: PlayerColor[];
}

export type RoomStatus = 'WAITING' | 'PLAYING' | 'FINISHED';

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  userColor?: PlayerColor;
  text: string;
  timestamp: string;
  isSystem?: boolean;
}

export interface RoomPauseState {
  isPaused: boolean;
  pausedByUserId?: string | null;
  pausedByName?: string | null;
  pausedAtIso?: string | null;
  pausedAtMs?: number | null;
  expiresAtMs?: number | null;
  maxPauseDurationMs?: number | null;
  maxPausesPerPlayer?: number | null;
  pauseCounts: Record<string, number>;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  hostId: string;
  maxPlayers: 2 | 3 | 4;
  currency: Currency;
  betAmount: number;
  prizePool: number; // dynamic winner percentage of total
  platformCommission: number; // dynamic bank commission percentage of total
  winnerPercent?: number;
  commissionPercent?: number;
  isPrivate: boolean;
  isDemo?: boolean;
  stakesDebited?: boolean;
  boardTheme?: BoardThemeId;
  botDifficulty?: BotDifficulty;
  status: RoomStatus;
  players: PlayerSlot[];
  boardState: GameBoardState;
  pauseState?: RoomPauseState | null;
  chat: ChatMessage[];
  createdAt: string;
}

export type TransactionType =
  | 'DEPOSIT'
  | 'WITHDRAW'
  | 'BET_ENTRY'
  | 'BET_WIN'
  | 'COMMISSION'
  | 'THEME_UNLOCK'
  | 'JET_BET'
  | 'JET_WIN'
  | 'JET_LOSS'
  | 'JET_REFUND'
  | 'bonus';

export type TransactionStatus =
  | 'Aguardando pagamento'
  | 'Em validação'
  | 'Confirmado'
  | 'Rejeitado'
  | 'Expirado'
  | 'Pendente'
  | 'Em análise'
  | 'Aprovado'
  | 'Pago';

export type PaymentMethod =
  | 'MULTICAIXA_EXPRESS'
  | 'IBAN'
  | 'BINANCE'
  | 'BYBIT'
  | 'AIRTM';

export interface Transaction {
  id: string;
  userId: string;
  userName: string;
  type: TransactionType;
  currency: Currency;
  amount: number;
  fee: number;
  status: TransactionStatus;
  method: PaymentMethod;
  network?: string; // e.g. TRC20, ERC20
  reference: string;
  proofUrl?: string;
  notes?: string;
  themeId?: BoardThemeId;
  themeName?: string;
  reason?: string;
  grantedBy?: string;
  createdAt: string;
  createdAtIso?: string;
  updatedAt?: string;
}

export interface SupportMessage {
  id: string;
  sender: 'user' | 'admin';
  text: string;
  timestamp: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  subject: string;
  status: 'OPEN' | 'RESOLVED';
  messages: SupportMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface RankingPlayer {
  id: string;
  name: string;
  avatar: string;
  category: PlayerCategory;
  wins: number;
  matchesPlayed: number;
  winRate: number;
  totalEarningsKz: number;
  totalEarningsUsdt: number;
  score: number;
  rank: number;
  country: string;
}

export interface PaymentSettings {
  // Multicaixa Express
  mcxEntity: string;
  mcxReference: string;
  mcxPhone: string;
  // Transferência Bancária IBAN
  bankName: string;
  accountHolder: string;
  iban: string;
  // USDT
  usdtAddress: string;
  usdtNetwork: string;
  binancePayId?: string;
  bybitUid?: string;
}

export interface ThemePriceConfig {
  priceKz: number;
  priceUsdt: number;
}

export type PalancaJetPhase = 'BETTING' | 'FLYING' | 'CRASHED';

export interface PalancaJetConfig {
  enabled: boolean;
  realMoneyEnabled: boolean;
  houseEdgePercent: number; // 4..8% por defeito (padrão 5%)
  minBetKz: number;
  maxBetKz: number;
  maxWinKz: number;
  bettingDurationSec: number;
}

export type PalancaJetBetStatus = 'PLACED' | 'CASHED_OUT' | 'LOST' | 'CANCELLED' | 'REFUNDED';

export interface PalancaJetBet {
  id: string;
  roundId: string;
  userId: string;
  maskedName: string;
  slot: 0 | 1;
  isDemo: boolean;
  amount: number;
  autoCashoutMultiplier: number | null;
  cashoutMultiplier: number | null;
  payout: number;
  status: PalancaJetBetStatus;
  createdAt: string;
}

export interface PalancaJetHistoryRound {
  id: string;
  roundNumber: number;
  seedHash: string;
  serverSeed: string;
  crashPoint: number;
  houseEdgePercent: number;
  crashedAt: string;
}

export interface PalancaJetChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: string;
}

export interface PalancaJetPublicState {
  phase: PalancaJetPhase;
  roundId: string;
  roundNumber: number;
  seedHash: string;
  serverSeed: string | null; // Revelada apenas após CRASHED
  crashPoint: number | null; // Revelado apenas após CRASHED
  houseEdgePercent: number;
  multiplier: number;
  bettingRemainingMs: number;
  elapsedMs: number;
  serverNowMs: number;
  bets: PalancaJetBet[];
  history: PalancaJetHistoryRound[];
  chat: PalancaJetChatMessage[];
}

export interface PalancaJetBiggestWin {
  id: string;
  roundNumber: number;
  maskedName: string;
  amount: number;
  cashoutMultiplier: number;
  payout: number;
  createdAt: string;
}

export interface PalancaJetAdminStats {
  totalRealBets: number;
  totalRealWageredKz: number;
  totalRealPayoutKz: number;
  houseProfitKz: number;
  rtpPercent: number;
  roundsToday: number;
  totalRounds: number;
  biggestWins: PalancaJetBiggestWin[];
}

export interface PlatformConfig {
  winnerPercent: number;
  commissionPercent: number;
  themePrices: Record<BoardThemeId, ThemePriceConfig>;
  minWithdrawKz: number;
  jetConfig: PalancaJetConfig;
}

export interface MatchHistoryPlayer {
  userId: string;
  name: string;
  color: PlayerColor;
  isBot: boolean;
  resigned?: boolean;
  betAmount?: number;
  payout?: number;
  netResult?: number;
}

export interface MatchHistoryEntry {
  id: string;
  gameType?: 'ludo' | 'palanca_jet' | 'puzzle_angola';
  roomId: string;
  roomCode: string;
  roomName: string;
  winnerUserId: string | null;
  winnerName: string | null;
  winnerColor: PlayerColor | null;
  currency: Currency;
  betAmount: number;
  totalPot: number;
  prizePool: number;
  platformCommission: number;
  isDemo: boolean;
  boardTheme: BoardThemeId;
  players: MatchHistoryPlayer[];
  isInvalid?: boolean;
  invalidationReason?: string | null;
  invalidatedBy?: string | null;
  invalidatedAt?: string | null;
  matchOutcome?: 'normal' | 'forfeit_restart' | 'forfeit_leave';
  finishedAt: string;
  finishedAtIso?: string;
}

export interface CategoryChangeLog {
  id: string;
  userId: string;
  userName: string;
  fromCategory: PlayerCategory;
  toCategory: PlayerCategory;
  changedBy: string;
  changedAt: string;
  changedAtIso?: string;
}

export interface EarningsAdjustmentLog {
  id: string;
  userId: string;
  userName: string;
  previousEarnedKz: number;
  newEarnedKz: number;
  originalEarnedKz: number;
  previousBalanceKz?: number | null;
  newBalanceKz?: number | null;
  previousWins: number;
  newWins: number;
  invalidatedMatchIds: string[];
  reason: string;
  adjustedBy: string;
  createdAt: string;
  createdAtIso?: string;
}

export interface ThemeGrantLog {
  id: string;
  userId: string;
  userName: string;
  themeId: BoardThemeId;
  themeName: string;
  action: 'GRANT' | 'REVOKE';
  grantedBy: string;
  createdAt: string;
  createdAtIso?: string;
}

export interface AdminPlayerSummary {
  id: string;
  name: string;
  phone: string;
  email: string;
  category: PlayerCategory;
  kzBalance: number;
  usdtBalance: number;
  demoKzBalance: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  totalEarnedKz?: number;
  totalEarnedUsdt?: number;
  originalEarnedKz?: number | null;
  originalWins?: number | null;
  unlockedThemes?: BoardThemeId[];
  isSuspended: boolean;
  withdrawEnabled?: boolean;
  withdrawAllowedAmount?: number | null;
  withdrawAllowedCurrency?: Currency | null;
  withdrawExpiresAt?: string | null;
  botDifficulty?: BotDifficulty;
  createdAt: string;
}

export interface AdminOverview {
  storageMode: 'postgres' | 'memory';
  totalUsers: number;
  totalMatches: number;
  totalDepositsKz: number;
  totalDepositsUsdt: number;
  totalCommissionKz: number;
  totalCommissionUsdt: number;
  jetStats: PalancaJetAdminStats;
  players: AdminPlayerSummary[];
  transactions: Transaction[];
  deposits2026?: Transaction[];
  supportTickets: SupportTicket[];
  matchHistory: MatchHistoryEntry[];
  categoryHistory?: CategoryChangeLog[];
  earningsAdjustments?: EarningsAdjustmentLog[];
  themeGrantHistory?: ThemeGrantLog[];
  collectibleItems?: CollectibleItem[];
  itemGrantHistory?: ItemGrantLog[];
  smsMessages?: AdminSmsMessage[];
}

export type AdminSmsKind = 'sms' | 'prize' | 'broadcast';

export interface AdminSmsMessage {
  id: string;
  playerId: string;
  playerName: string;
  senderRole: 'admin' | 'player';
  senderName: string;
  text: string;
  kind: AdminSmsKind;
  prizeAmount?: number;
  prizeCurrency?: Currency;
  readByPlayer: boolean;
  readByAdmin: boolean;
  createdAt: string;
  createdAtIso: string;
}

export type NotificationType = 'bonus' | 'deposit' | 'withdraw' | 'invite' | 'system';

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
}

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  keys: PushSubscriptionKeys;
  createdAt: string;
}

export interface OnlineUserPresence {
  userId: string;
  name: string;
  phone?: string;
  avatar: string;
  category: PlayerCategory;
  isAdmin: boolean;
  connectionsCount: number;
  status: 'IN_ROOM' | 'LOBBY';
  roomId: string | null;
  roomName: string | null;
  roomCode: string | null;
  connectedAt: string;
}
