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
  liveHeading: string;
  liveBadge: string;
  liveDepositLabel: string;
  liveDepositHint: string;
  liveConvertedDollars: string;
  liveUsernameLabel: string;
  connectWalletBtn: string;
  depositAndEnterBtn: string;
  enterLiveBtn: string;
  multiplayerHeading: string;
  multiplayerDesc: string;
  createRoomBtn: string;
  joinRoomBtn: string;
  roomCodePlaceholder: string;
  openRoomsTitle: string;
  noOpenRooms: string;
  playersInRoom: string;
  startMultiplayerBtn: string;
  leaveRoomBtn: string;
  waitingHost: string;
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
  p2pMarketTab: string;
  sellBtn: string;
  buyBtn: string;
  postListingBtn: string;
  quantityLabel: string;
  priceLabel: string;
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
}

const FA: TranslationBundle = {
  brandTitle: 'رندور · Randor RTS',
  brandSubtitle: 'RANDOR · MULTIPLAYER & WEB3 2D STRATEGY',
  breathingTag: 'توسعه و استراتژی فوری',
  hardTag: 'درجه سختی ثابت: سخت · جنگ آزاد',
  platformTag: 'موبایل و وب',
  chooseFlag: 'انتخاب پرچم قلعه و پادگان:',
  dynamicWorldHint: 'زمین، استراتژی دشمنان و اقتصاد هر نبرد تغییر می‌کند',
  difficultyTitle: 'درجه سختی و مقیاس نبرد:',
  diffNormal: 'متعادل',
  diffHard: 'سخت',
  diffBrutal: 'بسیار سخت',
  demoHeading: '۱. حالت دمو (نمایشی)',
  demoBadge: 'رایگان · اقتصاد کلان ($50,000 تانک)',
  demoDesc:
    'بدون نیاز به کیف پول. تانک $50,000 و نیروها $1,000 تا $5,000 قیمت دارند. دیوار، سنگر جبهه، موشک‌های بالستیک و تجارت آزاد فعال است.',
  demoUsernameLabel: 'نام کاربری فرمانده',
  demoEnemyLabel: 'تعداد قلعه‌های دشمن (۱ تا ۱۲)',
  startDemoBtn: 'شروع دمو',
  liveHeading: '۲. حالت لایو (Polygon · واریز 1$ تا 1000$)',
  liveBadge: '2x Game $ ($10 → $40)',
  liveDepositLabel: 'مبلغ واریز دلاری (۱ تا ۱۰۰۰ دلار)',
  liveDepositHint: 'تبدیل ۲ برابری داخل بازی (مثال: ۱۰ دلار واریز = ۴۰ دلار داخل بازی)',
  liveConvertedDollars: 'دلار دریافتی داخل بازی:',
  liveUsernameLabel: 'نام کاربری فرمانده (لایو)',
  connectWalletBtn: 'اتصال کیف پول',
  depositAndEnterBtn: 'تایید واریز و ورود به حالت لایو',
  enterLiveBtn: 'ورود به نبرد لایو',
  multiplayerHeading: '۳. اتاق چندنفره آنلاین (Multiplayer · دمو و لایو)',
  multiplayerDesc: 'چند بازیکن واقعی هم‌زمان روی یک نقشه با دشمنان هوش مصنوعی، صلح و بازار P2P.',
  createRoomBtn: 'ساخت اتاق چندنفره',
  joinRoomBtn: 'ورود با کد اتاق',
  roomCodePlaceholder: 'کد اتاق (مثلاً RND482)',
  openRoomsTitle: 'اتاق‌های فعال:',
  noOpenRooms: 'هنوز اتاق فعالی نیست؛ اولین اتاق را بسازید.',
  playersInRoom: 'بازیکنان حاضر در اتاق:',
  startMultiplayerBtn: 'شروع نبرد چندنفره',
  leaveRoomBtn: 'خروج از اتاق',
  waitingHost: 'در انتظار شروع توسط میزبان اتاق...',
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
  marketTitle: 'بازار آزاد (سیستم و معامله بین بازیکنان)',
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
  p2pMarketTab: 'بازار بین بازیکنان (P2P)',
  sellBtn: 'فروش به سیستم',
  buyBtn: 'خرید از سیستم',
  postListingBtn: 'ثبت آگهی فروش برای بازیکنان',
  quantityLabel: 'تعداد',
  priceLabel: 'قیمت ($)',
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
};

const EN: TranslationBundle = {
  brandTitle: 'Randor · 2D RTS',
  brandSubtitle: 'RANDOR · MULTIPLAYER & WEB3 2D STRATEGY',
  breathingTag: 'Economy & Strategy',
  hardTag: 'Fixed Hard · Free-for-All',
  platformTag: 'Mobile & Web',
  chooseFlag: 'Commander Crest & Flag:',
  dynamicWorldHint: 'Terrain, AI strategies & economy shift every battle',
  difficultyTitle: 'Difficulty & Scale:',
  diffNormal: 'Normal',
  diffHard: 'Hard',
  diffBrutal: 'Brutal',
  demoHeading: '1. Demo Mode (Exhibition)',
  demoBadge: 'Free · High-Scale ($50,000 Tank)',
  demoDesc:
    'No wallet needed. Tanks cost $50,000 and troops cost $1,000–$5,000. Build 3D walls, sandbag trenches, launch strategic missiles, and trade freely.',
  demoUsernameLabel: 'Commander Username',
  demoEnemyLabel: 'Enemy Castles (1 to 12)',
  startDemoBtn: 'Launch Demo',
  liveHeading: '2. Live Mode (Polygon · $1 to $1,000)',
  liveBadge: '2x Game $ ($10 → $40)',
  liveDepositLabel: 'Deposit Amount ($1 – $1,000 USD)',
  liveDepositHint: 'Doubled game-dollar conversion (e.g., $10 USD → $40 Game $)',
  liveConvertedDollars: 'In-Game Dollars Credited:',
  liveUsernameLabel: 'Live Commander Username',
  connectWalletBtn: 'Connect Wallet',
  depositAndEnterBtn: 'Verify Deposit & Enter Live',
  enterLiveBtn: 'Enter Live Battle',
  multiplayerHeading: '3. Multiplayer Arena (Demo & Live)',
  multiplayerDesc: 'Real WebSocket shared battlefield with multiple commanders, AI rivals, treaties & P2P market.',
  createRoomBtn: 'Create Room',
  joinRoomBtn: 'Join Room',
  roomCodePlaceholder: 'Room Code (e.g. RND482)',
  openRoomsTitle: 'Active Rooms:',
  noOpenRooms: 'No open rooms yet — create one!',
  playersInRoom: 'Commanders in Room:',
  startMultiplayerBtn: 'Start Multiplayer Match',
  leaveRoomBtn: 'Leave Room',
  waitingHost: 'Waiting for host to launch...',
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
  marketTitle: 'Resource Market (System & Player-to-Player)',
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
  p2pMarketTab: 'Player Market (P2P)',
  sellBtn: 'Sell to System',
  buyBtn: 'Buy from System',
  postListingBtn: 'Post Player Offer',
  quantityLabel: 'Qty',
  priceLabel: 'Price ($)',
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
};

const RU: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · Стратегия 2D',
  brandSubtitle: 'RANDOR · МУЛЬТИПЛЕЕР И WEB3 2D RTS',
  breathingTag: 'Экономика и стратегия',
  hardTag: 'Фикс. сложность: Сложно',
  platformTag: 'Телефон и ПК',
  chooseFlag: 'Знамя командира:',
  dynamicWorldHint: 'Карта, стратегии врагов и экономика меняются каждый бой',
  difficultyTitle: 'Сложность:',
  diffNormal: 'Обычная',
  diffHard: 'Сложная',
  diffBrutal: 'Брутальная',
  demoHeading: '1. Демо-режим',
  demoBadge: 'Бесплатно · Танк $50,000',
  demoDesc: 'Без кошелька. Танк $50,000, войска $1,000–$5,000. Враги воюют друг с другом, заключают перемирия и торгуют на рынке.',
  demoUsernameLabel: 'Имя командира',
  demoEnemyLabel: 'Замки врагов (1–12)',
  startDemoBtn: 'Начать демо',
  liveHeading: '2. Live-режим (Polygon · $1–$1,000)',
  liveBadge: '2x Игровые $ ($10 → $40)',
  liveDepositLabel: 'Сумма депозита ($1 – $1,000 USD)',
  liveDepositHint: 'Двойная конвертация в игре ($10 → $40 игровых $)',
  liveConvertedDollars: 'Игровых $ на счёт:',
  liveUsernameLabel: 'Имя командира (Live)',
  connectWalletBtn: 'Подключить кошелёк',
  depositAndEnterBtn: 'Подтвердить депозит и войти',
  enterLiveBtn: 'Войти в Live-бой',
  multiplayerHeading: '3. Мультиплеер (Демо и Live)',
  multiplayerDesc: 'Несколько реальных игроков на одной карте, договоры и P2P-рынок.',
  createRoomBtn: 'Создать комнату',
  joinRoomBtn: 'Войти по коду',
  openRoomsTitle: 'Активные комнаты:',
  noOpenRooms: 'Нет открытых комнат — создайте первую!',
  playersInRoom: 'Игроки в комнате:',
  startMultiplayerBtn: 'Начать сетевой бой',
  leaveRoomBtn: 'Выйти',
  waitingHost: 'Ожидание хоста...',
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
  marketTitle: 'Рынок ресурсов (система и игроки)',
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
  p2pMarketTab: 'Рынок игроков (P2P)',
  sellBtn: 'Продать',
  buyBtn: 'Купить',
  postListingBtn: 'Выставить лот',
  quantityLabel: 'Кол-во',
  priceLabel: 'Цена ($)',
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
};

const UK: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · Стратегія 2D',
  brandSubtitle: 'RANDOR · МУЛЬТИПЛЕЄР ТА WEB3 2D RTS',
  breathingTag: 'Економіка та стратегія',
  hardTag: 'Фікс. складність: Складна',
  platformTag: 'Телефон і ПК',
  chooseFlag: 'Прапор командира:',
  dynamicWorldHint: 'Мапа, стратегії ворогів і економіка змінюються щоразу',
  difficultyTitle: 'Складність:',
  diffNormal: 'Звичайна',
  diffHard: 'Складна',
  diffBrutal: 'Брутальна',
  demoHeading: '1. Демо-режим',
  demoBadge: 'Безкоштовно · Танк $50,000',
  demoDesc: 'Без гаманця. Танк $50,000, бійці $1,000–$5,000. Вороги воюють між собою, укладають мир та торгують.',
  demoUsernameLabel: 'Ім’я командира',
  demoEnemyLabel: 'Замки ворогів (1–12)',
  startDemoBtn: 'Почати демо',
  liveHeading: '2. Live-режим (Polygon · $1–$1,000)',
  liveBadge: '2x Ігрові $ ($10 → $40)',
  liveDepositLabel: 'Сума депозиту ($1 – $1,000 USD)',
  liveDepositHint: 'Подвійна конвертація у грі ($10 → $40 ігрових $)',
  liveConvertedDollars: 'Ігрових $ у грі:',
  liveUsernameLabel: 'Ім’я командира (Live)',
  connectWalletBtn: 'Підключити гаманець',
  depositAndEnterBtn: 'Підтвердити і увійти',
  enterLiveBtn: 'Увійти в Live-бій',
  multiplayerHeading: '3. Мультиплеєр (Демо та Live)',
  multiplayerDesc: 'Кілька реальних гравців на одній мапі, перемир’я та P2P-ринок.',
  createRoomBtn: 'Створити кімнату',
  joinRoomBtn: 'Увійти за кодом',
  openRoomsTitle: 'Активні кімнати:',
  noOpenRooms: 'Відкритих кімнат ще немає — створіть першу!',
  playersInRoom: 'Гравці у кімнаті:',
  startMultiplayerBtn: 'Почати мережевий бій',
  leaveRoomBtn: 'Вийти',
  waitingHost: 'Очікування хоста...',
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
  marketTitle: 'Ринок ресурсів (система та гравці)',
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
  p2pMarketTab: 'Ринок гравців (P2P)',
  sellBtn: 'Продати',
  buyBtn: 'Купити',
  postListingBtn: 'Розмістити лот',
  quantityLabel: 'К-сть',
  priceLabel: 'Ціна ($)',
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
};

const ZH: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · 即时战略 2D',
  brandSubtitle: 'RANDOR · 多人联机与 WEB3 2D RTS',
  breathingTag: '即时经济战略',
  hardTag: '固定困难 · 全员混战',
  platformTag: '手机与网页',
  chooseFlag: '选择指挥官战旗：',
  dynamicWorldHint: '每局地图、敌军策略与经济动态变化',
  difficultyTitle: '难度等级：',
  diffNormal: '标准',
  diffHard: '困难',
  diffBrutal: '残酷',
  demoHeading: '1. 演示模式 (Demo)',
  demoBadge: '免费 · 大额经济 ($50,000 坦克)',
  demoDesc: '无需钱包。坦克 $50,000，士兵 $1,000–$5,000。敌军采用随机战略互相攻击，并可签约停战或自由交易。',
  demoUsernameLabel: '指挥官名称',
  demoEnemyLabel: '敌方城堡数量 (1–12)',
  startDemoBtn: '开始演示',
  liveHeading: '2. 实战模式 (Polygon · $1–$1,000)',
  liveBadge: '双倍游戏币 ($10 → $40)',
  liveDepositLabel: '充值金额 ($1 – $1,000 USD)',
  liveDepositHint: '游戏内双倍兑换（例如充值 $10 → 获得 $40 游戏币）',
  liveConvertedDollars: '到账游戏美元：',
  liveUsernameLabel: '实战指挥官名',
  connectWalletBtn: '连接钱包',
  depositAndEnterBtn: '确认充值并进入实战',
  enterLiveBtn: '进入实战',
  multiplayerHeading: '3. 多人联机战场 (支持 Demo 与 Live)',
  multiplayerDesc: '多名真实玩家在同一地图实时对战、缔结和平与 P2P 市场交易。',
  createRoomBtn: '创建房间',
  joinRoomBtn: '输入房号加入',
  roomCodePlaceholder: '房间代码 (如 RND482)',
  openRoomsTitle: '在线房间：',
  noOpenRooms: '暂无公开房间，快来创建吧！',
  playersInRoom: '房间玩家：',
  startMultiplayerBtn: '开始多人对战',
  leaveRoomBtn: '离开房间',
  waitingHost: '等待房主开始...',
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
  marketTitle: '资源市场（系统兑换 & 玩家 P2P）',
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
  p2pMarketTab: '玩家市场 (P2P)',
  sellBtn: '卖给系统',
  buyBtn: '向系统购买',
  postListingBtn: '发布玩家挂单',
  quantityLabel: '数量',
  priceLabel: '价格 ($)',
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
};

const JA: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · 2D戦略RTS',
  brandSubtitle: 'RANDOR · マルチプレイ & WEB3 2D RTS',
  breathingTag: '即時経済・戦略',
  hardTag: '固定ハード · 全員乱戦',
  platformTag: 'モバイル & Web',
  chooseFlag: '司令官フラッグ選択：',
  dynamicWorldHint: '地形・敵戦略・経済が毎回変化します',
  difficultyTitle: '難易度：',
  diffNormal: '標準',
  diffHard: 'ハード',
  diffBrutal: 'ブルータル',
  demoHeading: '1. デモモード',
  demoBadge: '無料 · 戦車 $50,000',
  demoDesc: 'ウォレット不要。戦車 $50,000、歩兵 $1,000–$5,000。敵同士も交戦し、和平条約や市場取引が可能です。',
  demoUsernameLabel: '司令官名',
  demoEnemyLabel: '敵城の数 (1–12)',
  startDemoBtn: 'デモ開始',
  liveHeading: '2. ライブモード (Polygon · $1–$1,000)',
  liveBadge: '2倍ゲーム$ ($10 → $40)',
  liveDepositLabel: '入金額 ($1 – $1,000 USD)',
  liveDepositHint: 'ゲーム内で2倍変換（例: $10入金 → ゲーム内 $40）',
  liveConvertedDollars: 'ゲーム内付与額：',
  liveUsernameLabel: 'ライブ司令官名',
  connectWalletBtn: 'ウォレット接続',
  depositAndEnterBtn: '入金確認して参戦',
  enterLiveBtn: 'ライブ戦へ',
  multiplayerHeading: '3. マルチプレイ (デモ & ライブ)',
  multiplayerDesc: '複数プレイヤーが同じ戦場で同時対戦、外交条約、P2P市場取引。',
  createRoomBtn: 'ルーム作成',
  joinRoomBtn: 'コードで参加',
  openRoomsTitle: '公開ルーム：',
  noOpenRooms: 'ルームがありません。新しく作成しましょう！',
  playersInRoom: '参加プレイヤー：',
  startMultiplayerBtn: 'マルチ対戦開始',
  leaveRoomBtn: '退出',
  waitingHost: 'ホストの開始待ち...',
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
  marketTitle: '資源市場（システム & プレイヤー間取引）',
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
  p2pMarketTab: 'プレイヤー市場 (P2P)',
  sellBtn: '売却',
  buyBtn: '購入',
  postListingBtn: '出品する',
  quantityLabel: '数量',
  priceLabel: '価格 ($)',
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
};

const DE: TranslationBundle = {
  ...EN,
  brandTitle: 'Randor · 2D Strategie',
  brandSubtitle: 'RANDOR · MULTIPLAYER & WEB3 2D RTS',
  breathingTag: 'Wirtschaft & Strategie',
  hardTag: 'Fest: Schwer · Jeder vs Jeden',
  platformTag: 'Mobil & Web',
  chooseFlag: 'Kommandanten-Banner:',
  dynamicWorldHint: 'Karte, KI-Strategien & Wirtschaft ändern sich jedes Spiel',
  difficultyTitle: 'Schwierigkeit:',
  diffNormal: 'Normal',
  diffHard: 'Schwer',
  diffBrutal: 'Brutal',
  demoHeading: '1. Demo-Modus',
  demoBadge: 'Gratis · Panzer $50.000',
  demoDesc: 'Ohne Wallet. Panzer $50.000, Truppen $1.000–$5.000. Gegner kämpfen untereinander, schließen Frieden & handeln.',
  demoUsernameLabel: 'Kommandanten-Name',
  demoEnemyLabel: 'Feindliche Burgen (1–12)',
  startDemoBtn: 'Demo starten',
  liveHeading: '2. Live-Modus (Polygon · $1–$1.000)',
  liveBadge: '2x Spiel-$ ($10 → $40)',
  liveDepositLabel: 'Einzahlung ($1 – $1.000 USD)',
  liveDepositHint: 'Doppelte Spielwährung ($10 Einzahlung → $40 Spiel-$)',
  liveConvertedDollars: 'Gutgeschriebene Spiel-$:',
  liveUsernameLabel: 'Live-Name',
  connectWalletBtn: 'Wallet verbinden',
  depositAndEnterBtn: 'Einzahlung prüfen & starten',
  enterLiveBtn: 'Live-Schlacht starten',
  multiplayerHeading: '3. Mehrspieler (Demo & Live)',
  multiplayerDesc: 'Echte Spieler auf derselben Karte mit KI-Gegnern, Verträgen & P2P-Markt.',
  createRoomBtn: 'Raum erstellen',
  joinRoomBtn: 'Mit Code beitreten',
  openRoomsTitle: 'Offene Räume:',
  noOpenRooms: 'Noch keine offenen Räume.',
  playersInRoom: 'Spieler im Raum:',
  startMultiplayerBtn: 'Multiplayer starten',
  leaveRoomBtn: 'Verlassen',
  waitingHost: 'Warte auf Host...',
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
  marketTitle: 'Ressourcen-Markt (System & P2P)',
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
  p2pMarketTab: 'Spieler-Markt (P2P)',
  sellBtn: 'Verkaufen',
  buyBtn: 'Kaufen',
  postListingBtn: 'Angebot einstellen',
  quantityLabel: 'Menge',
  priceLabel: 'Preis ($)',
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
