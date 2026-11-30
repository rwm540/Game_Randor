import { DifficultyLevel, LanguageCode, ResourceNodeKind, TerrainBiome } from '../game/types';

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  shortLabel: string;
  dir: 'rtl' | 'ltr';
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'fa', nativeLabel: 'فارسی', shortLabel: 'FA', dir: 'rtl' },
  { code: 'en', nativeLabel: 'English', shortLabel: 'EN', dir: 'ltr' },
  { code: 'ru', nativeLabel: 'Русский', shortLabel: 'RU', dir: 'ltr' },
  { code: 'uk', nativeLabel: 'Українська', shortLabel: 'UK', dir: 'ltr' },
  { code: 'zh', nativeLabel: '中文', shortLabel: 'ZH', dir: 'ltr' },
  { code: 'ja', nativeLabel: '日本語', shortLabel: 'JA', dir: 'ltr' },
  { code: 'de', nativeLabel: 'Deutsch', shortLabel: 'DE', dir: 'ltr' },
];

export const DEFAULT_LANGUAGE: LanguageCode = 'fa';

export function isValidLanguage(raw: unknown): raw is LanguageCode {
  return (
    raw === 'fa' ||
    raw === 'en' ||
    raw === 'ru' ||
    raw === 'uk' ||
    raw === 'zh' ||
    raw === 'ja' ||
    raw === 'de'
  );
}

export function getLanguageDir(lang: LanguageCode): 'rtl' | 'ltr' {
  return lang === 'fa' ? 'rtl' : 'ltr';
}

export interface TranslationBundle {
  brandTitle: string;
  brandSubtitle: string;
  breathingTag: string;
  hardTag: string;
  platformTag: string;
  chooseFlag: string;
  dynamicWorldHint: string;
  difficultyTitle: string;
  diffNormal: string;
  diffHard: string;
  diffBrutal: string;
  demoHeading: string;
  demoBadge: string;
  demoDesc: string;
  demoUsernameLabel: string;
  demoEnemyLabel: string;
  startDemoBtn: string;
  water: string;
  wheat: string;
  wood: string;
  stone: string;
  army: string;
  enemiesLabel: string;
  gameDollarsLabel: string;
  house: string;
  apartment: string;
  barracks: string;
  farm: string;
  quarry: string;
  wall: string;
  trench: string;
  demolishBtn: string;
  missile1: string;
  missile2: string;
  missile3: string;
  missilesLabel: string;
  populationLabel: string;
  transferToAllyBtn: string;
  kmLabel: string;
  rifleSquare: string;
  rifleDiamond: string;
  rifleScout: string;
  rifleElite: string;
  bomber: string;
  flagBearer: string;
  tank: string;
  territoryAreaLabel: string;
  selectAllArmy: string;
  cancelBuild: string;
  diplomacyBtn: string;
  marketBtn: string;
  diplomacyTitle: string;
  marketTitle: string;
  timedPeace: string;
  permanentAlliance: string;
  breakPact: string;
  peaceMinutes: string;
  signPeaceBtn: string;
  signAllianceBtn: string;
  statusWar: string;
  statusPeace: string;
  statusAlliance: string;
  statusDefeated: string;
  diplomacyLockedNotice: string;
  systemMarketTab: string;
  sellBtn: string;
  buyBtn: string;
  quantityLabel: string;
  pauseTitle: string;
  resumeBtn: string;
  restartBtn: string;
  backToTitleBtn: string;
  victoryTitle: string;
  defeatTitle: string;
  playAgainBtn: string;
  controlsHint: string;
  tabBuild: string;
  tabArmy: string;
  tabTactics: string;
  tabDiplomacy: string;
  tabMarket: string;
  myCastle: string;
  toolCommand: string;
  toolPan: string;
  plantedFlag: string;
  plantFlagBtn: string;
  buildCastleFromFlagBtn: string;
  flagBearerSelectedLabel: string;
  freeLabel: string;
  walletBtn: string;
  vaultBtn: string;
  tournamentsBtn: string;
  walletModalTitle: string;
  connectMetaMask: string;
  connectTrustWallet: string;
  connectWalletConnect: string;
  internalBalanceLabel: string;
  depositTitle: string;
  depositMinHint: string;
  verifyDepositBtn: string;
  sendUsdcDepositBtn: string;
  withdrawTitle: string;
  requestWithdrawBtn: string;
  ledgerHistoryTitle: string;
  previewTestnetCreditBtn: string;
  disconnectWalletBtn: string;
  vaultTitle: string;
  p2pMarketTab: string;
  p2pOnlyNotice: string;
  sellInMarketBtn: string;
  submitListingBtn: string;
  cancelListingBtn: string;
  buyFromPlayerBtn: string;
  itemTypeCharacter: string;
  itemTypeTank: string;
  itemTypeCoins: string;
  itemTypeSkin: string;
  emptyVaultText: string;
  emptyMarketText: string;
  sellerLabel: string;
  tournamentsSectionTitle: string;
  tournamentsMinPlayersRule: string;
  tournamentPanelLabel: string;
  entryFeeLabel: string;
  participantsCountLabel: string;
  prizePoolLabel: string;
  registerTournamentBtn: string;
  registeredBadge: string;
}

const FA: TranslationBundle = {
  brandTitle: 'رندور · Randor RTS',
  brandSubtitle: 'RANDOR · 2D REAL-TIME STRATEGY',
  breathingTag: 'توسعه و استراتژی فوری',
  hardTag: 'درجه سختی ثابت: سخت · جنگ آزاد',
  platformTag: 'موبایل و وب',
  chooseFlag: 'انتخاب پرچم قلعه و پادگان:',
  dynamicWorldHint: 'زمین، استراتژی دشمنان و اقتصاد هر نبرد تغییر می‌کند',
  difficultyTitle: 'درجه سختی و مقیاس نبرد:',
  diffNormal: 'متعادل',
  diffHard: 'سخت',
  diffBrutal: 'بسیار سخت',
  demoHeading: 'تنظیمات نبرد تک‌نفره',
  demoBadge: 'اقتصاد کلان ($50,000 تانک)',
  demoDesc:
    'تانک $50,000 و نیروها $1,000 تا $5,000 قیمت دارند. دیوار ۳بعدی، سنگر جبهه، موشک‌های بالستیک، دیپلماسی و تجارت آزاد در دسترس است.',
  demoUsernameLabel: 'نام کاربری فرمانده',
  demoEnemyLabel: 'تعداد قلعه‌های دشمن (۱ تا ۱۲)',
  startDemoBtn: 'شروع نبرد',
  water: 'آب',
  wheat: 'گندم',
  wood: 'چوب',
  stone: 'سنگ',
  army: 'ارتش',
  enemiesLabel: 'دشمن',
  gameDollarsLabel: 'دلار بازی',
  house: 'خانه',
  apartment: 'برج',
  barracks: 'پادگان',
  farm: 'مزرعه',
  quarry: 'کارگاه',
  wall: 'دیوار ۳بعدی',
  trench: 'سنگر جبهه',
  demolishBtn: 'تخریب سازه',
  missile1: 'موشک ۱',
  missile2: 'موشک ۲',
  missile3: 'موشک ۳',
  missilesLabel: 'موشک‌ها',
  populationLabel: 'جمعیت',
  transferToAllyBtn: 'اعزام به پایگاه هم‌پیمان',
  kmLabel: 'ک‌م',
  rifleSquare: 'تفنگدار',
  rifleDiamond: 'تکاور',
  rifleScout: 'پیشرو',
  rifleElite: 'گارد',
  bomber: 'توپ‌انداز',
  flagBearer: 'پرچمدار',
  tank: 'تانک',
  territoryAreaLabel: 'متراژ',
  selectAllArmy: 'کل ارتش [Ctrl+A]',
  cancelBuild: 'لغو ساخت',
  diplomacyBtn: 'صلح و پیمان',
  marketBtn: 'بازار منابع',
  diplomacyTitle: 'دیپلماسی، صلح زمان‌دار و هم‌پیمانی',
  marketTitle: 'بازار آزاد منابع',
  timedPeace: 'صلح زمان‌دار (۱ تا ۱۰ دقیقه)',
  permanentAlliance: 'پیمان هم‌پیمانی دائمی',
  breakPact: 'فسخ قرارداد',
  peaceMinutes: 'مدت صلح (دقیقه)',
  signPeaceBtn: 'امضای صلح',
  signAllianceBtn: 'بستن پیمان دائمی',
  statusWar: 'در حال جنگ',
  statusPeace: 'صلح فعال',
  statusAlliance: 'هم‌پیمان دائمی',
  statusDefeated: 'قلعه محو شد',
  diplomacyLockedNotice:
    'تنها ۲ فرمانده در میدان نبرد باقی مانده‌اند! تمامی پیمان‌ها به‌طور کامل فسخ شدند و تا پیروزی یک نفر، امکان عقد قرارداد جدید وجود ندارد.',
  systemMarketTab: 'معامله با سیستم',
  sellBtn: 'فروش به سیستم',
  buyBtn: 'خرید از سیستم',
  quantityLabel: 'تعداد',
  pauseTitle: 'نبرد متوقف شد',
  resumeBtn: 'ادامه نبرد',
  restartBtn: 'شروع مجدد نقشه',
  backToTitleBtn: 'بازگشت به منوی اصلی',
  victoryTitle: 'پیروزی کامل رندور!',
  defeatTitle: 'قلعه شما سقوط کرد',
  playAgainBtn: 'نبرد مجدد',
  controlsHint: 'موبایل: لمس و کشیدن / دو انگشت بزرگنمایی · دسکتاپ: WASD یا ماوس · P: توقف',
  tabBuild: 'ساخت‌وساز',
  tabArmy: 'پادگان',
  tabTactics: 'فرماندهی',
  tabDiplomacy: 'صلح',
  tabMarket: 'بازار',
  myCastle: 'قلعه من',
  toolCommand: 'فرمان',
  toolPan: 'نقشه',
  plantedFlag: 'پرچم ثابت',
  plantFlagBtn: 'کاشت پرچم (تثبیت متراژ)',
  buildCastleFromFlagBtn: 'ساخت قلعه',
  flagBearerSelectedLabel: 'پرچمدار',
  freeLabel: 'رایگان',
  walletBtn: 'کیف پول',
  vaultBtn: 'مخزن',
  tournamentsBtn: 'مسابقات',
  walletModalTitle: 'کیف پول وب۳ و موجودی داخل بازی',
  connectMetaMask: 'متاماسک',
  connectTrustWallet: 'تراست ولت',
  connectWalletConnect: 'ولت‌کانکت',
  internalBalanceLabel: 'موجودی داخل بازی',
  depositTitle: 'شارژ کیف پول (حداقل $5)',
  depositMinHint: 'واریز با Polygon USDC از طریق متاماسک، تراست ولت یا ولت‌کانکت (حداقل ۵ دلار).',
  verifyDepositBtn: 'ثبت و تایید تراکنش واریز',
  sendUsdcDepositBtn: 'ارسال مستقیم $USDC روی پالیگان',
  withdrawTitle: 'برداشت جایزه ($1 تا $2,000 در روز)',
  requestWithdrawBtn: 'ثبت درخواست برداشت',
  ledgerHistoryTitle: 'دفتر کل تراکنش‌ها',
  previewTestnetCreditBtn: 'شارژ تستی $100 (محیط پیش‌نمایش)',
  disconnectWalletBtn: 'قطع اتصال',
  vaultTitle: 'مخزن آیتم‌ها',
  p2pMarketTab: 'مارکت بازیکنان (P2P)',
  p2pOnlyNotice: 'معاملات مارکت منحصراً بین بازیکنان واقعی انجام می‌شود؛ هیچ فروش سیستمی یا ربات وجود ندارد.',
  sellInMarketBtn: 'فروش در مارکت',
  submitListingBtn: 'ثبت آگهی فروش',
  cancelListingBtn: 'لغو فروش',
  buyFromPlayerBtn: 'خرید از بازیکن',
  itemTypeCharacter: 'کاراکتر',
  itemTypeTank: 'تانک',
  itemTypeCoins: 'سکه داخل بازی',
  itemTypeSkin: 'نشان و پرچم',
  emptyVaultText: 'برای مشاهده مخزن دارایی‌ها، ابتدا کیف پول خود را متصل کنید.',
  emptyMarketText: 'در حال حاضر آگهی فعالی از بازیکنان در مارکت وجود ندارد.',
  sellerLabel: 'فروشنده',
  tournamentsSectionTitle: 'مسابقات رسمی رندور (۵ پنل رقابتی)',
  tournamentsMinPlayersRule: 'حداقل ۵۰۰ شرکت‌کننده در هر پنل — اگر تا پایان مهلت ثبت‌نام به ۵۰۰ نفر نرسد، ورودی به‌صورت خودکار به کیف پول شما برمی‌گردد.',
  tournamentPanelLabel: 'پنل',
  entryFeeLabel: 'ورودی',
  participantsCountLabel: 'شرکت‌کنندگان',
  prizePoolLabel: 'مجموع جوایز',
  registerTournamentBtn: 'پرداخت ورودی و ثبت‌نام',
  registeredBadge: 'ثبت‌نام شده',
};

const EN: TranslationBundle = {
  brandTitle: 'Randor · 2D RTS',
  brandSubtitle: 'RANDOR · 2D REAL-TIME STRATEGY',
  breathingTag: 'Economy & Strategy',
  hardTag: 'Fixed Hard · Free-for-All',
  platformTag: 'Mobile & Web',
  chooseFlag: 'Commander Crest & Flag:',
  dynamicWorldHint: 'Terrain, AI strategies & economy shift every battle',
  difficultyTitle: 'Difficulty & Scale:',
  diffNormal: 'Normal',
  diffHard: 'Hard',
  diffBrutal: 'Brutal',
  demoHeading: 'Single-Player Battle Setup',
  demoBadge: 'High-Scale Economy ($50,000 Tank)',
  demoDesc:
    'Tanks cost $50,000 and troops cost $1,000–$5,000. Build 3D walls, sandbag trenches, launch strategic missiles, and trade resources freely.',
  demoUsernameLabel: 'Commander Username',
  demoEnemyLabel: 'Enemy Castles (1 to 12)',
  startDemoBtn: 'Start Battle',
  water: 'Water',
  wheat: 'Wheat',
  wood: 'Wood',
  stone: 'Stone',
  army: 'Army',
  enemiesLabel: 'Rivals',
  gameDollarsLabel: 'Game $',
  house: 'House',
  apartment: 'Tower',
  barracks: 'Barracks',
  farm: 'Farm',
  quarry: 'Quarry',
  wall: '3D Wall',
  trench: 'Trench',
  demolishBtn: 'Demolish',
  missile1: 'Missile I',
  missile2: 'Missile II',
  missile3: 'Missile III',
  missilesLabel: 'Missiles',
  populationLabel: 'Pop',
  transferToAllyBtn: 'Send to Ally Base',
  kmLabel: 'km',
  rifleSquare: 'Rifle',
  rifleDiamond: 'Ranger',
  rifleScout: 'Scout',
  rifleElite: 'Guard',
  bomber: 'Bomber',
  flagBearer: 'Flag Bearer',
  tank: 'Tank',
  territoryAreaLabel: 'Land',
  selectAllArmy: 'All Army [Ctrl+A]',
  cancelBuild: 'Cancel',
  diplomacyBtn: 'Diplomacy',
  marketBtn: 'Market',
  diplomacyTitle: 'Diplomacy, Timed Peace & Permanent Alliances',
  marketTitle: 'Resource Market',
  timedPeace: 'Timed Peace (1–10 min)',
  permanentAlliance: 'Permanent Alliance',
  breakPact: 'Break Pact',
  peaceMinutes: 'Duration (min)',
  signPeaceBtn: 'Sign Peace',
  signAllianceBtn: 'Form Alliance',
  statusWar: 'At War',
  statusPeace: 'Peace Pact',
  statusAlliance: 'Allied',
  statusDefeated: 'Vanished',
  diplomacyLockedNotice:
    'Final Duel (2 Survivors Left): All treaties are completely dissolved and new pacts are locked until 1 commander remains.',
  systemMarketTab: 'System Exchange',
  sellBtn: 'Sell to System',
  buyBtn: 'Buy from System',
  quantityLabel: 'Qty',
  pauseTitle: 'Match Paused',
  resumeBtn: 'Resume',
  restartBtn: 'New Procedural Map',
  backToTitleBtn: 'Main Menu',
  victoryTitle: 'Randor Total Victory!',
  defeatTitle: 'Your Castle Fell',
  playAgainBtn: 'Play Again',
  controlsHint: 'Mobile: Drag / Pinch Zoom · Desktop: WASD or Mouse · P: Pause',
  tabBuild: 'Build',
  tabArmy: 'Army',
  tabTactics: 'Tactics',
  tabDiplomacy: 'Peace',
  tabMarket: 'Market',
  myCastle: 'My Castle',
  toolCommand: 'Order',
  toolPan: 'Pan',
  plantedFlag: 'Planted Flag',
  plantFlagBtn: 'Plant Flag (Lock Land)',
  buildCastleFromFlagBtn: 'Build Castle',
  flagBearerSelectedLabel: 'Flag Bearer',
  freeLabel: 'Free',
  walletBtn: 'Wallet',
  vaultBtn: 'Vault',
  tournamentsBtn: 'Tournaments',
  walletModalTitle: 'Web3 Wallet & In-Game Balance',
  connectMetaMask: 'MetaMask',
  connectTrustWallet: 'Trust Wallet',
  connectWalletConnect: 'WalletConnect',
  internalBalanceLabel: 'In-Game Balance',
  depositTitle: 'Top Up Wallet (Min $5)',
  depositMinHint: 'Charge via Polygon USDC using MetaMask, Trust Wallet, or WalletConnect ($5 minimum).',
  verifyDepositBtn: 'Verify Deposit TxHash',
  sendUsdcDepositBtn: 'Send USDC on Polygon',
  withdrawTitle: 'Withdraw ($1–$2,000 / day)',
  requestWithdrawBtn: 'Request Withdrawal',
  ledgerHistoryTitle: 'Append-Only Ledger',
  previewTestnetCreditBtn: 'Preview Testnet +$100 Credit',
  disconnectWalletBtn: 'Disconnect',
  vaultTitle: 'Player Vault',
  p2pMarketTab: 'Player Market (P2P)',
  p2pOnlyNotice: 'Trades happen strictly player-to-player (P2P). Zero bots or house listings.',
  sellInMarketBtn: 'Sell in Market',
  submitListingBtn: 'Post Listing',
  cancelListingBtn: 'Cancel Listing',
  buyFromPlayerBtn: 'Buy from Player',
  itemTypeCharacter: 'Character',
  itemTypeTank: 'Tank',
  itemTypeCoins: 'In-Game Coins',
  itemTypeSkin: 'Crest / Skin',
  emptyVaultText: 'Connect your wallet first to load your owned characters, tanks, and coin packs.',
  emptyMarketText: 'No active player listings right now.',
  sellerLabel: 'Seller',
  tournamentsSectionTitle: 'Official Randor Tournaments (5 Panels)',
  tournamentsMinPlayersRule: 'Minimum 500 participants per panel — if registration closes under 500 entrants, all entry fees refund automatically.',
  tournamentPanelLabel: 'Panel',
  entryFeeLabel: 'Entry Fee',
  participantsCountLabel: 'Participants',
  prizePoolLabel: 'Prize Pool',
  registerTournamentBtn: 'Pay Entry & Join',
  registeredBadge: 'Registered',
};

const RU: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · Стратегия 2D',
  brandSubtitle: 'RANDOR · 2D RTS',
  breathingTag: 'Экономика и стратегия',
  hardTag: 'Фикс. сложность: Сложно',
  platformTag: 'Телефон и ПК',
  chooseFlag: 'Знамя командира:',
  dynamicWorldHint: 'Карта, стратегии врагов и экономика меняются каждый бой',
  difficultyTitle: 'Сложность:',
  diffNormal: 'Обычная',
  diffHard: 'Сложная',
  diffBrutal: 'Брутальная',
  demoHeading: 'Настройка одиночного боя',
  demoBadge: 'Танк $50,000',
  demoDesc: 'Танк $50,000, войска $1,000–$5,000. Враги воюют друг с другом, заключают перемирия и торгуют на рынке.',
  demoUsernameLabel: 'Имя командира',
  demoEnemyLabel: 'Замки врагов (1–12)',
  startDemoBtn: 'Начать бой',
  water: 'Вода',
  wheat: 'Зерно',
  wood: 'Дерево',
  stone: 'Камень',
  army: 'Армия',
  enemiesLabel: 'Враги',
  gameDollarsLabel: 'Игр. $',
  house: 'Дом',
  apartment: 'Башня',
  barracks: 'Казарма',
  farm: 'Ферма',
  quarry: 'Карьер',
  wall: 'Стена 3D',
  trench: 'Окоп',
  demolishBtn: 'Снести',
  missile1: 'Ракета 1',
  missile2: 'Ракета 2',
  missile3: 'Ракета 3',
  missilesLabel: 'Ракеты',
  populationLabel: 'Насел.',
  transferToAllyBtn: 'Передать союзнику',
  kmLabel: 'км',
  rifleSquare: 'Стрелок',
  rifleDiamond: 'Снайпер',
  rifleScout: 'Разведчик',
  rifleElite: 'Гвардия',
  bomber: 'Бомбардир',
  flagBearer: 'Знаменосец',
  tank: 'Танк',
  territoryAreaLabel: 'Земля',
  selectAllArmy: 'Вся армия [Ctrl+A]',
  cancelBuild: 'Отмена',
  diplomacyBtn: 'Мир / Союз',
  marketBtn: 'Рынок',
  diplomacyTitle: 'Дипломатия, мир до 10 мин и союз',
  marketTitle: 'Рынок ресурсов',
  timedPeace: 'Временный мир (1–10 мин)',
  permanentAlliance: 'Постоянный союз',
  breakPact: 'Расторгнуть',
  peaceMinutes: 'Минут',
  signPeaceBtn: 'Заключить мир',
  signAllianceBtn: 'Создать союз',
  statusWar: 'Война',
  statusPeace: 'Перемирие',
  statusAlliance: 'Союзник',
  statusDefeated: 'Исчез',
  diplomacyLockedNotice:
    'Финальная дуэль (осталось 2): все договоры полностью расторгнуты, новые пакты невозможны до победы одного командира.',
  systemMarketTab: 'Системный рынок',
  sellBtn: 'Продать',
  buyBtn: 'Купить',
  quantityLabel: 'Кол-во',
  pauseTitle: 'Пауза',
  resumeBtn: 'Продолжить',
  restartBtn: 'Новая карта',
  backToTitleBtn: 'Главное меню',
  victoryTitle: 'Победа в Randor!',
  defeatTitle: 'Замок пал',
  playAgainBtn: 'Снова в бой',
  controlsHint: 'Моб: касание / щипок · ПК: WASD или мышь · P: пауза',
  tabBuild: 'Стройка',
  tabArmy: 'Армия',
  tabTactics: 'Штаб',
  tabDiplomacy: 'Мир',
  tabMarket: 'Рынок',
  myCastle: 'Мой замок',
  toolCommand: 'Приказ',
  toolPan: 'Обзор',
  plantedFlag: 'Установленное знамя',
  plantFlagBtn: 'Водрузить знамя (фикс. земли)',
  buildCastleFromFlagBtn: 'Построить замок',
  flagBearerSelectedLabel: 'Знаменосец',
  freeLabel: 'Бесплатно',
  walletBtn: 'Кошелёк',
  vaultBtn: 'Хранилище',
  tournamentsBtn: 'Турниры',
};

const UK: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · Стратегія 2D',
  brandSubtitle: 'RANDOR · 2D RTS',
  breathingTag: 'Економіка та стратегія',
  hardTag: 'Фікс. складність: Складна',
  platformTag: 'Телефон і ПК',
  chooseFlag: 'Прапор командира:',
  dynamicWorldHint: 'Мапа, стратегії ворогів і економіка змінюються щоразу',
  difficultyTitle: 'Складність:',
  diffNormal: 'Звичайна',
  diffHard: 'Складна',
  diffBrutal: 'Брутальна',
  demoHeading: 'Налаштування одиночного бою',
  demoBadge: 'Танк $50,000',
  demoDesc: 'Танк $50,000, бійці $1,000–$5,000. Вороги воюють між собою, укладають мир та торгують.',
  demoUsernameLabel: 'Ім’я командира',
  demoEnemyLabel: 'Замки ворогів (1–12)',
  startDemoBtn: 'Почати бій',
  water: 'Вода',
  wheat: 'Зерно',
  wood: 'Дерево',
  stone: 'Камінь',
  army: 'Армія',
  enemiesLabel: 'Вороги',
  gameDollarsLabel: 'Ігр. $',
  house: 'Дім',
  apartment: 'Вежа',
  barracks: 'Казарма',
  farm: 'Ферма',
  quarry: 'Кар’єр',
  wall: 'Стіна 3D',
  trench: 'Окоп',
  demolishBtn: 'Знести',
  missile1: 'Ракета 1',
  missile2: 'Ракета 2',
  missile3: 'Ракета 3',
  missilesLabel: 'Ракети',
  populationLabel: 'Насел.',
  transferToAllyBtn: 'Надіслати союзнику',
  kmLabel: 'км',
  rifleSquare: 'Стрілець',
  rifleDiamond: 'Рейнджер',
  rifleScout: 'Розвідник',
  rifleElite: 'Гвардія',
  bomber: 'Бомбардир',
  flagBearer: 'Прапороносець',
  tank: 'Танк',
  territoryAreaLabel: 'Земля',
  selectAllArmy: 'Вся армія [Ctrl+A]',
  cancelBuild: 'Скасувати',
  diplomacyBtn: 'Мир / Союз',
  marketBtn: 'Ринок',
  diplomacyTitle: 'Дипломатія, мир до 10 хв і союз',
  marketTitle: 'Ринок ресурсів',
  timedPeace: 'Тимчасовий мир (1–10 хв)',
  permanentAlliance: 'Постійний союз',
  breakPact: 'Розірвати договір',
  peaceMinutes: 'Хвилин',
  signPeaceBtn: 'Підписати мир',
  signAllianceBtn: 'Укласти союз',
  statusWar: 'Війна',
  statusPeace: 'Мир',
  statusAlliance: 'Союзник',
  statusDefeated: 'Зник',
  diplomacyLockedNotice:
    'Фінальна дуель (залишилось 2): усі договори повністю розірвано, нові пакти неможливі до перемоги одного командира.',
  systemMarketTab: 'Системний ринок',
  sellBtn: 'Продати',
  buyBtn: 'Купити',
  quantityLabel: 'К-сть',
  pauseTitle: 'Пауза',
  resumeBtn: 'Продовжити',
  restartBtn: 'Нова мапа',
  backToTitleBtn: 'Головне меню',
  victoryTitle: 'Повна перемога Randor!',
  defeatTitle: 'Замок впав',
  playAgainBtn: 'Грати знову',
  controlsHint: 'Моб: дотик / масштаб · ПК: WASD або миша · P: пауза',
  tabBuild: 'Будівля',
  tabArmy: 'Армія',
  tabTactics: 'Штаб',
  tabDiplomacy: 'Мир',
  tabMarket: 'Ринок',
  myCastle: 'Мій замок',
  toolCommand: 'Наказ',
  toolPan: 'Мапа',
  plantedFlag: 'Встановлений прапор',
  plantFlagBtn: 'Встановити прапор (фікс. землі)',
  buildCastleFromFlagBtn: 'Побудувати замок',
  flagBearerSelectedLabel: 'Прапороносець',
  freeLabel: 'Безкоштовно',
  walletBtn: 'Гаманець',
  vaultBtn: 'Сховище',
  tournamentsBtn: 'Турніри',
};

const ZH: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · 即时战略 2D',
  brandSubtitle: 'RANDOR · 2D RTS',
  breathingTag: '即时经济战略',
  hardTag: '固定困难 · 全员混战',
  platformTag: '手机与网页',
  chooseFlag: '选择指挥官战旗：',
  dynamicWorldHint: '每局地图、敌军策略与经济动态变化',
  difficultyTitle: '难度等级：',
  diffNormal: '标准',
  diffHard: '困难',
  diffBrutal: '残酷',
  demoHeading: '单人战役设置',
  demoBadge: '大额经济 ($50,000 坦克)',
  demoDesc: '坦克 $50,000，士兵 $1,000–$5,000。敌军采用随机战略互相攻击，并可签约停战或自由交易。',
  demoUsernameLabel: '指挥官名称',
  demoEnemyLabel: '敌方城堡数量 (1–12)',
  startDemoBtn: '开始战斗',
  water: '水',
  wheat: '小麦',
  wood: '木材',
  stone: '石料',
  army: '部队',
  enemiesLabel: '敌军',
  gameDollarsLabel: '游戏$',
  house: '民居',
  apartment: '高塔',
  barracks: '兵营',
  farm: '农场',
  quarry: '采石场',
  wall: '3D 城墙',
  trench: '沙袋战壕',
  demolishBtn: '拆除',
  missile1: '导弹 1',
  missile2: '导弹 2',
  missile3: '导弹 3',
  missilesLabel: '导弹',
  populationLabel: '人口',
  transferToAllyBtn: '支援盟友基地',
  kmLabel: '公里',
  rifleSquare: '步兵',
  rifleDiamond: '游侠',
  rifleScout: '斥候',
  rifleElite: '精锐',
  bomber: '炮兵',
  flagBearer: '旗手',
  tank: '坦克',
  territoryAreaLabel: '领土',
  selectAllArmy: '全军 [Ctrl+A]',
  cancelBuild: '取消建造',
  diplomacyBtn: '外交条约',
  marketBtn: '资源市场',
  diplomacyTitle: '外交：限时停战(最长10分钟)与永久同盟',
  marketTitle: '资源市场',
  timedPeace: '限时和平 (1–10分钟)',
  permanentAlliance: '永久同盟条约',
  breakPact: '废除条约',
  peaceMinutes: '和平时长(分)',
  signPeaceBtn: '签订停战',
  signAllianceBtn: '缔结永久同盟',
  statusWar: '交战中',
  statusPeace: '停战中',
  statusAlliance: '永久盟友',
  statusDefeated: '已毁灭',
  diplomacyLockedNotice:
    '最终对决（仅剩2名指挥官）：所有条约已彻底废除，无法签订新条约，直至仅剩最后1位胜利者。',
  systemMarketTab: '系统交易所',
  sellBtn: '卖给系统',
  buyBtn: '向系统购买',
  quantityLabel: '数量',
  pauseTitle: '游戏暂停',
  resumeBtn: '继续',
  restartBtn: '生成新地图',
  backToTitleBtn: '返回主菜单',
  victoryTitle: 'Randor 全面胜利！',
  defeatTitle: '主堡沦陷',
  playAgainBtn: '再来一局',
  controlsHint: '手机：拖拽/双指缩放 · 电脑：WASD 或鼠标 · P：暂停',
  tabBuild: '建造',
  tabArmy: '兵营',
  tabTactics: '指挥',
  tabDiplomacy: '外交',
  tabMarket: '市场',
  myCastle: '主堡',
  toolCommand: '指令',
  toolPan: '移动',
  plantedFlag: '固定战旗',
  plantFlagBtn: '插旗固定领土',
  buildCastleFromFlagBtn: '建造城堡',
  flagBearerSelectedLabel: '旗手',
  freeLabel: '免费',
  walletBtn: '钱包',
  vaultBtn: '仓库',
  tournamentsBtn: '锦标赛',
};

const JA: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · 2D戦略RTS',
  brandSubtitle: 'RANDOR · 2D RTS',
  breathingTag: '即時経済・戦略',
  hardTag: '固定ハード · 全員乱戦',
  platformTag: 'モバイル & Web',
  chooseFlag: '司令官フラッグ選択：',
  dynamicWorldHint: '地形・敵戦略・経済が毎回変化します',
  difficultyTitle: '難易度：',
  diffNormal: '標準',
  diffHard: 'ハード',
  diffBrutal: 'ブルータル',
  demoHeading: 'シングルプレイヤー戦設定',
  demoBadge: '戦車 $50,000',
  demoDesc: '戦車 $50,000、歩兵 $1,000–$5,000。敵同士も交戦し、和平条約や市場取引が可能です。',
  demoUsernameLabel: '司令官名',
  demoEnemyLabel: '敵城の数 (1–12)',
  startDemoBtn: '出撃する',
  water: '水',
  wheat: '小麦',
  wood: '木材',
  stone: '石材',
  army: '軍隊',
  enemiesLabel: '敵城',
  gameDollarsLabel: 'ゲーム$',
  house: '住宅',
  apartment: '高層塔',
  barracks: '兵舎',
  farm: '農場',
  quarry: '採掘所',
  wall: '3D防壁',
  trench: '土嚢塹壕',
  demolishBtn: '解体',
  missile1: 'ミサイル1',
  missile2: 'ミサイル2',
  missile3: 'ミサイル3',
  missilesLabel: 'ミサイル',
  populationLabel: '人口',
  transferToAllyBtn: '同盟基地へ派遣',
  kmLabel: 'km',
  rifleSquare: '小銃兵',
  rifleDiamond: '精鋭狙撃',
  rifleScout: '偵察兵',
  rifleElite: '親衛隊',
  bomber: '砲撃兵',
  flagBearer: '旗手',
  tank: '重戦車',
  territoryAreaLabel: '領土',
  selectAllArmy: '全軍選択 [Ctrl+A]',
  cancelBuild: '建設中止',
  diplomacyBtn: '和平・同盟',
  marketBtn: '資源市場',
  diplomacyTitle: '外交（最大10分停戦・恒久同盟）',
  marketTitle: '資源市場',
  timedPeace: '期限付き停戦 (1–10分)',
  permanentAlliance: '恒久同盟契約',
  breakPact: '条約破棄',
  peaceMinutes: '停戦時間(分)',
  signPeaceBtn: '停戦を結ぶ',
  signAllianceBtn: '恒久同盟を結ぶ',
  statusWar: '交戦中',
  statusPeace: '停戦中',
  statusAlliance: '同盟国',
  statusDefeated: '消滅',
  diplomacyLockedNotice:
    '最終決戦（残り2名）：すべての条約は完全に破棄され、最後の1名になるまで新規契約は結べません。',
  systemMarketTab: 'システム取引',
  sellBtn: '売却',
  buyBtn: '購入',
  quantityLabel: '数量',
  pauseTitle: '一時停止',
  resumeBtn: '再開',
  restartBtn: '新しいマップ',
  backToTitleBtn: 'メインメニュー',
  victoryTitle: 'Randor 完全勝利！',
  defeatTitle: '城が陥落しました',
  playAgainBtn: 'もう一度',
  controlsHint: 'スマホ: スワイプ/ピンチ · PC: WASD/マウス · P: 停止',
  tabBuild: '建設',
  tabArmy: '兵舎',
  tabTactics: '指揮',
  tabDiplomacy: '外交',
  tabMarket: '市場',
  myCastle: '自城',
  toolCommand: '指令',
  toolPan: '視点',
  plantedFlag: '固定軍旗',
  plantFlagBtn: '軍旗を立てる（領土固定）',
  buildCastleFromFlagBtn: '城を建設',
  flagBearerSelectedLabel: '旗手',
  freeLabel: '無料',
  walletBtn: 'ウォレット',
  vaultBtn: '保管庫',
  tournamentsBtn: '大会',
};

const DE: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · 2D Strategie',
  brandSubtitle: 'RANDOR · 2D RTS',
  breathingTag: 'Wirtschaft & Strategie',
  hardTag: 'Fest: Schwer · Jeder vs Jeden',
  platformTag: 'Mobil & Web',
  chooseFlag: 'Kommandanten-Banner:',
  dynamicWorldHint: 'Karte, KI-Strategien & Wirtschaft ändern sich jedes Spiel',
  difficultyTitle: 'Schwierigkeit:',
  diffNormal: 'Normal',
  diffHard: 'Schwer',
  diffBrutal: 'Brutal',
  demoHeading: 'Einzelspieler-Gefecht',
  demoBadge: 'Panzer $50.000',
  demoDesc: 'Panzer $50.000, Truppen $1.000–$5.000. Gegner kämpfen untereinander, schließen Frieden & handeln.',
  demoUsernameLabel: 'Kommandanten-Name',
  demoEnemyLabel: 'Feindliche Burgen (1–12)',
  startDemoBtn: 'Gefecht starten',
  water: 'Wasser',
  wheat: 'Weizen',
  wood: 'Holz',
  stone: 'Stein',
  army: 'Armee',
  enemiesLabel: 'Gegner',
  gameDollarsLabel: 'Spiel-$',
  house: 'Haus',
  apartment: 'Turm',
  barracks: 'Kaserne',
  farm: 'Farm',
  quarry: 'Steinbruch',
  wall: '3D-Mauer',
  trench: 'Schützengraben',
  demolishBtn: 'Abreißen',
  missile1: 'Rakete 1',
  missile2: 'Rakete 2',
  missile3: 'Rakete 3',
  missilesLabel: 'Raketen',
  populationLabel: 'Bevölk.',
  transferToAllyBtn: 'An Verbündeten senden',
  kmLabel: 'km',
  rifleSquare: 'Schütze',
  rifleDiamond: 'Jäger',
  rifleScout: 'Späher',
  rifleElite: 'Garde',
  bomber: 'Werfer',
  flagBearer: 'Fahnenträger',
  tank: 'Panzer',
  territoryAreaLabel: 'Gebiet',
  selectAllArmy: 'Alle Einheiten [Ctrl+A]',
  cancelBuild: 'Abbrechen',
  diplomacyBtn: 'Diplomatie',
  marketBtn: 'Marktplatz',
  diplomacyTitle: 'Diplomatie: Frieden (bis 10 Min) & Bündnis',
  marketTitle: 'Ressourcen-Markt',
  timedPeace: 'Befristeter Frieden (1–10 Min)',
  permanentAlliance: 'Dauerhaftes Bündnis',
  breakPact: 'Vertrag kündigen',
  peaceMinutes: 'Dauer (Min)',
  signPeaceBtn: 'Frieden schließen',
  signAllianceBtn: 'Bündnis schließen',
  statusWar: 'Im Krieg',
  statusPeace: 'Frieden aktiv',
  statusAlliance: 'Verbündet',
  statusDefeated: 'Zerstört',
  diplomacyLockedNotice:
    'Finales Duell (2 Verbleibende): Alle Verträge sind vollständig aufgelöst und neue Pakte gesperrt, bis nur 1 Sieger bleibt.',
  systemMarketTab: 'Systemhandel',
  sellBtn: 'Verkaufen',
  buyBtn: 'Kaufen',
  quantityLabel: 'Menge',
  pauseTitle: 'Pausiert',
  resumeBtn: 'Fortsetzen',
  restartBtn: 'Neue Karte',
  backToTitleBtn: 'Hauptmenü',
  victoryTitle: 'Randor Gesamtsieg!',
  defeatTitle: 'Deine Burg ist gefallen',
  playAgainBtn: 'Nochmal spielen',
  controlsHint: 'Mobil: Ziehen / Zoomen · PC: WASD oder Maus · P: Pause',
  tabBuild: 'Bau',
  tabArmy: 'Armee',
  tabTactics: 'Taktik',
  tabDiplomacy: 'Frieden',
  tabMarket: 'Markt',
  myCastle: 'Meine Burg',
  toolCommand: 'Befehl',
  toolPan: 'Karte',
  plantedFlag: 'Feste Flagge',
  plantFlagBtn: 'Flagge setzen (Land fixieren)',
  buildCastleFromFlagBtn: 'Burg bauen',
  flagBearerSelectedLabel: 'Fahnenträger',
  freeLabel: 'Gratis',
  walletBtn: 'Wallet',
  vaultBtn: 'Tresor',
  tournamentsBtn: 'Turniere',
};

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  fa: FA,
  en: EN,
  ru: RU,
  uk: UK,
  zh: ZH,
  ja: JA,
  de: DE,
};

export function t(lang: LanguageCode): TranslationBundle {
  return TRANSLATIONS[lang] ?? FA;
}

export function getBiomeLabel(lang: LanguageCode, biome: TerrainBiome): string {
  const map: Record<TerrainBiome, Record<LanguageCode, string>> = {
    meadow: {
      fa: 'دشت سرسبز',
      en: 'Green Meadow',
      ru: 'Зелёный луг',
      uk: 'Зелена долина',
      zh: '翠绿平原',
      ja: '緑の草原',
      de: 'Grüne Wiese',
    },
    steppe: {
      fa: 'فلات طلایی',
      en: 'Golden Steppe',
      ru: 'Золотая степь',
      uk: 'Золотий степ',
      zh: '金色高原',
      ja: '黄金の草原',
      de: 'Goldene Steppe',
    },
    highland: {
      fa: 'کوهستان سنگی',
      en: 'Rocky Highland',
      ru: 'Каменистое нагорье',
      uk: 'Скелясте нагір’я',
      zh: '岩石高地',
      ja: '岩石高地',
      de: 'Felsiges Hochland',
    },
    riverlands: {
      fa: 'دره پرآب',
      en: 'River Valley',
      ru: 'Речная долина',
      uk: 'Річкова долина',
      zh: '丰饶河谷',
      ja: '川の渓谷',
      de: 'Flusstal',
    },
  };
  return map[biome]?.[lang] ?? map[biome]?.fa ?? biome;
}

export function getResourceLabel(lang: LanguageCode, kind: ResourceNodeKind): string {
  const bundle = t(lang);
  return bundle[kind];
}

export function getDifficultyLabel(lang: LanguageCode, diff: DifficultyLevel): string {
  const bundle = t(lang);
  if (diff === 'normal') return bundle.diffNormal;
  if (diff === 'brutal') return bundle.diffBrutal;
  return bundle.diffHard;
}
