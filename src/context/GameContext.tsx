import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  User,
  Room,
  Transaction,
  SupportTicket,
  Currency,
  PaymentMethod,
  RankingPlayer,
  PaymentSettings,
  PlayerColor,
  BoardThemeId,
  PlatformConfig,
  ThemePriceConfig,
  MatchHistoryEntry,
  AdminOverview,
  AppNotification,
  PalancaJetBet,
  PalancaJetChatMessage,
  PalancaJetPublicState,
  BotDifficulty,
  OnlineUserPresence,
  AdminSmsMessage,
  PlayerCategory,
  CollectibleItem,
  AvatarEquipment,
  SavedLook
} from '../types';
import { soundManager } from '../utils/soundEffects';
import { getNextPosition, LUDO_MIN_BET_KZ, LUDO_MIN_BET_USDT } from '../utils/ludoRules';
import { BOARD_THEMES } from '../utils/boardThemes';
import { getBaseCaptureSkill } from '../utils/captureSkills';
import { DEFAULT_JET_CONFIG, sanitizeJetConfig } from '../utils/palancaJetEngine';

export type ActiveTab = 'dashboard' | 'game' | 'rooms' | 'jet' | 'wallet' | 'ranking' | 'support' | 'admin' | 'inventory';

export interface ActionResult {
  ok: boolean;
  error?: string;
}

interface GameContextType {
  currentUser: User;
  isLoggedIn: boolean;
  authLoading: boolean;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedRoom: Room | null;
  rooms: Room[];
  onlineCount: number;
  wsConnected: boolean;
  roomError: string | null;
  clearRoomError: () => void;
  pendingInviteCode: string | null;
  transactions: Transaction[];
  matchHistory: MatchHistoryEntry[];
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  markNotificationsRead: (ids?: string[]) => Promise<void>;
  supportTickets: SupportTicket[];
  rankingList: RankingPlayer[];
  refreshRanking: () => Promise<void>;
  adminOverview: AdminOverview | null;
  onlineUsers: OnlineUserPresence[];
  guestConnectionsCount: number;
  refreshAdminOverview: () => Promise<void>;
  exchangeRate: { usdToKz: number; updatedAt: string; source: string };
  isMuted: boolean;
  toggleSound: () => void;
  register: (data: { name: string; phone: string; email?: string; password: string }) => Promise<ActionResult>;
  login: (params: { phone: string; password: string }) => Promise<ActionResult>;
  loginAdmin: (pin: string) => Promise<ActionResult>;
  logout: () => void;
  switchRole: (role: 'player' | 'admin') => void;
  // Real-time Multiplayer Game Actions
  createRoom: (params: {
    name: string;
    maxPlayers: 2 | 3 | 4;
    currency: Currency;
    betAmount: number;
    isPrivate: boolean;
    withBots?: boolean;
    preferredColor?: PlayerColor;
    boardTheme?: BoardThemeId;
  }) => string;
  joinRoom: (roomId: string) => void;
  joinRoomByCode: (code: string) => void;
  invitePlayerToRoom: (query: string) => Promise<ActionResult & { invitedUserName?: string }>;
  selectBaseColor: (color: PlayerColor) => void;
  selectBoardTheme: (themeId: BoardThemeId) => void;
  requestThemeUnlock: (params: {
    themeId: BoardThemeId;
    currency: Currency;
    method: PaymentMethod;
    reference: string;
    proofUrl?: string;
  }) => Promise<ActionResult>;
  addBotToRoom: (difficulty?: BotDifficulty, roomId?: string) => void;
  setPlayerBotMode: (targetUserId: string, mode: 'off' | BotDifficulty, roomId?: string) => void;
  setRoomBotMode: (mode: BotDifficulty, applyToAllPlayers?: boolean, roomId?: string) => void;
  spectateRoomAsAdmin: (roomId: string) => void;
  takeoverBotInRoom: (roomId: string, botUserId?: string) => void;
  releaseAdminSeatToBot: (roomId?: string) => void;
  startMatch: () => void;
  leaveCurrentRoom: () => void;
  restartMatch: (confirmForfeit?: boolean) => void;
  pauseMatch: () => void;
  resumeMatch: () => void;
  rollDice: (options?: { instant?: boolean }) => void;
  movePiece: (pieceIndex: number) => void;
  respondSurrenderOffer: (decision: 'continue' | 'accept_defeat') => void;
  getRoomTurnTimer: (roomId: string) => number | undefined;
  subscribeTurnTimer: (listener: (roomId: string, seconds: number) => void) => () => void;
  sendChatMessage: (text: string) => void;
  // Financial Actions (100% Server-Authoritative)
  requestDeposit: (params: {
    currency: Currency;
    amount: number;
    method: PaymentMethod;
    network?: string;
    reference?: string;
    proofUrl?: string;
  }) => Promise<ActionResult>;
  requestWithdrawal: (params: {
    currency: Currency;
    amount: number;
    method: PaymentMethod;
    destination: string;
    network?: string;
  }) => Promise<ActionResult & { transaction?: Transaction }>;
  // Quick Withdraw Modal (when admin sends/validates funds)
  canQuickWithdraw: boolean;
  withdrawModalOpen: boolean;
  withdrawPrefill: { currency?: Currency; amount?: number; fixedFromAdmin?: boolean } | null;
  openWithdrawModal: (prefill?: { currency?: Currency; amount?: number; fixedFromAdmin?: boolean }) => void;
  closeWithdrawModal: () => void;
  // Support Actions
  sendSupportMessage: (text: string, subject?: string) => Promise<ActionResult>;
  // Admin Actions
  adminApproveDeposit: (txId: string) => Promise<ActionResult>;
  adminRejectDeposit: (txId: string) => Promise<ActionResult>;
  adminApproveWithdrawal: (txId: string) => Promise<ActionResult>;
  adminRejectWithdrawal: (txId: string) => Promise<ActionResult>;
  adminGrantBonus: (params: {
    userId: string;
    currency: Currency;
    amount: number;
    reason?: string;
  }) => Promise<ActionResult>;
  adminReplySupport: (ticketId: string, text: string) => Promise<ActionResult>;
  adminToggleUserSuspension: (userId: string) => Promise<ActionResult>;
  adminSetUserBotDifficulty: (userId: string, difficulty: BotDifficulty) => Promise<ActionResult>;
  adminSetUserCategory: (userId: string, category: PlayerCategory) => Promise<ActionResult>;
  adminAdjustPlayerEarnings: (params: {
    userId: string;
    newEarnedKz: number;
    newKzBalance?: number;
    newWins?: number;
    reason?: string;
    invalidateMatchIds?: string[];
  }) => Promise<ActionResult>;
  adminSetMatchInvalidity: (params: {
    matchId: string;
    isInvalid: boolean;
    reason?: string;
  }) => Promise<ActionResult>;
  adminTogglePlayerTheme: (params: {
    userId: string;
    themeId: BoardThemeId;
    unlocked: boolean;
  }) => Promise<ActionResult>;
  matchConfirmation: { id: string; roomCode: string; message: string } | null;
  clearMatchConfirmation: () => void;
  adminSendWithdrawToPlayer: (params: {
    userId: string;
    enabled: boolean;
    amount?: number;
    currency?: Currency;
    creditBalance?: boolean;
    reason?: string;
  }) => Promise<ActionResult>;
  // Floating Admin SMS & Prize Chat
  smsMessages: AdminSmsMessage[];
  adminSmsMessages: AdminSmsMessage[];
  unreadSmsCount: number;
  unreadAdminSmsCount: number;
  smsDrawerOpen: boolean;
  setSmsDrawerOpen: (open: boolean) => void;
  smsSelectedAdminPlayerId: string;
  setSmsSelectedAdminPlayerId: (id: string) => void;
  sendPlayerSms: (text: string) => Promise<ActionResult>;
  markPlayerSmsRead: () => Promise<void>;
  adminSendSms: (params: { playerId: string; text: string }) => Promise<ActionResult>;
  adminAwardPrizeSms: (params: {
    playerId: string;
    currency: Currency;
    amount: number;
    reason?: string;
  }) => Promise<ActionResult>;
  adminMarkSmsRead: (playerId: string) => Promise<void>;
  // Payment Receiving Settings (Admin editable IBAN, Express, USDT)
  paymentSettings: PaymentSettings;
  updatePaymentSettings: (settings: Partial<PaymentSettings>) => Promise<ActionResult>;
  // Platform Percentages & Locked Theme Prices (Admin editable)
  platformConfig: PlatformConfig;
  updatePlatformConfig: (config: Partial<PlatformConfig>) => Promise<ActionResult>;
  getThemePrice: (themeId: BoardThemeId) => ThemePriceConfig;
  // Wallet Mode (Real vs Demo)
  walletMode: 'REAL' | 'DEMO';
  setWalletMode: (mode: 'REAL' | 'DEMO') => void;
  // Profile Editing
  updateProfile: (data: { name?: string; phone?: string; password?: string; avatar?: string }) => Promise<ActionResult>;
  // Web Push (PWA VAPID)
  pushAvailableOnServer: boolean;
  isPushSubscribed: boolean;
  pushBusy: boolean;
  pushError: string | null;
  isIOSDevice: boolean;
  isStandalonePWA: boolean;
  togglePushNotifications: (enable: boolean) => Promise<ActionResult>;
  // Admin PIN Protection
  isAdminUnlocked: boolean;
  unlockAdmin: (pin: string) => Promise<boolean>;
  lockAdmin: () => void;
  // Palanca Jet & Responsible Gaming (+18)
  jetState: PalancaJetPublicState | null;
  fetchJetState: () => Promise<PalancaJetPublicState | null>;
  placeJetBet: (params: {
    roundId: string;
    slot: 0 | 1;
    amount: number;
    isDemo: boolean;
    autoCashoutMultiplier: number | null;
  }) => Promise<ActionResult & { bet?: PalancaJetBet }>;
  cancelJetBet: (params: { roundId: string; slot: 0 | 1 }) => Promise<ActionResult>;
  cashoutJetBet: (params: {
    roundId: string;
    betId: string;
  }) => Promise<ActionResult & { bet?: PalancaJetBet; payout?: number }>;
  sendJetChat: (text: string) => void;
  verifyJetRound: (roundKey: string) => Promise<
    | {
        ok: true;
        round: {
          id: string;
          roundNumber: number;
          status: string;
          seedHash: string;
          serverSeed: string | null;
          crashPoint: number | null;
          houseEdgePercent: number;
          crashedAt: string | null;
        };
      }
    | { ok: false; error: string }
  >;
  updateResponsibleGaming: (params: {
    dailyEntryLimitKz?: number | null;
    dailyLossLimitKz?: number | null;
    selfExclusionHours?: number | null;
  }) => Promise<ActionResult>;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

const TOKEN_STORAGE_KEY = 'nti_auth_token';
const ADMIN_TOKEN_STORAGE_KEY = 'nti_admin_token';

const GUEST_USER: User = {
  id: '',
  name: 'Jogador',
  phone: '',
  email: '',
  avatar: 'futuristic:auto',
  role: 'player',
  category: 'Bronze',
  kzBalance: 0,
  usdtBalance: 0,
  demoKzBalance: 50000,
  demoUsdtBalance: 50,
  kzReserved: 0,
  usdtReserved: 0,
  dailyEntryLimitKz: null,
  dailyLossLimitKz: null,
  selfExcludedUntil: null,
  matchesPlayed: 0,
  wins: 0,
  losses: 0,
  totalEarnedKz: 0,
  totalEarnedUsdt: 0,
  totalLostKz: 0,
  totalLostUsdt: 0,
  unlockedThemes: ['classic'],
  selectedTheme: 'classic',
  isIdentityVerified: true,
  isAgeVerified: true,
  isSuspended: false,
  createdAt: ''
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  mcxEntity: '99412',
  mcxReference: '926020283',
  mcxPhone: '926020283',
  bankName: 'BFA',
  accountHolder: 'NEIDILSON FILIPE CHIHAMA DAS NEVES',
  iban: '0006.0000.8582.5409.3015.5',
  usdtAddress: 'TX9qK8x3k8wP29MNa9817ZbvxT69921b',
  usdtNetwork: 'TRC20',
  binancePayId: '849201948',
  bybitUid: '6291048'
};

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  winnerPercent: 75,
  commissionPercent: 25,
  themePrices: {
    classic: { priceKz: 0, priceUsdt: 0 },
    kingdoms: { priceKz: 15000, priceUsdt: 16 },
    football: { priceKz: 25000, priceUsdt: 27 },
    future: { priceKz: 20000, priceUsdt: 22 },
    gang: { priceKz: 18000, priceUsdt: 20 },
    egyptian: { priceKz: 22000, priceUsdt: 24 }
  },
  minWithdrawKz: 500,
  jetConfig: DEFAULT_JET_CONFIG
};

function readStoredToken(key: string): string | null {
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStoredToken(key: string, value: string | null) {
  try {
    if (value) {
      sessionStorage.setItem(key, value);
      localStorage.setItem(key, value);
    } else {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

async function apiJson<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number }> {
  try {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    const parsed = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: String(parsed.error || 'Erro ao comunicar com o servidor.')
      };
    }
    return { ok: true, data: parsed as T };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Sem ligação ao servidor. Tente novamente num instante.'
    };
  }
}

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authToken, setAuthToken] = useState<string | null>(() => readStoredToken(TOKEN_STORAGE_KEY));
  const [adminToken, setAdminToken] = useState<string | null>(() => readStoredToken(ADMIN_TOKEN_STORAGE_KEY));
  const [currentUser, setCurrentUser] = useState<User>(GUEST_USER);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(readStoredToken(TOKEN_STORAGE_KEY) || readStoredToken(ADMIN_TOKEN_STORAGE_KEY)));
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    try {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (
        tabParam === 'wallet' ||
        tabParam === 'rooms' ||
        tabParam === 'jet' ||
        tabParam === 'ranking' ||
        tabParam === 'support'
      ) {
        return tabParam;
      }
    } catch {
      // ignore
    }
    return 'dashboard';
  });
  const [isMuted, setIsMuted] = useState(false);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(() => Boolean(readStoredToken(ADMIN_TOKEN_STORAGE_KEY)));

  const [walletMode, setWalletModeState] = useState<'REAL' | 'DEMO'>(() => {
    try {
      return (sessionStorage.getItem('nti_wallet_mode') as 'REAL' | 'DEMO') || 'REAL';
    } catch {
      return 'REAL';
    }
  });

  const setWalletMode = (mode: 'REAL' | 'DEMO') => {
    setWalletModeState(mode);
    try {
      sessionStorage.setItem('nti_wallet_mode', mode);
    } catch {
      // ignore
    }
  };

  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryEntry[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [smsMessages, setSmsMessages] = useState<AdminSmsMessage[]>([]);
  const [adminSmsMessages, setAdminSmsMessages] = useState<AdminSmsMessage[]>([]);
  const [smsDrawerOpen, setSmsDrawerOpen] = useState<boolean>(false);
  const [smsSelectedAdminPlayerId, setSmsSelectedAdminPlayerId] = useState<string>('');
  const [withdrawModalOpen, setWithdrawModalOpen] = useState<boolean>(false);
  const [withdrawPrefill, setWithdrawPrefill] = useState<{
    currency?: Currency;
    amount?: number;
    fixedFromAdmin?: boolean;
  } | null>(null);
  const [withdrawClockMs, setWithdrawClockMs] = useState<number>(() => Date.now());
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [rankingList, setRankingList] = useState<RankingPlayer[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [jetState, setJetState] = useState<PalancaJetPublicState | null>(null);
  const [matchConfirmation, setMatchConfirmation] = useState<{
    id: string;
    roomCode: string;
    message: string;
  } | null>(null);
  const clearMatchConfirmation = useCallback(() => setMatchConfirmation(null), []);

  const [pushVapidPublicKey, setPushVapidPublicKey] = useState<string | null>(null);
  const [pushAvailableOnServer, setPushAvailableOnServer] = useState<boolean>(false);
  const [isPushSubscribed, setIsPushSubscribed] = useState<boolean>(false);
  const [pushBusy, setPushBusy] = useState<boolean>(false);
  const [pushError, setPushError] = useState<string | null>(null);

  const isIOSDevice =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const isStandalonePWA =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone));

  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserPresence[]>([]);
  const [guestConnectionsCount, setGuestConnectionsCount] = useState<number>(0);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('sala') || params.get('code');
      return code ? code.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  });

  const wsRef = useRef<WebSocket | null>(null);
  const roomsRef = useRef<Room[]>([]);
  const currentUserRef = useRef<User>(currentUser);
  const authTokenRef = useRef<string | null>(authToken);
  const adminTokenRef = useRef<string | null>(adminToken);
  const isAdminUnlockedRef = useRef<boolean>(isAdminUnlocked);
  const victorySoundPlayedRef = useRef<Set<string>>(new Set());
  const turnTimersRef = useRef<Record<string, number>>({});
  const timerListenersRef = useRef<Set<(roomId: string, seconds: number) => void>>(new Set());

  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    adminTokenRef.current = adminToken;
  }, [adminToken]);

  useEffect(() => {
    isAdminUnlockedRef.current = isAdminUnlocked;
  }, [isAdminUnlocked]);

  const getThemePrice = useCallback(
    (themeId: BoardThemeId): ThemePriceConfig => {
      return (
        platformConfig.themePrices[themeId] ||
        DEFAULT_PLATFORM_CONFIG.themePrices[themeId] || {
          priceKz: BOARD_THEMES[themeId]?.priceKz ?? 0,
          priceUsdt: BOARD_THEMES[themeId]?.priceUsdt ?? 0
        }
      );
    },
    [platformConfig.themePrices]
  );

  const getRoomTurnTimer = useCallback((roomId: string): number | undefined => {
    return turnTimersRef.current[roomId];
  }, []);

  const subscribeTurnTimer = useCallback((listener: (roomId: string, seconds: number) => void) => {
    timerListenersRef.current.add(listener);
    return () => {
      timerListenersRef.current.delete(listener);
    };
  }, []);

  const publishTurnTimer = useCallback((roomId: string, seconds: number) => {
    turnTimersRef.current[roomId] = seconds;
    timerListenersRef.current.forEach((fn) => fn(roomId, seconds));
  }, []);

  const clearRoomError = () => setRoomError(null);

  useEffect(() => {
    if (!currentUser.withdrawEnabled || !currentUser.withdrawExpiresAt) return;
    setWithdrawClockMs(Date.now());
    const id = setInterval(() => setWithdrawClockMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, [currentUser.withdrawEnabled, currentUser.withdrawExpiresAt]);

  const exchangeRate = {
    usdToKz: 915.5,
    updatedAt: 'Mercado Interbancário BNA',
    source: 'Banco Nacional de Angola (BNA)'
  };

  const applyNormalizedPlatformConfig = useCallback((srvCfg?: Partial<PlatformConfig>) => {
    if (!srvCfg) return;
    const rawMin = Number(srvCfg.minWithdrawKz);
    setPlatformConfig({
      winnerPercent: Number(srvCfg.winnerPercent) || DEFAULT_PLATFORM_CONFIG.winnerPercent,
      commissionPercent: Number(srvCfg.commissionPercent) || DEFAULT_PLATFORM_CONFIG.commissionPercent,
      themePrices: {
        ...DEFAULT_PLATFORM_CONFIG.themePrices,
        ...(srvCfg.themePrices || {})
      },
      minWithdrawKz:
        Number.isFinite(rawMin) && rawMin >= 100 ? Math.round(rawMin) : DEFAULT_PLATFORM_CONFIG.minWithdrawKz,
      jetConfig: sanitizeJetConfig(srvCfg.jetConfig)
    });
  }, []);

  const refreshRanking = useCallback(async () => {
    const res = await apiJson<{ ranking: RankingPlayer[] }>('/api/ranking');
    if (res.ok && Array.isArray(res.data.ranking)) {
      setRankingList(res.data.ranking);
    }
  }, []);

  const refreshAdminOverview = useCallback(async () => {
    const token = adminTokenRef.current;
    if (!token) return;
    const [res, onlineRes] = await Promise.all([
      apiJson<{ overview: AdminOverview }>('/api/admin/overview', { token }),
      apiJson<{ onlineUsers: OnlineUserPresence[]; guestConnections: number }>('/api/admin/online-users', { token })
    ]);
    if (res.ok && res.data.overview) {
      setAdminOverview(res.data.overview);
      if (Array.isArray(res.data.overview.smsMessages)) {
        setAdminSmsMessages(res.data.overview.smsMessages);
      }
    } else if (!res.ok && (res.status === 401 || res.status === 403)) {
      writeStoredToken(ADMIN_TOKEN_STORAGE_KEY, null);
      setAdminToken(null);
      setIsAdminUnlocked(false);
      setOnlineUsers([]);
      setGuestConnectionsCount(0);
      setAdminSmsMessages([]);
    }
    if (onlineRes.ok) {
      setOnlineUsers(onlineRes.data.onlineUsers || []);
      setGuestConnectionsCount(Number(onlineRes.data.guestConnections || 0));
    }
  }, []);

  // Hydrate public settings & existing session from PostgreSQL backend on mount
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      const [cfgRes, payRes, rankRes, jetRes] = await Promise.all([
        apiJson<{ config: PlatformConfig }>('/api/platform-config'),
        apiJson<{ paymentSettings: PaymentSettings }>('/api/payment-settings'),
        apiJson<{ ranking: RankingPlayer[] }>('/api/ranking'),
        apiJson<{ state: PalancaJetPublicState; jetConfig?: PlatformConfig['jetConfig'] }>('/api/jet/state')
      ]);

      if (cancelled) return;
      if (cfgRes.ok && cfgRes.data.config) {
        applyNormalizedPlatformConfig(cfgRes.data.config);
      }
      if (payRes.ok && payRes.data.paymentSettings) {
        setPaymentSettings(payRes.data.paymentSettings);
      }
      if (rankRes.ok && Array.isArray(rankRes.data.ranking)) {
        setRankingList(rankRes.data.ranking);
      }
      if (jetRes.ok && jetRes.data.state) {
        setJetState(jetRes.data.state);
      }

      const storedUserToken = readStoredToken(TOKEN_STORAGE_KEY);
      const storedAdminToken = readStoredToken(ADMIN_TOKEN_STORAGE_KEY);
      const sessionToken = storedUserToken || storedAdminToken;

      if (sessionToken) {
        const meRes = await apiJson<{
          user: User;
          transactions: Transaction[];
          matchHistory: MatchHistoryEntry[];
          notifications?: AppNotification[];
          smsMessages?: AdminSmsMessage[];
          supportTickets: SupportTicket[];
          paymentSettings: PaymentSettings;
          platformConfig: PlatformConfig;
        }>('/api/me', { token: sessionToken });

        if (!cancelled && meRes.ok && meRes.data.user) {
          setCurrentUser({
            ...meRes.data.user,
            role: storedAdminToken && !storedUserToken ? 'admin' : meRes.data.user.role
          });
          setTransactions(meRes.data.transactions || []);
          setMatchHistory(meRes.data.matchHistory || []);
          setNotifications(meRes.data.notifications || []);
          setSmsMessages(meRes.data.smsMessages || []);
          setSupportTickets(meRes.data.supportTickets || []);
          if (meRes.data.paymentSettings) setPaymentSettings(meRes.data.paymentSettings);
          if (meRes.data.platformConfig) applyNormalizedPlatformConfig(meRes.data.platformConfig);
          setIsLoggedIn(true);
          if (storedAdminToken) {
            setIsAdminUnlocked(true);
            if (!storedUserToken) setActiveTab('admin');
            const ovRes = await apiJson<{ overview: AdminOverview }>('/api/admin/overview', {
              token: storedAdminToken
            });
            if (!cancelled && ovRes.ok) {
              setAdminOverview(ovRes.data.overview);
              if (Array.isArray(ovRes.data.overview.smsMessages)) {
                setAdminSmsMessages(ovRes.data.overview.smsMessages);
              }
            }
          }
        } else if (!cancelled) {
          writeStoredToken(TOKEN_STORAGE_KEY, null);
          writeStoredToken(ADMIN_TOKEN_STORAGE_KEY, null);
          setAuthToken(null);
          setAdminToken(null);
          setIsAdminUnlocked(false);
          setIsLoggedIn(false);
        }
      }

      if (!cancelled) {
        setAuthLoading(false);
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [applyNormalizedPlatformConfig]);

  // Read-only check for VAPID availability & existing push subscription (never requests permission!)
  useEffect(() => {
    let cancelled = false;
    const checkPushState = async () => {
      const vapidRes = await apiJson<{ enabled: boolean; publicKey: string | null }>('/api/push/vapid-public-key');
      if (!cancelled && vapidRes.ok) {
        setPushAvailableOnServer(Boolean(vapidRes.data.enabled && vapidRes.data.publicKey));
        setPushVapidPublicKey(vapidRes.data.publicKey || null);
      }
      try {
        if (
          typeof window !== 'undefined' &&
          'serviceWorker' in navigator &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          const reg = await navigator.serviceWorker.getRegistration('/');
          const sub = await reg?.pushManager?.getSubscription();
          if (!cancelled) {
            setIsPushSubscribed(Boolean(sub));
          }
        }
      } catch {
        // ignore
      }
    };
    void checkPushState();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn]);

  // WebSocket Real-Time Multiplayer Connection
  useEffect(() => {
    let isDisposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 800;

    const connectWs = () => {
      if (isDisposed) return;
      const originUrl = new URL(window.location.origin);
      const protocol = originUrl.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${originUrl.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (isDisposed) return;
        setWsConnected(true);
        retryDelay = 800;
        ws.send(
          JSON.stringify({
            type: 'auth:hello',
            token: authTokenRef.current || adminTokenRef.current || undefined,
            adminToken: adminTokenRef.current || undefined
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data as string) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type || '');

        if (type === 'user:sync') {
          const srvUser = msg.user as User | undefined;
          if (srvUser) {
            setCurrentUser((prev) => ({
              ...srvUser,
              role: isAdminUnlockedRef.current && !authTokenRef.current ? 'admin' : srvUser.role
            }));
          }
          if (Array.isArray(msg.transactions)) {
            setTransactions(msg.transactions as Transaction[]);
          }
          if (Array.isArray(msg.matchHistory)) {
            setMatchHistory(msg.matchHistory as MatchHistoryEntry[]);
          }
          if (Array.isArray(msg.notifications)) {
            setNotifications(msg.notifications as AppNotification[]);
          }
          if (Array.isArray(msg.smsMessages)) {
            setSmsMessages(msg.smsMessages as AdminSmsMessage[]);
          }
          return;
        }

        if (type === 'notification:new') {
          const incoming = msg.notification as AppNotification | undefined;
          if (incoming && incoming.id) {
            soundManager.playCoin();
            setNotifications((prev) => (prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev]));
          }
          return;
        }

        if (type === 'sms:sync') {
          if (Array.isArray(msg.smsMessages)) {
            setSmsMessages(msg.smsMessages as AdminSmsMessage[]);
          }
          return;
        }

        if (type === 'admin:sms_all') {
          if (isAdminUnlockedRef.current && Array.isArray(msg.smsMessages)) {
            setAdminSmsMessages(msg.smsMessages as AdminSmsMessage[]);
          }
          return;
        }

        if (type === 'sms:new') {
          const incoming = msg.message as AdminSmsMessage | undefined;
          if (incoming && incoming.id) {
            if (incoming.playerId === currentUserRef.current.id) {
              if (incoming.senderRole === 'admin') {
                if (incoming.kind === 'prize') {
                  soundManager.playCoin();
                } else {
                  soundManager.playMessagePop();
                }
              }
              setSmsMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
            }
            if (isAdminUnlockedRef.current) {
              if (incoming.senderRole === 'player') {
                soundManager.playMessagePop();
              }
              setAdminSmsMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
            }
          }
          return;
        }

        if (type === 'support:sync') {
          if (Array.isArray(msg.supportTickets)) {
            setSupportTickets(msg.supportTickets as SupportTicket[]);
          }
          return;
        }

        if (type === 'payment:settings') {
          const ps = msg.paymentSettings as PaymentSettings | undefined;
          if (ps) setPaymentSettings(ps);
          return;
        }

        if (type === 'platform:config') {
          applyNormalizedPlatformConfig(msg.config as Partial<PlatformConfig> | undefined);
          return;
        }

        if (type === 'admin:refresh') {
          if (isAdminUnlockedRef.current) {
            void refreshAdminOverview();
          }
          return;
        }

        if (type === 'jet:state') {
          const incomingState = msg.state as PalancaJetPublicState | undefined;
          if (incomingState && incomingState.roundId) {
            setJetState(incomingState);
          }
          return;
        }

        if (type === 'jet:tick') {
          const tickRoundId = String(msg.roundId || '');
          const tickPhase = msg.phase as PalancaJetPublicState['phase'] | undefined;
          const tickMult = Number(msg.multiplier);
          const tickRemaining = Number(msg.bettingRemainingMs);
          const tickElapsed = Number(msg.elapsedMs);
          const tickNow = Number(msg.serverNowMs);
          if (!tickRoundId || !tickPhase) return;
          setJetState((prev) => {
            if (!prev || prev.roundId !== tickRoundId) return prev;
            return {
              ...prev,
              phase: tickPhase,
              multiplier: Number.isFinite(tickMult) ? tickMult : prev.multiplier,
              bettingRemainingMs: Number.isFinite(tickRemaining) ? tickRemaining : prev.bettingRemainingMs,
              elapsedMs: Number.isFinite(tickElapsed) ? tickElapsed : prev.elapsedMs,
              serverNowMs: Number.isFinite(tickNow) ? tickNow : prev.serverNowMs
            };
          });
          return;
        }

        if (type === 'jet:bets') {
          const betsRoundId = String(msg.roundId || '');
          const nextBets = msg.bets as PalancaJetBet[] | undefined;
          if (!betsRoundId || !Array.isArray(nextBets)) return;
          setJetState((prev) => {
            if (!prev || prev.roundId !== betsRoundId) return prev;
            return { ...prev, bets: nextBets };
          });
          return;
        }

        if (type === 'jet:chat') {
          const incomingMsg = msg.message as PalancaJetChatMessage | undefined;
          if (!incomingMsg || !incomingMsg.id) return;
          if (incomingMsg.userId !== currentUserRef.current.id) {
            soundManager.playMessagePop();
          }
          setJetState((prev) => {
            if (!prev) return prev;
            if (prev.chat.some((c) => c.id === incomingMsg.id)) return prev;
            return { ...prev, chat: [...prev.chat.slice(-49), incomingMsg] };
          });
          return;
        }

        if (type === 'admin:online_users') {
          if (isAdminUnlockedRef.current || adminTokenRef.current) {
            setOnlineUsers((msg.onlineUsers as OnlineUserPresence[]) || []);
            setGuestConnectionsCount(Number(msg.guestConnections || 0));
          }
          return;
        }

        if (type === 'rooms:list') {
          const list = (msg.rooms as Room[]) || [];
          for (const r of list) {
            publishTurnTimer(r.id, r.boardState.turnTimer);
          }
          setRooms(list);
          if (typeof msg.onlineCount === 'number') {
            setOnlineCount(msg.onlineCount);
          }
          return;
        }

        if (type === 'room:joined') {
          const joinedRoom = msg.room as Room;
          publishTurnTimer(joinedRoom.id, joinedRoom.boardState.turnTimer);
          setRooms((prev) => {
            const exists = prev.some((r) => r.id === joinedRoom.id);
            return exists ? prev.map((r) => (r.id === joinedRoom.id ? joinedRoom : r)) : [joinedRoom, ...prev];
          });
          setSelectedRoomId(joinedRoom.id);
          setActiveTab('game');
          setRoomError(null);
          return;
        }

        if (type === 'match:confirmed') {
          const message = String(msg.message || 'Aposta confirmada e partida iniciada!');
          const roomCode = String(msg.roomCode || '');
          soundManager.playCoin();
          setMatchConfirmation({
            id: `mc_${Date.now()}`,
            roomCode,
            message
          });
          return;
        }

        if (type === 'room:state') {
          const updatedRoom = msg.room as Room;
          publishTurnTimer(updatedRoom.id, updatedRoom.boardState.turnTimer);
          const prevRoom = roomsRef.current.find((r) => r.id === updatedRoom.id);

          const activeSlot = updatedRoom.players.find((p) => p.color === updatedRoom.boardState.currentTurnColor);
          if (
            updatedRoom.boardState.isRolling &&
            !prevRoom?.boardState.isRolling &&
            activeSlot?.userId !== currentUserRef.current.id
          ) {
            soundManager.playDiceRoll();
          }
          if (
            updatedRoom.boardState.captureEvent &&
            updatedRoom.boardState.captureEvent.text !== prevRoom?.boardState.captureEvent?.text
          ) {
            const roomTheme =
              updatedRoom.boardTheme || currentUserRef.current.selectedTheme || 'classic';
            const skill = getBaseCaptureSkill(
              roomTheme,
              updatedRoom.boardState.captureEvent.captorColor
            );
            soundManager.playCaptureSkill(skill.kind);
          }
          if (updatedRoom.chat.length > (prevRoom?.chat.length || 0)) {
            const lastMsg = updatedRoom.chat[updatedRoom.chat.length - 1];
            if (lastMsg && lastMsg.userId !== currentUserRef.current.id) {
              soundManager.playMessagePop();
            }
          }

          if (updatedRoom.boardState.winner && !prevRoom?.boardState.winner) {
            const mySlot = updatedRoom.players.find((p) => p.userId === currentUserRef.current.id);
            const winKey = `${updatedRoom.id}_${updatedRoom.boardState.winner}_${updatedRoom.players.map((p) => p.pieces.map((pc) => pc.position).join(',')).join('|')}`;
            if (mySlot && mySlot.color === updatedRoom.boardState.winner && !victorySoundPlayedRef.current.has(winKey)) {
              victorySoundPlayedRef.current.add(winKey);
              soundManager.playVictory();
            }
            void refreshRanking();
          }

          setRooms((prev) => {
            const exists = prev.some((r) => r.id === updatedRoom.id);
            return exists ? prev.map((r) => (r.id === updatedRoom.id ? updatedRoom : r)) : [updatedRoom, ...prev];
          });
          return;
        }

        if (type === 'room:tick') {
          const tickRoomId = String(msg.roomId || '');
          const nextTimer = Number(msg.turnTimer);
          if (!tickRoomId || !Number.isFinite(nextTimer)) return;
          publishTurnTimer(tickRoomId, nextTimer);
          return;
        }

        if (type === 'error') {
          setRoomError(String(msg.message || 'Erro na sala multiplayer.'));
        }
      };

      ws.onclose = () => {
        if (isDisposed) return;
        setWsConnected(false);
        reconnectTimer = setTimeout(() => {
          retryDelay = Math.min(5000, retryDelay * 1.5);
          connectWs();
        }, retryDelay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      isDisposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [applyNormalizedPlatformConfig, publishTurnTimer, refreshAdminOverview, refreshRanking]);

  // Re-sync WS session whenever token/adminToken changes
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'auth:hello',
          token: authToken || adminToken || undefined,
          adminToken: adminToken || undefined
        })
      );
    }
  }, [authToken, adminToken]);

  // Auto-join room from invite URL (?sala=AO-XXXX) once logged in & connected
  useEffect(() => {
    if (isLoggedIn && wsConnected && pendingInviteCode) {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:join_by_code', code: pendingInviteCode }));
        setPendingInviteCode(null);
        try {
          window.history.replaceState({}, '', window.location.pathname);
        } catch {
          // ignore
        }
      }
    }
  }, [isLoggedIn, wsConnected, pendingInviteCode]);

  // Init sound
  useEffect(() => {
    soundManager.init();
    setIsMuted(soundManager.isMuted);
  }, []);

  const toggleSound = () => {
    const next = !isMuted;
    soundManager.setMuted(next);
    setIsMuted(next);
  };

  // ---------- Auth Actions (PostgreSQL Backend) ----------

  const register = async (data: {
    name: string;
    phone: string;
    email?: string;
    password: string;
  }): Promise<ActionResult> => {
    const res = await apiJson<{
      user: User;
      token: string;
      transactions: Transaction[];
      matchHistory: MatchHistoryEntry[];
      notifications?: AppNotification[];
      smsMessages?: AdminSmsMessage[];
      supportTickets: SupportTicket[];
      paymentSettings: PaymentSettings;
      platformConfig: PlatformConfig;
    }>('/api/auth/register', { method: 'POST', body: data });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playCoin();
    writeStoredToken(TOKEN_STORAGE_KEY, res.data.token);
    setAuthToken(res.data.token);
    setCurrentUser(res.data.user);
    setTransactions(res.data.transactions || []);
    setMatchHistory(res.data.matchHistory || []);
    setNotifications(res.data.notifications || []);
    setSmsMessages(res.data.smsMessages || []);
    setSupportTickets(res.data.supportTickets || []);
    if (res.data.paymentSettings) setPaymentSettings(res.data.paymentSettings);
    if (res.data.platformConfig) applyNormalizedPlatformConfig(res.data.platformConfig);
    setIsLoggedIn(true);
    setActiveTab((prev) => (prev === 'wallet' ? 'wallet' : 'dashboard'));
    void refreshRanking();
    return { ok: true };
  };

  const login = async (params: { phone: string; password: string }): Promise<ActionResult> => {
    const res = await apiJson<{
      user: User;
      token: string;
      transactions: Transaction[];
      matchHistory: MatchHistoryEntry[];
      notifications?: AppNotification[];
      smsMessages?: AdminSmsMessage[];
      supportTickets: SupportTicket[];
      paymentSettings: PaymentSettings;
      platformConfig: PlatformConfig;
    }>('/api/auth/login', { method: 'POST', body: params });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playCoin();
    writeStoredToken(TOKEN_STORAGE_KEY, res.data.token);
    setAuthToken(res.data.token);
    setCurrentUser(res.data.user);
    setTransactions(res.data.transactions || []);
    setMatchHistory(res.data.matchHistory || []);
    setNotifications(res.data.notifications || []);
    setSmsMessages(res.data.smsMessages || []);
    setSupportTickets(res.data.supportTickets || []);
    if (res.data.paymentSettings) setPaymentSettings(res.data.paymentSettings);
    if (res.data.platformConfig) applyNormalizedPlatformConfig(res.data.platformConfig);
    setIsLoggedIn(true);
    setActiveTab((prev) => (prev === 'wallet' ? 'wallet' : 'dashboard'));
    void refreshRanking();
    return { ok: true };
  };

  const loginAdmin = async (pin: string): Promise<ActionResult> => {
    const res = await apiJson<{ token: string; user: User | null; userId?: string }>('/api/auth/admin', {
      method: 'POST',
      token: authToken || undefined,
      body: { pin }
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playCoin();
    writeStoredToken(ADMIN_TOKEN_STORAGE_KEY, res.data.token);
    adminTokenRef.current = res.data.token;
    isAdminUnlockedRef.current = true;
    setAdminToken(res.data.token);
    setIsAdminUnlocked(true);
    if (res.data.user) {
      setCurrentUser((prev) => {
        const nextUser: User = { ...(res.data.user || prev), role: 'admin' };
        currentUserRef.current = nextUser;
        return nextUser;
      });
    } else {
      setCurrentUser((prev) => {
        const nextUser: User = {
          ...prev,
          id: res.data.userId || 'admin_n',
          role: 'admin',
          name: 'Administrador N',
          avatar: 'futuristic:auto'
        };
        currentUserRef.current = nextUser;
        return nextUser;
      });
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'auth:hello',
          token: authTokenRef.current || res.data.token,
          adminToken: res.data.token
        })
      );
    }
    setIsLoggedIn(true);
    setActiveTab('admin');

    const [ovRes, onlineRes] = await Promise.all([
      apiJson<{ overview: AdminOverview }>('/api/admin/overview', {
        token: res.data.token
      }),
      apiJson<{ onlineUsers: OnlineUserPresence[]; guestConnections: number }>('/api/admin/online-users', {
        token: res.data.token
      })
    ]);
    if (ovRes.ok) {
      setAdminOverview(ovRes.data.overview);
      if (Array.isArray(ovRes.data.overview.smsMessages)) {
        setAdminSmsMessages(ovRes.data.overview.smsMessages);
      }
    }
    if (onlineRes.ok) {
      setOnlineUsers(onlineRes.data.onlineUsers || []);
      setGuestConnectionsCount(Number(onlineRes.data.guestConnections || 0));
    }

    return { ok: true };
  };

  const unlockAdmin = async (pin: string): Promise<boolean> => {
    const res = await loginAdmin(pin);
    return res.ok;
  };

  const lockAdmin = () => {
    writeStoredToken(ADMIN_TOKEN_STORAGE_KEY, null);
    setAdminToken(null);
    setIsAdminUnlocked(false);
    setAdminOverview(null);
    setAdminSmsMessages([]);
    setOnlineUsers([]);
    setGuestConnectionsCount(0);
    if (!authToken) {
      setIsLoggedIn(false);
      setCurrentUser(GUEST_USER);
      try {
        sessionStorage.setItem('nti_auth_mode', 'admin');
      } catch {
        // ignore
      }
    } else {
      setCurrentUser((u) => ({ ...u, role: 'player' }));
      setActiveTab('dashboard');
    }
  };

  const logout = () => {
    if (selectedRoomId) {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'room:leave', roomId: selectedRoomId }));
      }
    }
    writeStoredToken(TOKEN_STORAGE_KEY, null);
    writeStoredToken(ADMIN_TOKEN_STORAGE_KEY, null);
    setAuthToken(null);
    setAdminToken(null);
    setIsLoggedIn(false);
    setIsAdminUnlocked(false);
    setAdminOverview(null);
    setAdminSmsMessages([]);
    setSmsMessages([]);
    setSmsDrawerOpen(false);
    setOnlineUsers([]);
    setGuestConnectionsCount(0);
    setCurrentUser(GUEST_USER);
    setTransactions([]);
    setMatchHistory([]);
    setNotifications([]);
    setSupportTickets([]);
    setSelectedRoomId('');
    try {
      sessionStorage.setItem('nti_auth_mode', 'login');
    } catch {
      // ignore
    }
    setActiveTab('dashboard');
  };

  const switchRole = (role: 'player' | 'admin') => {
    setCurrentUser((prev) => ({ ...prev, role }));
  };

  const updateProfile = async (data: {
    name?: string;
    phone?: string;
    password?: string;
    avatar?: string;
  }): Promise<ActionResult> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ user: User }>('/api/me', {
      method: 'PATCH',
      token,
      body: data
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playCoin();
    setCurrentUser(res.data.user);
    return { ok: true };
  };

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) || null;

  const sendWs = (payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    setRoomError('A ligar ao servidor online... Tente novamente num instante.');
    return false;
  };

  // ---------- Gameplay Actions ----------

  const rollDice = (options?: { instant?: boolean }) => {
    if (!selectedRoom || selectedRoom.status !== 'PLAYING') return;
    const mySlot = selectedRoom.players.find((p) => p.userId === currentUser.id);
    if (!mySlot || selectedRoom.boardState.currentTurnColor !== mySlot.color) return;
    if (selectedRoom.boardState.hasRolled || selectedRoom.boardState.isRolling) return;

    if (options?.instant) {
      soundManager.playDiceTap();
    } else {
      soundManager.playDiceRoll();
    }
    sendWs({ type: 'game:roll', roomId: selectedRoom.id, instant: Boolean(options?.instant) });
  };

  const movePiece = (pieceIndex: number) => {
    if (!selectedRoom || selectedRoom.status !== 'PLAYING') return;
    const mySlot = selectedRoom.players.find((p) => p.userId === currentUser.id);
    if (!mySlot || selectedRoom.boardState.currentTurnColor !== mySlot.color) return;
    if (!selectedRoom.boardState.hasRolled) return;
    if (!selectedRoom.boardState.eligiblePieces.includes(pieceIndex)) return;

    const targetPiece = mySlot.pieces.find((pc) => pc.id === pieceIndex);
    if (targetPiece) {
      const optimisticPos = getNextPosition(targetPiece, selectedRoom.boardState.diceValue);
      setRooms((prev) =>
        prev.map((r) =>
          r.id !== selectedRoom.id
            ? r
            : {
                ...r,
                players: r.players.map((p) =>
                  p.userId !== currentUser.id
                    ? p
                    : {
                        ...p,
                        pieces: p.pieces.map((pc) =>
                          pc.id === pieceIndex ? { ...pc, position: optimisticPos } : pc
                        )
                      }
                ),
                boardState: {
                  ...r.boardState,
                  hasRolled: false,
                  eligiblePieces: []
                }
              }
        )
      );
    }

    soundManager.playPieceMove();
    sendWs({ type: 'game:move', roomId: selectedRoom.id, pieceIndex });
  };

  const respondSurrenderOffer = (decision: 'continue' | 'accept_defeat') => {
    if (!selectedRoom || selectedRoom.status !== 'PLAYING') return;
    soundManager.playCoin();
    sendWs({ type: 'game:surrender_decision', roomId: selectedRoom.id, decision });
  };

  const selectBaseColor = (color: PlayerColor) => {
    if (!selectedRoom || selectedRoom.status !== 'WAITING') return;
    soundManager.playDiceTap();
    sendWs({ type: 'room:select_color', roomId: selectedRoom.id, color });
  };

  const selectBoardTheme = (themeId: BoardThemeId) => {
    const unlocked = currentUser.unlockedThemes || ['classic'];
    if (!unlocked.includes(themeId)) return;
    soundManager.playCoin();
    setCurrentUser((prev) => ({ ...prev, selectedTheme: themeId }));
    const token = authToken || adminToken;
    if (token) {
      void apiJson<{ user: User }>('/api/me', {
        method: 'PATCH',
        token,
        body: { selectedTheme: themeId }
      });
    }
    if (selectedRoom) {
      sendWs({ type: 'room:set_theme', roomId: selectedRoom.id, boardTheme: themeId });
    }
  };

  const requestThemeUnlock = async (params: {
    themeId: BoardThemeId;
    currency: Currency;
    method: PaymentMethod;
    reference: string;
    proofUrl?: string;
  }): Promise<ActionResult> => {
    const theme = BOARD_THEMES[params.themeId];
    if (!theme || theme.isFree) return { ok: false, error: 'Tabuleiro inválido.' };
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Inicie sessão primeiro.' };

    const dynamicPrice = getThemePrice(params.themeId);
    const amount = params.currency === 'KZ' ? dynamicPrice.priceKz : dynamicPrice.priceUsdt;

    const res = await apiJson<{ transaction: Transaction }>('/api/wallet/deposit', {
      method: 'POST',
      token,
      body: {
        type: 'THEME_UNLOCK',
        currency: params.currency,
        amount,
        method: params.method,
        reference: params.reference.trim(),
        proofUrl: params.proofUrl,
        themeId: theme.id,
        themeName: theme.name
      }
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playCoin();
    setTransactions((prev) => [res.data.transaction, ...prev]);
    return { ok: true };
  };

  const addBotToRoom = (difficulty?: BotDifficulty, roomIdOverride?: string) => {
    const targetRoomId = roomIdOverride || selectedRoom?.id;
    if (!targetRoomId) return;
    soundManager.playCoin();
    sendWs({ type: 'room:add_bot', roomId: targetRoomId, difficulty });
  };

  const setPlayerBotMode = (targetUserId: string, mode: 'off' | BotDifficulty, roomIdOverride?: string) => {
    const targetRoomId = roomIdOverride || selectedRoom?.id;
    if (!targetRoomId || !isAdminUnlocked) return;
    soundManager.playCoin();
    sendWs({
      type: 'room:set_player_bot_mode',
      roomId: targetRoomId,
      targetUserId,
      mode
    });
  };

  const setRoomBotMode = (mode: BotDifficulty, applyToAllPlayers = false, roomIdOverride?: string) => {
    const targetRoomId = roomIdOverride || selectedRoom?.id;
    if (!targetRoomId || !isAdminUnlocked) return;
    soundManager.playCoin();
    sendWs({
      type: 'room:set_room_bot_mode',
      roomId: targetRoomId,
      mode,
      applyToAllPlayers
    });
  };

  const spectateRoomAsAdmin = (roomId: string) => {
    if (!isAdminUnlocked || !roomId) return;
    setRoomError(null);
    sendWs({
      type: 'room:admin_spectate',
      roomId,
      adminToken: adminTokenRef.current || undefined
    });
  };

  const takeoverBotInRoom = (roomId: string, botUserId?: string) => {
    if (!isAdminUnlocked || !roomId) return;
    setRoomError(null);
    soundManager.playCoin();
    sendWs({
      type: 'room:admin_takeover_bot',
      roomId,
      botUserId,
      adminToken: adminTokenRef.current || undefined
    });
  };

  const releaseAdminSeatToBot = (roomIdOverride?: string) => {
    const targetRoomId = roomIdOverride || selectedRoom?.id;
    if (!isAdminUnlocked || !targetRoomId) return;
    setRoomError(null);
    soundManager.playCoin();
    sendWs({
      type: 'room:admin_release_to_bot',
      roomId: targetRoomId,
      adminToken: adminTokenRef.current || undefined
    });
  };

  const startMatch = () => {
    if (!selectedRoom) return;
    sendWs({ type: 'room:start', roomId: selectedRoom.id });
  };

  const restartMatch = (confirmForfeit?: boolean) => {
    if (!selectedRoom) return;
    soundManager.playDiceRoll();
    sendWs({ type: 'game:restart', roomId: selectedRoom.id, confirmForfeit: Boolean(confirmForfeit) });
  };

  const pauseMatch = () => {
    if (!selectedRoom) return;
    sendWs({ type: 'room:pause', roomId: selectedRoom.id });
  };

  const resumeMatch = () => {
    if (!selectedRoom) return;
    sendWs({ type: 'room:resume', roomId: selectedRoom.id });
  };

  const sendChatMessage = (text: string) => {
    if (!selectedRoom || !text.trim()) return;
    soundManager.playMessagePop();
    sendWs({ type: 'game:chat', roomId: selectedRoom.id, text: text.trim() });
  };

  const createRoom = (params: {
    name: string;
    maxPlayers: 2 | 3 | 4;
    currency: Currency;
    betAmount: number;
    isPrivate: boolean;
    withBots?: boolean;
    preferredColor?: PlayerColor;
    boardTheme?: BoardThemeId;
  }): string => {
    const isDemoMatch = walletMode === 'DEMO';
    const minAllowed = params.currency === 'USDT' ? LUDO_MIN_BET_USDT : LUDO_MIN_BET_KZ;

    if (!Number.isFinite(params.betAmount) || params.betAmount < minAllowed) {
      setRoomError(
        params.currency === 'USDT'
          ? `Valor mínimo de aposta: ${LUDO_MIN_BET_USDT} USDT`
          : `Valor mínimo de aposta: ${LUDO_MIN_BET_KZ} Kz`
      );
      return '';
    }

    const available = isDemoMatch
      ? params.currency === 'KZ'
        ? currentUser.demoKzBalance ?? 0
        : currentUser.demoUsdtBalance ?? 0
      : params.currency === 'KZ'
      ? currentUser.kzBalance
      : currentUser.usdtBalance;

    if (available < params.betAmount) {
      setRoomError('Saldo insuficiente');
      return '';
    }

    const unlocked = currentUser.unlockedThemes || ['classic'];
    const chosenTheme =
      params.boardTheme && unlocked.includes(params.boardTheme)
        ? params.boardTheme
        : currentUser.selectedTheme && unlocked.includes(currentUser.selectedTheme)
        ? currentUser.selectedTheme
        : 'classic';

    sendWs({
      type: 'room:create',
      name: params.name,
      maxPlayers: params.maxPlayers,
      currency: params.currency,
      betAmount: params.betAmount,
      isPrivate: params.isPrivate,
      withBots: Boolean(params.withBots),
      isDemo: isDemoMatch,
      preferredColor: params.preferredColor,
      boardTheme: chosenTheme
    });
    return 'pending';
  };

  const joinRoom = (roomId: string) => {
    setRoomError(null);
    sendWs({ type: 'room:join', roomId });
  };

  const joinRoomByCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setRoomError('Introduza o código da sala do seu amigo (ex: AO-4829).');
      return;
    }
    setRoomError(null);
    sendWs({ type: 'room:join_by_code', code: clean });
  };

  const leaveCurrentRoom = () => {
    if (selectedRoom) {
      sendWs({ type: 'room:leave', roomId: selectedRoom.id });
    }
    setSelectedRoomId('');
    setActiveTab('rooms');
  };

  const invitePlayerToRoom = async (query: string): Promise<ActionResult & { invitedUserName?: string }> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };
    if (!selectedRoom) return { ok: false, error: 'Nenhuma sala selecionada.' };
    const clean = query.trim();
    if (!clean) return { ok: false, error: 'Indique o nome ou telemóvel do jogador.' };

    const res = await apiJson<{ ok: boolean; invitedUserName: string }>(
      `/api/rooms/${encodeURIComponent(selectedRoom.id)}/invite`,
      {
        method: 'POST',
        token,
        body: { query: clean }
      }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playMessagePop();
    return { ok: true, invitedUserName: res.data.invitedUserName };
  };

  // ---------- Notifications & Web Push (VAPID) ----------

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const markNotificationsRead = useCallback(async (ids?: string[]) => {
    const token = authTokenRef.current || adminTokenRef.current;
    if (!token) return;
    const res = await apiJson<{ notifications: AppNotification[] }>('/api/notifications/read', {
      method: 'POST',
      token,
      body: ids && ids.length > 0 ? { ids } : {}
    });
    if (res.ok && Array.isArray(res.data.notifications)) {
      setNotifications(res.data.notifications);
    }
  }, []);

  const togglePushNotifications = async (enable: boolean): Promise<ActionResult> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Inicie sessão primeiro.' };
    setPushError(null);
    setPushBusy(true);

    try {
      if (!enable) {
        let endpoint: string | undefined;
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration('/');
            const sub = await reg?.pushManager?.getSubscription();
            if (sub) {
              endpoint = sub.endpoint;
              await sub.unsubscribe();
            }
          }
        } catch {
          // ignore local unsubscribe errors
        }
        await apiJson<{ ok: boolean }>('/api/push/unsubscribe', {
          method: 'POST',
          token,
          body: endpoint ? { endpoint } : {}
        });
        setIsPushSubscribed(false);
        return { ok: true };
      }

      if (isIOSDevice && !isStandalonePWA) {
        const msg =
          'No iPhone/iPad, instale primeiro a app no ecrã principal (Partilhar → Adicionar ao ecrã principal) para ativar notificações.';
        setPushError(msg);
        return { ok: false, error: msg };
      }

      if (
        typeof window === 'undefined' ||
        !('Notification' in window) ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window)
      ) {
        const msg = 'Este navegador não suporta notificações Push.';
        setPushError(msg);
        return { ok: false, error: msg };
      }

      let publicKey = pushVapidPublicKey;
      let enabledOnServer = pushAvailableOnServer;
      if (!publicKey) {
        const vapidRes = await apiJson<{ enabled: boolean; publicKey: string | null }>('/api/push/vapid-public-key');
        if (vapidRes.ok) {
          enabledOnServer = Boolean(vapidRes.data.enabled && vapidRes.data.publicKey);
          publicKey = vapidRes.data.publicKey || null;
          setPushAvailableOnServer(enabledOnServer);
          setPushVapidPublicKey(publicKey);
        }
      }

      if (!enabledOnServer || !publicKey) {
        const msg = 'Notificações Push temporariamente desativadas no servidor (chaves VAPID não configuradas).';
        setPushError(msg);
        return { ok: false, error: msg };
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        const msg = 'Permissão de notificações recusada. Ative-a nas definições do navegador.';
        setPushError(msg);
        return { ok: false, error: msg };
      }

      let reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) {
        reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      }
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
        const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
        const raw = window.atob(base64);
        const appServerKey = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) {
          appServerKey[i] = raw.charCodeAt(i);
        }
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey
        });
      }

      const subJson = sub.toJSON();
      const saveRes = await apiJson<{ ok: boolean }>('/api/push/subscribe', {
        method: 'POST',
        token,
        body: {
          endpoint: subJson.endpoint,
          keys: subJson.keys
        }
      });

      if (!saveRes.ok) {
        setPushError(saveRes.error);
        return { ok: false, error: saveRes.error };
      }

      soundManager.playCoin();
      setIsPushSubscribed(true);
      return { ok: true };
    } catch {
      const msg = 'Não foi possível configurar as notificações neste dispositivo.';
      setPushError(msg);
      return { ok: false, error: msg };
    } finally {
      setPushBusy(false);
    }
  };

  // ---------- Palanca Jet & Responsible Gaming (+18) ----------

  const fetchJetState = useCallback(async (): Promise<PalancaJetPublicState | null> => {
    const res = await apiJson<{ state: PalancaJetPublicState; jetConfig?: PlatformConfig['jetConfig'] }>(
      '/api/jet/state'
    );
    if (!res.ok || !res.data.state) return null;
    setJetState(res.data.state);
    if (res.data.jetConfig) {
      setPlatformConfig((prev) => ({
        ...prev,
        jetConfig: sanitizeJetConfig(res.data.jetConfig)
      }));
    }
    return res.data.state;
  }, []);

  const placeJetBet = async (params: {
    roundId: string;
    slot: 0 | 1;
    amount: number;
    isDemo: boolean;
    autoCashoutMultiplier: number | null;
  }): Promise<ActionResult & { bet?: PalancaJetBet }> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ bet: PalancaJetBet; user: User }>('/api/jet/bet', {
      method: 'POST',
      token,
      body: params
    });

    if (!res.ok) return { ok: false, error: res.error };

    soundManager.playCoin();
    if (res.data.user) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
    }
    if (res.data.bet) {
      setJetState((prev) => {
        if (!prev || prev.roundId !== params.roundId) return prev;
        const exists = prev.bets.some((b) => b.id === res.data.bet.id);
        return {
          ...prev,
          bets: exists ? prev.bets : [...prev.bets, res.data.bet]
        };
      });
    }
    return { ok: true, bet: res.data.bet };
  };

  const cancelJetBet = async (params: { roundId: string; slot: 0 | 1 }): Promise<ActionResult> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ user: User }>('/api/jet/cancel', {
      method: 'POST',
      token,
      body: params
    });

    if (!res.ok) return { ok: false, error: res.error };

    if (res.data.user) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
    }
    setJetState((prev) => {
      if (!prev || prev.roundId !== params.roundId) return prev;
      return {
        ...prev,
        bets: prev.bets.filter(
          (b) => !(b.userId === currentUserRef.current.id && b.slot === params.slot && b.status === 'PLACED')
        )
      };
    });
    return { ok: true };
  };

  const cashoutJetBet = async (params: {
    roundId: string;
    betId: string;
  }): Promise<ActionResult & { bet?: PalancaJetBet; payout?: number }> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ bet: PalancaJetBet; user: User; payout: number }>('/api/jet/cashout', {
      method: 'POST',
      token,
      body: params
    });

    if (!res.ok) return { ok: false, error: res.error };

    soundManager.playJetCashout();
    if (res.data.user) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
    }
    if (res.data.bet) {
      setJetState((prev) => {
        if (!prev || prev.roundId !== params.roundId) return prev;
        return {
          ...prev,
          bets: prev.bets.map((b) => (b.id === res.data.bet.id ? res.data.bet : b))
        };
      });
    }
    return { ok: true, bet: res.data.bet, payout: res.data.payout };
  };

  const sendJetChat = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    soundManager.playMessagePop();
    sendWs({ type: 'jet:chat', text: clean });
  };

  const verifyJetRound = useCallback(async (roundKey: string) => {
    const clean = roundKey.trim();
    if (!clean) return { ok: false as const, error: 'Indique o número ou ID da ronda.' };
    const res = await apiJson<{
      round: {
        id: string;
        roundNumber: number;
        status: string;
        seedHash: string;
        serverSeed: string | null;
        crashPoint: number | null;
        houseEdgePercent: number;
        crashedAt: string | null;
      };
    }>(`/api/jet/verify/${encodeURIComponent(clean)}`);
    if (!res.ok || !res.data.round) {
      return { ok: false as const, error: res.ok ? 'Ronda não encontrada.' : res.error };
    }
    return { ok: true as const, round: res.data.round };
  }, []);

  const updateResponsibleGaming = async (params: {
    dailyEntryLimitKz?: number | null;
    dailyLossLimitKz?: number | null;
    selfExclusionHours?: number | null;
  }): Promise<ActionResult> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ user: User }>('/api/me/responsible-gaming', {
      method: 'PATCH',
      token,
      body: params
    });

    if (!res.ok) return { ok: false, error: res.error };

    soundManager.playCoin();
    setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
    return { ok: true };
  };

  // ---------- Financial Requests (100% Server-Authoritative) ----------

  const requestDeposit = async (params: {
    currency: Currency;
    amount: number;
    method: PaymentMethod;
    network?: string;
    reference?: string;
    proofUrl?: string;
  }): Promise<ActionResult> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ transaction: Transaction }>('/api/wallet/deposit', {
      method: 'POST',
      token,
      body: {
        type: 'DEPOSIT',
        currency: params.currency,
        amount: params.amount,
        method: params.method,
        network: params.network,
        reference: params.reference,
        proofUrl: params.proofUrl
      }
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playCoin();
    setTransactions((prev) => [res.data.transaction, ...prev]);
    return { ok: true };
  };

  const requestWithdrawal = async (params: {
    currency: Currency;
    amount: number;
    method: PaymentMethod;
    destination: string;
    network?: string;
  }): Promise<ActionResult & { transaction?: Transaction }> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ user: User; transaction: Transaction }>('/api/wallet/withdraw', {
      method: 'POST',
      token,
      body: params
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playCoin();
    if (res.data.user) {
      setCurrentUser(res.data.user);
    }
    setTransactions((prev) => [res.data.transaction, ...prev]);
    return { ok: true, transaction: res.data.transaction };
  };

  const openWithdrawModal = useCallback(
    (prefill?: { currency?: Currency; amount?: number; fixedFromAdmin?: boolean }) => {
      setWithdrawPrefill(prefill || null);
      setWithdrawModalOpen(true);
    },
    []
  );

  const closeWithdrawModal = useCallback(() => {
    setWithdrawModalOpen(false);
    setWithdrawPrefill(null);
  }, []);

  const canQuickWithdraw =
    isLoggedIn &&
    Boolean(currentUser.withdrawEnabled) &&
    Number(currentUser.withdrawAllowedAmount || 0) > 0 &&
    (!currentUser.withdrawExpiresAt ||
      withdrawClockMs < new Date(currentUser.withdrawExpiresAt).getTime());

  // ---------- Support ----------

  const sendSupportMessage = async (text: string, subject?: string): Promise<ActionResult> => {
    const token = authToken || adminToken;
    if (!token) return { ok: false, error: 'Sessão expirada.' };

    const res = await apiJson<{ ticket: SupportTicket; supportTickets: SupportTicket[] }>(
      '/api/support/message',
      {
        method: 'POST',
        token,
        body: { text, subject }
      }
    );

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    soundManager.playMessagePop();
    setSupportTickets(res.data.supportTickets || []);
    return { ok: true };
  };

  // ---------- Admin Actions (100% Server-Authoritative) ----------

  const adminApproveDeposit = async (txId: string): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ transaction: Transaction; overview: AdminOverview }>(
      `/api/admin/deposits/${encodeURIComponent(txId)}/approve`,
      { method: 'POST', token: adminToken }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    return { ok: true };
  };

  const adminRejectDeposit = async (txId: string): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ transaction: Transaction; overview: AdminOverview }>(
      `/api/admin/deposits/${encodeURIComponent(txId)}/reject`,
      { method: 'POST', token: adminToken }
    );
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data.overview) setAdminOverview(res.data.overview);
    return { ok: true };
  };

  const adminApproveWithdrawal = async (txId: string): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ transaction: Transaction; overview: AdminOverview }>(
      `/api/admin/withdrawals/${encodeURIComponent(txId)}/approve`,
      { method: 'POST', token: adminToken }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    return { ok: true };
  };

  const adminRejectWithdrawal = async (txId: string): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ transaction: Transaction; overview: AdminOverview }>(
      `/api/admin/withdrawals/${encodeURIComponent(txId)}/reject`,
      { method: 'POST', token: adminToken }
    );
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data.overview) setAdminOverview(res.data.overview);
    return { ok: true };
  };

  const adminReplySupport = async (ticketId: string, text: string): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ ticket: SupportTicket; overview: AdminOverview }>(
      `/api/admin/support/${encodeURIComponent(ticketId)}/reply`,
      { method: 'POST', token: adminToken, body: { text } }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playMessagePop();
    if (res.data.overview) setAdminOverview(res.data.overview);
    return { ok: true };
  };

  const adminGrantBonus = async (params: {
    userId: string;
    currency: Currency;
    amount: number;
    reason?: string;
  }): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{
      user: User;
      transaction: Transaction;
      notification: AppNotification;
      overview: AdminOverview;
    }>(`/api/admin/users/${encodeURIComponent(params.userId)}/bonus`, {
      method: 'POST',
      token: adminToken,
      body: {
        currency: params.currency,
        amount: params.amount,
        reason: params.reason
      }
    });
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    if (res.data.user && res.data.user.id === currentUser.id) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
      if (res.data.transaction) {
        setTransactions((prev) =>
          prev.some((t) => t.id === res.data.transaction.id) ? prev : [res.data.transaction, ...prev]
        );
      }
    }
    return { ok: true };
  };

  const adminToggleUserSuspension = async (userId: string): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ user: User; overview: AdminOverview }>(
      `/api/admin/users/${encodeURIComponent(userId)}/suspend`,
      { method: 'POST', token: adminToken }
    );
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data.overview) setAdminOverview(res.data.overview);
    return { ok: true };
  };

  const adminSetUserBotDifficulty = async (
    userId: string,
    difficulty: BotDifficulty
  ): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ user: User; overview: AdminOverview }>(
      `/api/admin/users/${encodeURIComponent(userId)}/bot-difficulty`,
      { method: 'PATCH', token: adminToken, body: { difficulty } }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    return { ok: true };
  };

  const adminSetUserCategory = async (
    userId: string,
    category: PlayerCategory
  ): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ user: User; overview: AdminOverview }>(
      `/api/admin/users/${encodeURIComponent(userId)}/category`,
      { method: 'PATCH', token: adminToken, body: { category } }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    void refreshRanking();
    return { ok: true };
  };

  const adminAdjustPlayerEarnings = async (params: {
    userId: string;
    newEarnedKz: number;
    newKzBalance?: number;
    newWins?: number;
    reason?: string;
    invalidateMatchIds?: string[];
  }): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ user: User; overview: AdminOverview }>(
      `/api/admin/users/${encodeURIComponent(params.userId)}/adjust-earnings`,
      {
        method: 'POST',
        token: adminToken,
        body: {
          newEarnedKz: params.newEarnedKz,
          newKzBalance: params.newKzBalance,
          newWins: params.newWins,
          reason: params.reason,
          invalidateMatchIds: params.invalidateMatchIds
        }
      }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    if (res.data.user && res.data.user.id === currentUserRef.current.id) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
    }
    void refreshRanking();
    return { ok: true };
  };

  const adminSetMatchInvalidity = async (params: {
    matchId: string;
    isInvalid: boolean;
    reason?: string;
  }): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ match: MatchHistoryEntry; overview: AdminOverview }>(
      `/api/admin/matches/${encodeURIComponent(params.matchId)}/invalidate`,
      {
        method: 'POST',
        token: adminToken,
        body: {
          isInvalid: params.isInvalid,
          reason: params.reason
        }
      }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    void refreshRanking();
    return { ok: true };
  };

  const adminTogglePlayerTheme = async (params: {
    userId: string;
    themeId: BoardThemeId;
    unlocked: boolean;
  }): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ user: User; overview: AdminOverview }>(
      `/api/admin/users/${encodeURIComponent(params.userId)}/themes`,
      {
        method: 'POST',
        token: adminToken,
        body: {
          themeId: params.themeId,
          unlocked: params.unlocked
        }
      }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    if (res.data.user && res.data.user.id === currentUserRef.current.id) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
    }
    return { ok: true };
  };

  const adminSendWithdrawToPlayer = async (params: {
    userId: string;
    enabled: boolean;
    amount?: number;
    currency?: Currency;
    creditBalance?: boolean;
    reason?: string;
  }): Promise<ActionResult> => {
    const token = adminTokenRef.current;
    if (!token) return { ok: false, error: 'Sessão administrativa expirada.' };

    const res = await apiJson<{
      user: User;
      smsMessages: AdminSmsMessage[];
      overview: AdminOverview;
    }>(`/api/admin/users/${encodeURIComponent(params.userId)}/withdraw-access`, {
      method: 'POST',
      token,
      body: {
        enabled: params.enabled,
        amount: params.amount,
        currency: params.currency,
        creditBalance: Boolean(params.creditBalance),
        reason: params.reason
      }
    });
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    if (Array.isArray(res.data.smsMessages)) {
      setAdminSmsMessages(res.data.smsMessages);
    }
    if (res.data.user && res.data.user.id === currentUserRef.current.id) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
    }
    return { ok: true };
  };

  const updatePaymentSettings = async (newSettings: Partial<PaymentSettings>): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ paymentSettings: PaymentSettings }>('/api/admin/payment-settings', {
      method: 'PUT',
      token: adminToken,
      body: newSettings
    });
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    setPaymentSettings(res.data.paymentSettings);
    return { ok: true };
  };

  const updatePlatformConfig = async (incoming: Partial<PlatformConfig>): Promise<ActionResult> => {
    if (!adminToken) return { ok: false, error: 'Sessão administrativa expirada.' };
    const res = await apiJson<{ config: PlatformConfig }>('/api/admin/platform-config', {
      method: 'PUT',
      token: adminToken,
      body: incoming
    });
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playCoin();
    applyNormalizedPlatformConfig(res.data.config);
    return { ok: true };
  };

  // ---------- Floating Admin SMS & Prize Chat ----------

  const unreadSmsCount = smsMessages.filter((m) => m.senderRole === 'admin' && !m.readByPlayer).length;
  const unreadAdminSmsCount = adminSmsMessages.filter((m) => m.senderRole === 'player' && !m.readByAdmin).length;

  const sendPlayerSms = async (text: string): Promise<ActionResult> => {
    const token = authTokenRef.current || adminTokenRef.current;
    if (!token) return { ok: false, error: 'Sessão expirada.' };
    const clean = text.trim();
    if (!clean) return { ok: false, error: 'Escreva uma mensagem SMS.' };

    const res = await apiJson<{ message: AdminSmsMessage; smsMessages: AdminSmsMessage[] }>('/api/sms/send', {
      method: 'POST',
      token,
      body: { text: clean }
    });
    if (!res.ok) return { ok: false, error: res.error };

    soundManager.playMessagePop();
    if (Array.isArray(res.data.smsMessages)) {
      setSmsMessages(res.data.smsMessages);
    } else if (res.data.message) {
      setSmsMessages((prev) =>
        prev.some((m) => m.id === res.data.message.id) ? prev : [...prev, res.data.message]
      );
    }
    return { ok: true };
  };

  const markPlayerSmsRead = useCallback(async () => {
    const token = authTokenRef.current || adminTokenRef.current;
    if (!token) return;
    const res = await apiJson<{ smsMessages: AdminSmsMessage[] }>('/api/sms/read', {
      method: 'POST',
      token,
      body: {}
    });
    if (res.ok && Array.isArray(res.data.smsMessages)) {
      setSmsMessages(res.data.smsMessages);
    }
  }, []);

  const adminSendSms = async (params: { playerId: string; text: string }): Promise<ActionResult> => {
    const token = adminTokenRef.current;
    if (!token) return { ok: false, error: 'Sessão administrativa expirada.' };
    const clean = params.text.trim();
    if (!clean) return { ok: false, error: 'Escreva a mensagem SMS.' };

    const res = await apiJson<{ messages: AdminSmsMessage[]; smsMessages: AdminSmsMessage[] }>(
      '/api/admin/sms/send',
      {
        method: 'POST',
        token,
        body: { playerId: params.playerId, text: clean }
      }
    );
    if (!res.ok) return { ok: false, error: res.error };
    soundManager.playMessagePop();
    if (Array.isArray(res.data.smsMessages)) {
      setAdminSmsMessages(res.data.smsMessages);
    }
    return { ok: true };
  };

  const adminAwardPrizeSms = async (params: {
    playerId: string;
    currency: Currency;
    amount: number;
    reason?: string;
  }): Promise<ActionResult> => {
    const token = adminTokenRef.current;
    if (!token) return { ok: false, error: 'Sessão administrativa expirada.' };

    const res = await apiJson<{
      user: User;
      transaction: Transaction;
      message: AdminSmsMessage | null;
      smsMessages: AdminSmsMessage[];
      overview: AdminOverview;
    }>('/api/admin/sms/award', {
      method: 'POST',
      token,
      body: params
    });
    if (!res.ok) return { ok: false, error: res.error };

    soundManager.playCoin();
    if (res.data.overview) setAdminOverview(res.data.overview);
    if (Array.isArray(res.data.smsMessages)) {
      setAdminSmsMessages(res.data.smsMessages);
    }
    if (res.data.user && res.data.user.id === currentUserRef.current.id) {
      setCurrentUser((prev) => ({ ...res.data.user, role: prev.role }));
      if (res.data.transaction) {
        setTransactions((prev) =>
          prev.some((t) => t.id === res.data.transaction.id) ? prev : [res.data.transaction, ...prev]
        );
      }
    }
    return { ok: true };
  };

  const adminMarkSmsRead = useCallback(async (playerId: string) => {
    const token = adminTokenRef.current;
    if (!token || !playerId) return;
    setAdminSmsMessages((prev) =>
      prev.map((m) => (m.playerId === playerId && !m.readByAdmin ? { ...m, readByAdmin: true } : m))
    );
    await apiJson<{ ok: boolean }>(`/api/admin/sms/read/${encodeURIComponent(playerId)}`, {
      method: 'POST',
      token,
      body: {}
    });
  }, []);

  return (
    <GameContext.Provider
      value={{
        currentUser,
        isLoggedIn,
        authLoading,
        activeTab,
        setActiveTab,
        selectedRoom,
        rooms,
        onlineCount,
        wsConnected,
        roomError,
        clearRoomError,
        pendingInviteCode,
        transactions,
        matchHistory,
        notifications,
        unreadNotificationsCount,
        markNotificationsRead,
        supportTickets,
        rankingList,
        refreshRanking,
        adminOverview,
        onlineUsers,
        guestConnectionsCount,
        refreshAdminOverview,
        exchangeRate,
        isMuted,
        toggleSound,
        register,
        login,
        loginAdmin,
        logout,
        switchRole,
        createRoom,
        joinRoom,
        joinRoomByCode,
        invitePlayerToRoom,
        selectBaseColor,
        selectBoardTheme,
        requestThemeUnlock,
        addBotToRoom,
        setPlayerBotMode,
        setRoomBotMode,
        spectateRoomAsAdmin,
        takeoverBotInRoom,
        releaseAdminSeatToBot,
        startMatch,
        leaveCurrentRoom,
        restartMatch,
        pauseMatch,
        resumeMatch,
        rollDice,
        movePiece,
        respondSurrenderOffer,
        getRoomTurnTimer,
        subscribeTurnTimer,
        sendChatMessage,
        requestDeposit,
        requestWithdrawal,
        sendSupportMessage,
        adminApproveDeposit,
        adminRejectDeposit,
        adminApproveWithdrawal,
        adminRejectWithdrawal,
        adminGrantBonus,
        adminReplySupport,
        adminToggleUserSuspension,
        adminSetUserBotDifficulty,
        adminSetUserCategory,
        adminAdjustPlayerEarnings,
        adminSetMatchInvalidity,
        adminTogglePlayerTheme,
        matchConfirmation,
        clearMatchConfirmation,
        isAdminUnlocked,
        unlockAdmin,
        lockAdmin,
        paymentSettings,
        updatePaymentSettings,
        platformConfig,
        updatePlatformConfig,
        getThemePrice,
        walletMode,
        setWalletMode,
        updateProfile,
        pushAvailableOnServer,
        isPushSubscribed,
        pushBusy,
        pushError,
        isIOSDevice,
        isStandalonePWA,
        togglePushNotifications,
        jetState,
        fetchJetState,
        placeJetBet,
        cancelJetBet,
        cashoutJetBet,
        sendJetChat,
        verifyJetRound,
        updateResponsibleGaming,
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
        withdrawModalOpen,
        withdrawPrefill,
        openWithdrawModal,
        closeWithdrawModal,
        adminSendWithdrawToPlayer
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
};
