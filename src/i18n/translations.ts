import type { StandardAgeSizeKey } from '../types/store';

export type Language = 'ru' | 'uz' | 'en';

export interface ProductTranslation {
  title: string;
  description: string;
  fabric: string;
  care: string;
}

export interface TranslationBundle {
  nav: {
    all: string;
    hoodies: string;
    dresses: string;
    denim: string;
    sets: string;
    sale: string;
    admin: string;
    bag: string;
    menu: string;
    closeMenu: string;
    language: string;
    categoriesHeading: string;
    profile: string;
    signIn: string;
    assistant: string;
    home: string;
  };
  hero: {
    kickerLeft: string;
    kickerRight: string;
    headline: string;
    subtitle: string;
    shopCta: string;
    sizeGuideCta: string;
    imageAlt: string;
  };
  catalog: {
    searchPlaceholder: string;
    searchAria: string;
    clearSearch: string;
    filterByAge: string;
    filterByCategory: string;
    allAges: string;
    stylesAvailable: (count: number) => string;
    resetFilters: string;
    emptyTitle: string;
    emptyDesc: string;
    showAll: string;
    savePct: (pct: number) => string;
    quickAddSize: string;
    details: string;
    addTitle: (size: string, qty: number) => string;
    outTitle: (size: string) => string;
    loading: string;
    emptyLiveHint: string;
  };
  promises: {
    deliveryTitle: string;
    deliveryDesc: string;
    swapTitle: string;
    swapDesc: string;
    payTitle: string;
    payDesc: string;
  };
  pdp: {
    backToCatalog: string;
    agesBadge: string;
    saveAmount: (amount: string) => string;
    selectSize: string;
    sizeGuide: string;
    inStock: (qty: number, size: string) => string;
    lowStock: (qty: number, size: string) => string;
    outOfStockNote: (size: string) => string;
    addToBagWithPrice: (price: string) => string;
    addToBagShort: string;
    sizeOutOfStock: string;
    outOfStockShort: string;
    fabricCareTitle: string;
    deliveryPickupTitle: string;
    deliveryPickupDesc: string;
    relatedTitle: string;
    defaultDescription: string;
    defaultFabric: string;
    defaultCare: string;
  };
  sizeGuide: {
    kicker: string;
    title: string;
    intro: string;
    colSize: string;
    colAge: string;
    colHeight: string;
    colChest: string;
    colWaist: string;
    colHips: string;
    footerNote: string;
    close: string;
  };
  ageLabels: Record<StandardAgeSizeKey, string>;
  cart: {
    title: string;
    confirmedTitle: (id: string) => string;
    confirmedDesc: (provider: string) => string;
    customer: string;
    phone: string;
    delivery: string;
    total: string;
    continueShopping: string;
    emptyTitle: string;
    emptyDesc: string;
    browseOutfits: string;
    sizeLabel: (size: string) => string;
    promoLabel: string;
    promoPlaceholder: string;
    apply: string;
    appliedPromo: (code: string, discount: string) => string;
    remove: string;
    promoInvalid: string;
    fastCheckout: string;
    courierTitle: string;
    courierSub: string;
    pickupTitle: string;
    pickupSub: string;
    pickupAddress: string;
    pickupLandmarkHint: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    phoneLabel: string;
    addressLabel: string;
    addressPlaceholder: string;
    paymentMethodLabel: string;
    subtotal: string;
    promoRow: (code: string) => string;
    deliveryRow: string;
    deliveryYandexRate: string;
    free: string;
    payWith: (total: string, provider: string) => string;
    openPaymentApp: (provider: string) => string;
    checkPaymentStatus: string;
    checkingStatus: string;
    paymentStatusPaid: string;
    paymentStatusPending: string;
    paymentPendingHint: (provider: string) => string;
    qrPaymentTitle: string;
    qrPaymentDesc: string;
    placeOrderQr: (total: string) => string;
    qrScanTitle: string;
    qrScanHint: string;
    qrCardLabel: string;
    qrOrderIdLabel: string;
    copyBtn: string;
    copiedBtn: string;
    sendReceiptTgBtn: string;
    downloadQrPdfBtn: string;
    awaitingReceiptStatus: string;
    receiptReviewStatus: (approved: number, required: number) => string;
    paymentStatusCancelled: string;
    paymentSubtitles: {
      Click: string;
      Payme: string;
      Uzum: string;
    };
    submittingOrder: string;
    nameRequiredError: string;
    phoneRequiredError: string;
    addressRequiredError: string;
    signInToCheckoutTitle: string;
    signInToCheckoutDesc: string;
  };
  admin: {
    kicker: string;
    title: string;
    tabProducts: (count: number) => string;
    tabOrders: (count: number) => string;
    tabPromos: (count: number) => string;
    revenueLabel: string;
    revenueSub: string;
    ordersLabel: string;
    ordersSub: (pending: number) => string;
    aovLabel: string;
    aovSub: string;
    catalogLabel: string;
    catalogLive: (count: number) => string;
    catalogDrafts: (count: number) => string;
    filterProductsPlaceholder: string;
    statusAll: string;
    statusDraft: string;
    statusPublished: string;
    statusArchived: string;
    simulateTelegram: string;
    captionFormatLabel: string;
    createDraftBtn: string;
    colProduct: string;
    colSource: string;
    colPrice: string;
    colSizesStock: string;
    colStatusToggle: string;
    noProductsMatch: string;
    pcsTotal: (count: number) => string;
    telegramBot: string;
    adminManual: string;
    ordersTrackerTitle: string;
    orderAll: string;
    orderPending: string;
    orderPaid: string;
    orderShipped: string;
    orderCancelled: string;
    cancelOrderBtn: string;
    colOrderId: string;
    colCustomerDelivery: string;
    colItems: string;
    colPayment: string;
    colTotal: string;
    colStatus: string;
    noOrdersMatch: string;
    createPromoTitle: string;
    createPromoDesc: string;
    promoCodeLabel: string;
    discountTypeLabel: string;
    typePercent: string;
    typeFixed: string;
    valueLabel: string;
    expiresLabel: string;
    activatePromoBtn: string;
    existingPromosTitle: string;
    activeCount: (count: number) => string;
    activeTag: string;
    pausedTag: string;
    expiresWord: string;
    pauseBtn: string;
    enableBtn: string;
    syncLiveBadge: string;
    syncDemoBadge: string;
    refreshBtn: string;
    syncingBtn: string;
    adminKeyTitle: string;
    adminKeyDesc: string;
    adminKeyPlaceholder: string;
    adminKeySubmit: string;
    adminKeyInvalid: string;
    deleteBtn: string;
    confirmDeleteBtn: string;
    cancelBtn: string;
    deletingBtn: string;
    cleanupDraftsBtn: (count: number) => string;
    cleanupArchivedBtn: (count: number) => string;
    cleanupConfirmText: (count: number) => string;
    cleanupConfirmBtn: string;
    cleanupStorageHint: string;
    sellOfflineBtn: string;
    offlineModalTitle: string;
    offlineModalSubtitle: string;
    offlineSizeLabel: string;
    offlineQtyLabel: string;
    offlinePriceLabel: string;
    offlinePaymentLabel: string;
    offlineCash: string;
    offlineCard: string;
    offlineTransfer: string;
    offlineNoteLabel: string;
    offlineNotePlaceholder: string;
    offlineArchiveZeroLabel: string;
    offlineTotalLabel: string;
    offlineConfirmBtn: (totalFormatted: string) => string;
    offlineNoStockHint: string;
    revenueBreakdown: (onlineFormatted: string, offlineFormatted: string) => string;
    offlineCustomerDefault: (note?: string) => string;
    offlineStoreBadge: string;
    qrPaymentLabel: string;
    receiptBadgeChecking: (approved: number, required: number) => string;
    receiptBadgeWaiting: string;
    editBtn: string;
    editModalTitle: string;
    editModalSubtitle: string;
    editTitleLabel: string;
    editCategoryLabel: string;
    editPriceLabel: string;
    editSizesLabel: string;
    editSizeNamePlaceholder: string;
    addSizeBtn: string;
    saveProductBtn: string;
    savingProductBtn: string;
    titleRequiredError: string;
    sizeRequiredError: string;
    sizeDuplicateError: string;
  };
  footer: {
    tagline: string;
    shopByAge: string;
    categories: string;
    support: string;
    sizeGuideLink: string;
    adminLink: string;
    storeLocation: string;
    copyright: string;
    bottomPromise: string;
  };
  toasts: {
    outOfStock: (size: string) => string;
    maxStock: (stock: number, size: string) => string;
    addedToBag: (title: string, size: string) => string;
    orderCreated: (id: string) => string;
    statusUpdated: (status: string) => string;
    draftAdded: (title: string) => string;
    orderStatusUpdated: (id: string, status: string) => string;
    promoActivated: (code: string) => string;
    syncError: (msg: string) => string;
    synced: string;
    productDeleted: (imagesCount: number) => string;
    cleanupDeleted: (productsCount: number, imagesCount: number) => string;
    offlineSaleRecorded: (title: string, size: string, totalFormatted: string) => string;
    productUpdated: (title: string) => string;
  };
  location: {
    openOnMap: string;
    googleMaps: string;
    yandexMaps: string;
  };
  mapPicker: {
    pickOnMapBtn: string;
    changePinBtn: string;
    pinAttachedBadge: string;
    openPinnedMap: string;
    modalTitle: string;
    searchPlaceholder: string;
    useMyLocationBtn: string;
    locatingBtn: string;
    locationDeniedError: string;
    tapMapHint: string;
    resolvingAddress: string;
    selectedAddressLabel: string;
    landmarkLabel: string;
    landmarkPlaceholder: string;
    confirmLocationBtn: string;
    storeMarkerTitle: string;
    mapUnavailableHint: string;
    coordinatesLabel: string;
  };
  auth: {
    continueWithGoogle: string;
    signingIn: string;
    signOut: string;
    telegramConnected: string;
    adminBadge: string;
    verifiedAccountBadge: string;
    signInRequiredOrder: string;
    popupBlockedHint: string;
    tgWaitingTitle: string;
    tgWaitingDesc: string;
    tgOpenBrowserFallback: string;
    tgGoogleRequiredTitle: string;
    tgGoogleRequiredDesc: string;
    tgAuthScreenTitle: string;
    tgAuthScreenDesc: string;
    tgAuthConfirmAs: (email: string) => string;
    tgAuthSwitchAccount: string;
    tgAuthSuccessTitle: string;
    tgAuthSuccessDesc: string;
    tgAuthExpired: string;
    tgLinkedToast: string;
    unlinkGoogle: string;
    signInFailed: string;
    adminRestrictedTitle: string;
    adminRestrictedDesc: string;
  };
  profile: {
    kicker: string;
    title: string;
    subtitle: string;
    signInPromptTitle: string;
    signInPromptDesc: string;
    contactTitle: string;
    contactDesc: string;
    fullNameLabel: string;
    phoneLabel: string;
    addressLabel: string;
    saveProfileBtn: string;
    savingProfileBtn: string;
    profileSaved: string;
    ordersTitle: string;
    noOrdersYet: string;
    browseStore: string;
    cancelUnpaidBtn: string;
    confirmCancelBtn: string;
    cancellingBtn: string;
    keepOrderBtn: string;
    orderCancelledToast: (id: string) => string;
    statusLabels: Record<'pending' | 'processing' | 'paid' | 'shipped' | 'cancelled' | 'refunded', string>;
    trackHint: string;
    sendReceiptTgBtn: string;
    receiptUnderReview: (approved: number, required: number) => string;
    showQrCardBtn: string;
    hideQrCardBtn: string;
  };
  assistant: {
    title: string;
    subtitle: string;
    askAboutProductBtn: string;
    needHelpBtn: string;
    modeProduct: string;
    modeTroubleshoot: string;
    placeholder: string;
    sendBtn: string;
    thinking: string;
    welcomeMessage: string;
    productContextLabel: (title: string) => string;
    clearContext: string;
    quickQuestionsProduct: string[];
    quickQuestionsTroubleshoot: string[];
    openTelegramBot: string;
    unavailableError: string;
  };
  products: Record<string, ProductTranslation>;
  promoDescriptions: Record<string, string>;
}

export const TRANSLATIONS: Record<Language, TranslationBundle> = {
  ru: {
    nav: {
      all: 'Весь каталог',
      hoodies: 'Худи',
      dresses: 'Платья',
      denim: 'Джинсы',
      sets: 'Комплекты',
      sale: 'Скидки',
      admin: 'Админ',
      bag: 'Корзина',
      menu: 'Меню',
      closeMenu: 'Закрыть меню',
      language: 'Язык',
      categoriesHeading: 'Разделы каталога',
      profile: 'Профиль',
      signIn: 'Войти',
      assistant: 'AI Помощник',
      home: 'Главная',
    },
    hero: {
      kickerLeft: 'Возраст 8–16 лет',
      kickerRight: 'Ташкент · Шайхантахурский р-н',
      headline: 'Яркая и удобная одежда на каждый день для девочек 8–16 лет.',
      subtitle:
        'Мягкие хлопковые худи, плиссированные платья для школы и свободные джинсы карго с точной посадкой по возрасту и росту.',
      shopCta: 'Смотреть коллекцию',
      sizeGuideCta: 'Таблица размеров',
      imageAlt:
        'Две девочки в ягодном оверсайз-худи с джинсами карго и школьном кардигане с плиссированной юбкой Marvarid Girls',
    },
    catalog: {
      searchPlaceholder: 'Поиск худи, платьев, джинсов...',
      searchAria: 'Поиск по каталогу одежды',
      clearSearch: 'Очистить поиск',
      filterByAge: 'Возраст:',
      filterByCategory: 'Категория:',
      allAges: 'Все возрасты',
      stylesAvailable: (count) => `Доступно моделей: ${count}`,
      resetFilters: 'Сбросить фильтры',
      emptyTitle: 'Подходящих моделей не найдено',
      emptyDesc:
        'Попробуйте очистить строку поиска или выбрать «Все возрасты», чтобы увидеть всю сезонную коллекцию.',
      showAll: 'Показать все модели',
      savePct: (pct) => `Скидка ${pct}%`,
      quickAddSize: 'Быстрый выбор размера',
      details: 'Подробнее →',
      addTitle: (size, qty) => `Добавить размер ${size} в корзину (осталось ${qty})`,
      outTitle: (size) => `Размера ${size} нет в наличии`,
      loading: 'Загрузка каталога...',
      emptyLiveHint:
        'Опубликованных товаров пока нет. Загрузите фото в Telegram-бот и переключите статус на «Опубликован» в Админ-панели.',
    },
    promises: {
      deliveryTitle: 'Яндекс Доставка и самовывоз',
      deliveryDesc:
        'Отправляем заказы через Яндекс по Ташкенту или бесплатно выдаём при самовывозе в Шайхантахурском р-не, рядом с онкологической больницей.',
      swapTitle: 'Лёгкий обмен размера за 14 дней',
      swapDesc:
        'Ребёнок быстро растёт? Обменяйте неношеную вещь с бирками на размер больше или меньше в течение 14 дней.',
      payTitle: 'Оплата по Единому QR-коду',
      payDesc:
        'Быстрая оплата по единому QR-коду через любое банковское или платёжное приложение Узбекистана с проверкой чека в Telegram.',
    },
    pdp: {
      backToCatalog: 'Назад в каталог',
      agesBadge: 'Возраст 8–16 лет',
      saveAmount: (amount) => `Выгода ${amount}`,
      selectSize: 'Выберите размер (возраст и рост)',
      sizeGuide: 'Таблица размеров',
      inStock: (qty, size) => `В наличии (${qty} шт. в размере ${size})`,
      lowStock: (qty, size) => `Осталось мало — всего ${qty} шт. в размере ${size}`,
      outOfStockNote: (size) => `Размера ${size} нет в наличии — выберите другой`,
      addToBagWithPrice: (price) => `В корзину · ${price}`,
      addToBagShort: 'В корзину',
      sizeOutOfStock: 'Нет в наличии',
      outOfStockShort: 'Нет в наличии',
      fabricCareTitle: 'Ткань и уход',
      deliveryPickupTitle: 'Яндекс Доставка и самовывоз',
      deliveryPickupDesc:
        'Отправка осуществляется с помощью Яндекс (по тарифу сервиса). Самовывоз: Шайхантахурский район, рядом с онкологической больницей.',
      relatedTitle: 'Вам также может понравиться',
      defaultDescription: 'Удобная повседневная модель для девочек 8–16 лет с точной посадкой по возрасту и росту.',
      defaultFabric: 'Натуральный дышащий хлопок',
      defaultCare: 'Деликатная стирка при 30°C.',
    },
    sizeGuide: {
      kicker: 'Памятка по посадке и росту',
      title: 'Таблица размеров для девочек (8–16 лет)',
      intro:
        'Измерьте рост без обуви от макушки до пят. Для худи, курток или если рост на границе размеров, советуем выбрать размер побольше.',
      colSize: 'Размер',
      colAge: 'Возраст',
      colHeight: 'Рост',
      colChest: 'Грудь',
      colWaist: 'Талия',
      colHips: 'Бёдра',
      footerNote:
        'Бесплатный обмен размера в течение 14 дней: Шайхантахурский р-н, рядом с онкологической больницей.',
      close: 'Закрыть',
    },
    ageLabels: {
      '8-9y': '8–9 лет',
      '10-11y': '10–11 лет',
      '12-13y': '12–13 лет',
      '14-16y': '14–16 лет',
    },
    cart: {
      title: 'Корзина',
      confirmedTitle: (id) => `Заказ #${id} оформлен`,
      confirmedDesc: () =>
        'Оплатите заказ по Единому QR-коду в любом банковском приложении и отправьте чек в Telegram-бот.',
      customer: 'Покупатель',
      phone: 'Телефон',
      delivery: 'Доставка',
      total: 'Итого',
      continueShopping: 'Продолжить покупки',
      emptyTitle: 'Корзина пуста',
      emptyDesc:
        'Выберите нужный возраст на любой модели, чтобы добавить её в корзину и оформить заказ за минуту.',
      browseOutfits: 'Выбрать одежду',
      sizeLabel: (size) => `Размер: ${size}`,
      promoLabel: 'Промокод',
      promoPlaceholder: 'Введите промокод',
      apply: 'Применить',
      appliedPromo: (code, discount) => `Промокод ${code} применён (−${discount})`,
      remove: 'Удалить',
      promoInvalid: 'Промокод не найден или неактивен.',
      fastCheckout: 'Быстрое оформление',
      courierTitle: 'Яндекс Доставка',
      courierSub: 'По тарифу Яндекс',
      pickupTitle: 'Самовывоз',
      pickupSub: 'Бесплатно · Шайхантахур',
      pickupAddress: 'Шайхантахурский р-н, рядом с онкологической больницей',
      pickupLandmarkHint: 'Адрес самовывоза: г. Ташкент, Шайхантахурский район, рядом с онкологической больницей.',
      fullNameLabel: 'Имя и фамилия',
      fullNamePlaceholder: 'Нилуфар Каримова',
      phoneLabel: 'Номер телефона (+998)',
      addressLabel: 'Адрес для Яндекс Доставки',
      addressPlaceholder: 'Район, улица, ориентир / квартира',
      paymentMethodLabel: 'Способ оплаты',
      subtotal: 'Товары',
      promoRow: (code) => `Скидка (${code})`,
      deliveryRow: 'Доставка',
      deliveryYandexRate: 'Яндекс (по тарифу)',
      free: 'Бесплатно',
      payWith: (total) => `Оформить заказ · ${total}`,
      openPaymentApp: (provider) => `Перейти к оплате в ${provider}`,
      checkPaymentStatus: 'Проверить статус оплаты',
      checkingStatus: 'Проверяем...',
      paymentStatusPaid: 'Оплачено',
      paymentStatusPending: 'Ожидает оплаты',
      paymentPendingHint: () =>
        'Отправьте фото или PDF-чек оплаты в наш Telegram-бот — после проверки статус обновится автоматически.',
      qrPaymentTitle: 'Оплата по Единому QR-коду',
      qrPaymentDesc:
        'Работает во всех банковских и платёжных приложениях Узбекистана. После оформления откроется QR-код, а чек (фото или PDF) нужно отправить в наш Telegram-бот.',
      placeOrderQr: (total) => `Оформить заказ · ${total}`,
      qrScanTitle: 'Оплатите заказ по Единому QR-коду',
      qrScanHint:
        'Отсканируйте QR в любом банковском/платёжном приложении или переведите сумму на карту ниже, затем отправьте фото или PDF чека в Telegram.',
      qrCardLabel: 'Карта бизнеса по QR',
      qrOrderIdLabel: 'ID заказа (для чека)',
      copyBtn: 'Копировать',
      copiedBtn: 'Скопировано',
      sendReceiptTgBtn: 'Отправить чек в Telegram',
      downloadQrPdfBtn: 'Открыть QR в PDF',
      awaitingReceiptStatus: 'Ожидается оплата по QR и отправка чека в Telegram',
      receiptReviewStatus: (approved, required) =>
        `Чек на проверке (${approved}/${required} админов)`,
      paymentStatusCancelled: 'Заказ отменён',
      paymentSubtitles: {
        Click: 'Uzcard / Humo',
        Payme: 'Paycom касса',
        Uzum: 'Uzum Bank',
      },
      submittingOrder: 'Оформляем заказ...',
      nameRequiredError: 'Укажите ваше имя и фамилию (минимум 2 символа).',
      phoneRequiredError: 'Введите корректный номер телефона (например, +998 90 123 45 67).',
      addressRequiredError: 'Укажите адрес для Яндекс Доставки.',
      signInToCheckoutTitle: 'Войдите через Google, чтобы оформить заказ',
      signInToCheckoutDesc:
        'Каталог доступен всем без входа. Подтверждение через Google защищает магазин от бот-заказов и сохраняет вашу историю покупок.',
    },
    admin: {
      kicker: 'Панель управления · Операции магазина',
      title: 'Админ-панель Marvarid Girls',
      tabProducts: (count) => `Товары (${count})`,
      tabOrders: (count) => `Заказы (${count})`,
      tabPromos: (count) => `Промокоды (${count})`,
      revenueLabel: 'Подтверждённая выручка',
      revenueSub: 'Оплаченные и отправленные заказы',
      ordersLabel: 'Всего заказов',
      ordersSub: (pending) => `Ожидают оплаты: ${pending}`,
      aovLabel: 'Средний чек (AOV)',
      aovSub: 'По завершённым оплатам',
      catalogLabel: 'Состояние каталога',
      catalogLive: (count) => `На витрине: ${count}`,
      catalogDrafts: (count) => `Черновиков из Telegram: ${count}`,
      filterProductsPlaceholder: 'Поиск товара или @загрузчика...',
      statusAll: 'Все',
      statusDraft: 'Черновик',
      statusPublished: 'Опубликован',
      statusArchived: 'Архив',
      simulateTelegram: 'Тест загрузки из Telegram',
      captionFormatLabel: 'Формат подписи Telegram:',
      createDraftBtn: 'Создать черновик',
      colProduct: 'Товар',
      colSource: 'Источник',
      colPrice: 'Цена',
      colSizesStock: 'Размеры и остатки',
      colStatusToggle: 'Статус публикации',
      noProductsMatch: 'По выбранному фильтру товаров нет.',
      pcsTotal: (count) => `всего ${count} шт.`,
      telegramBot: 'Telegram-бот',
      adminManual: 'Добавлено вручную',
      ordersTrackerTitle: 'Трекер заказов',
      orderAll: 'Все',
      orderPending: 'Ожидает',
      orderPaid: 'Оплачен',
      orderShipped: 'Отправлен',
      orderCancelled: 'Отменён',
      cancelOrderBtn: 'Отменить',
      colOrderId: 'Заказ',
      colCustomerDelivery: 'Покупатель и доставка',
      colItems: 'Состав заказа',
      colPayment: 'Оплата',
      colTotal: 'Сумма',
      colStatus: 'Статус',
      noOrdersMatch: 'Заказов с таким статусом нет.',
      createPromoTitle: 'Создать промокод',
      createPromoDesc: 'Активные коды сразу начинают работать в корзине покупателя.',
      promoCodeLabel: 'Код',
      discountTypeLabel: 'Тип скидки',
      typePercent: 'Процент (%)',
      typeFixed: 'Фиксированная (сум)',
      valueLabel: 'Значение',
      expiresLabel: 'Действует до',
      activatePromoBtn: 'Активировать промокод',
      existingPromosTitle: 'Действующие промокоды',
      activeCount: (count) => `активных: ${count}`,
      activeTag: '· Активен',
      pausedTag: '· Пауза',
      expiresWord: 'до',
      pauseBtn: 'Пауза',
      enableBtn: 'Включить',
      syncLiveBadge: 'Синхронизировано с Supabase',
      syncDemoBadge: 'Локальный демо-режим (укажите VITE_API_URL)',
      refreshBtn: 'Обновить',
      syncingBtn: 'Загрузка...',
      adminKeyTitle: 'Введите ключ администратора',
      adminKeyDesc: 'На сервере включён ADMIN_API_KEY. Введите ключ для доступа к товарам и заказам.',
      adminKeyPlaceholder: 'ADMIN_API_KEY',
      adminKeySubmit: 'Войти в админку',
      adminKeyInvalid: 'Неверный ключ администратора.',
      deleteBtn: 'Удалить',
      confirmDeleteBtn: 'Точно удалить?',
      cancelBtn: 'Отмена',
      deletingBtn: 'Удаление...',
      cleanupDraftsBtn: (count) => `Удалить все черновики (${count})`,
      cleanupArchivedBtn: (count) => `Очистить архив (${count})`,
      cleanupConfirmText: (count) =>
        `Удалить безвозвратно ${count} поз. из базы и их фото из хранилища R2?`,
      cleanupConfirmBtn: 'Да, удалить навсегда',
      cleanupStorageHint: 'Освобождает место в Supabase и Cloudflare R2',
      sellOfflineBtn: 'Продано оффлайн',
      offlineModalTitle: 'Оффлайн-продажа в магазине',
      offlineModalSubtitle: 'Спишет остаток и учтёт сумму в выручке (без потери статистики).',
      offlineSizeLabel: 'Какой размер продан?',
      offlineQtyLabel: 'Количество (шт.)',
      offlinePriceLabel: 'Цена продажи за 1 шт. (сум)',
      offlinePaymentLabel: 'Способ оплаты в магазине',
      offlineCash: 'Наличные',
      offlineCard: 'Терминал / Карта',
      offlineTransfer: 'Перевод (P2P)',
      offlineNoteLabel: 'Комментарий (необязательно)',
      offlineNotePlaceholder: 'Например: скидка постоянной клиентке',
      offlineArchiveZeroLabel: 'Убрать в архив, если остаток станет 0 шт.',
      offlineTotalLabel: 'Итого в кассу',
      offlineConfirmBtn: (totalFormatted) => `Провести продажу · ${totalFormatted}`,
      offlineNoStockHint: 'У этого товара сейчас 0 шт. на остатке — сначала добавьте +1 на размере.',
      revenueBreakdown: (onlineFormatted, offlineFormatted) =>
        `Онлайн: ${onlineFormatted} · Оффлайн: ${offlineFormatted}`,
      offlineCustomerDefault: (note) =>
        note ? `Оффлайн-продажа (${note})` : 'Оффлайн-продажа (Магазин)',
      offlineStoreBadge: 'Оффлайн (в магазине)',
      qrPaymentLabel: 'Единый QR',
      receiptBadgeChecking: (approved, required) => `Чек: ${approved}/${required} адм.`,
      receiptBadgeWaiting: 'Ожидает чек',
      editBtn: 'Изменить',
      editModalTitle: 'Редактировать товар',
      editModalSubtitle: 'Измените название, цену, категорию, названия размеров и остатки.',
      editTitleLabel: 'Название товара',
      editCategoryLabel: 'Категория',
      editPriceLabel: 'Цена (сум)',
      editSizesLabel: 'Размеры одежды и остаток (шт.)',
      editSizeNamePlaceholder: 'Размер (напр. 8-9y, S, 128)',
      addSizeBtn: 'Добавить размер',
      saveProductBtn: 'Сохранить изменения',
      savingProductBtn: 'Сохраняем...',
      titleRequiredError: 'Укажите название товара.',
      sizeRequiredError: 'Добавьте хотя бы один размер с названием.',
      sizeDuplicateError: 'Названия размеров не должны повторяться.',
    },
    footer: {
      tagline: 'Стильная и удобная одежда на каждый день для девочек 8–16 лет по всему Узбекистану.',
      shopByAge: 'По возрасту',
      categories: 'Категории',
      support: 'Магазин и помощь',
      sizeGuideLink: 'Таблица размеров и роста',
      adminLink: 'Админ-панель магазина',
      storeLocation: 'Шайхантахурский р-н, рядом с онкологической больницей',
      copyright: '© 2026 Marvarid Girls Узбекистан',
      bottomPromise: 'Яндекс Доставка · Самовывоз: Шайхантахурский р-н',
    },
    toasts: {
      outOfStock: (size) => `Размера ${size} сейчас нет в наличии.`,
      maxStock: (stock, size) => `Достигнут максимум наличия (${stock} шт.) для размера ${size}.`,
      addedToBag: (title, size) => `«${title}» (${size}) добавлен в корзину`,
      orderCreated: (id) => `Заказ #${id} создан`,
      statusUpdated: (status) => `Статус товара изменён: ${status}`,
      draftAdded: (title) => `Черновик из Telegram «${title}» добавлен`,
      orderStatusUpdated: (id, status) => `Заказ #${id}: статус «${status}»`,
      promoActivated: (code) => `Промокод ${code} активирован`,
      syncError: (msg) => `Ошибка сервера: ${msg}`,
      synced: 'Данные обновлены из базы',
      productDeleted: (imagesCount) =>
        imagesCount > 0
          ? `Товар удалён из базы и очищено фото в R2: ${imagesCount} шт.`
          : 'Товар полностью удалён',
      cleanupDeleted: (productsCount, imagesCount) =>
        `Удалено товаров: ${productsCount}, очищено фото в R2: ${imagesCount}`,
      offlineSaleRecorded: (title, size, totalFormatted) =>
        `Продажа учтена: «${title}» (${size}) · +${totalFormatted}`,
      productUpdated: (title) => `Товар обновлён: «${title}»`,
    },
    location: {
      openOnMap: 'Открыть на карте',
      googleMaps: 'Google Карты',
      yandexMaps: 'Яндекс Карты',
    },
    mapPicker: {
      pickOnMapBtn: 'Указать на карте',
      changePinBtn: 'Изменить точку на карте',
      pinAttachedBadge: 'Точка на карте прикреплена для курьера',
      openPinnedMap: 'Точка на карте',
      modalTitle: 'Выберите точку доставки на карте',
      searchPlaceholder: 'Введите улицу, массив или ориентир в Ташкенте...',
      useMyLocationBtn: 'Моё местоположение',
      locatingBtn: 'Определяем...',
      locationDeniedError: 'Не удалось получить GPS. Нажмите на карту или перетащите маркер вручную.',
      tapMapHint: 'Нажмите на карту или перетащите маркер к вашему дому или подъезду.',
      resolvingAddress: 'Определяем адрес...',
      selectedAddressLabel: 'Выбранный адрес',
      landmarkLabel: 'Подъезд, квартира или ориентир (необязательно)',
      landmarkPlaceholder: 'Например: подъезд 2, кв 14, ориентир — школа №12',
      confirmLocationBtn: 'Подставить этот адрес',
      storeMarkerTitle: 'Магазин Marvarid Girls (самовывоз)',
      mapUnavailableHint: 'Не удалось загрузить поиск. Нажмите на нужную точку прямо на карте.',
      coordinatesLabel: 'Координаты',
    },
    auth: {
      continueWithGoogle: 'Войти через Google',
      signingIn: 'Выполняется вход...',
      signOut: 'Выйти',
      telegramConnected: 'Аккаунт Telegram',
      adminBadge: 'Администратор',
      verifiedAccountBadge: 'Подтверждённый Google-аккаунт',
      signInRequiredOrder: 'Для оформления заказа войдите через Google-аккаунт.',
      popupBlockedHint: 'Браузер заблокировал всплывающее окно — перенаправляем на вход Google...',
      tgWaitingTitle: 'Ожидаем подтверждение в браузере…',
      tgWaitingDesc:
        'Войдите в свой Google-аккаунт в открывшемся окне браузера и вернитесь сюда — заказ разблокируется автоматически.',
      tgOpenBrowserFallback: 'Открыть окно входа Google',
      tgGoogleRequiredTitle: 'Требуется вход через Google',
      tgGoogleRequiredDesc:
        'Для защиты от ботов даже в Telegram Mini App нужно один раз подтвердить Google-аккаунт. Окно входа откроется в браузере.',
      tgAuthScreenTitle: 'Подтверждение Google-аккаунта для Telegram',
      tgAuthScreenDesc:
        'Войдите через Google, чтобы оформить заказ в магазине Marvarid Girls в Telegram. Это одноразовая защита от ботов.',
      tgAuthConfirmAs: (email) => `Подтвердить как ${email}`,
      tgAuthSwitchAccount: 'Выбрать другой Google-аккаунт',
      tgAuthSuccessTitle: 'Google-аккаунт подтверждён!',
      tgAuthSuccessDesc: 'Теперь вернитесь в Telegram Mini App — оформление заказа сразу откроется.',
      tgAuthExpired: 'Ссылка устарела. Вернитесь в Telegram и нажмите «Войти через Google» ещё раз.',
      tgLinkedToast: 'Google-аккаунт успешно привязан к Telegram!',
      unlinkGoogle: 'Отвязать Google',
      signInFailed: 'Не удалось выполнить вход через Google. Попробуйте ещё раз.',
      adminRestrictedTitle: 'Доступ ограничен',
      adminRestrictedDesc:
        'Панель управления доступна только администраторам магазина. Войдите через Google-аккаунт администратора или используйте ключ доступа.',
    },
    profile: {
      kicker: 'Личный кабинет · Marvarid Girls',
      title: 'Мой профиль и заказы',
      subtitle: 'Отслеживайте статус оплаты и доставки, управляйте контактами и отменяйте неоплаченные заказы.',
      signInPromptTitle: 'Войдите через Google',
      signInPromptDesc: 'Отслеживайте свои заказы, сохраняйте адрес доставки и быстро оформляйте покупки.',
      contactTitle: 'Данные для доставки',
      contactDesc: 'Подставляются автоматически при оформлении заказа.',
      fullNameLabel: 'Имя и фамилия',
      phoneLabel: 'Номер телефона (+998)',
      addressLabel: 'Адрес по умолчанию',
      saveProfileBtn: 'Сохранить контакты',
      savingProfileBtn: 'Сохраняем...',
      profileSaved: 'Контакты сохранены',
      ordersTitle: 'Мои заказы',
      noOrdersYet: 'У вас пока нет оформленных заказов.',
      browseStore: 'Перейти в каталог',
      cancelUnpaidBtn: 'Отменить заказ',
      confirmCancelBtn: 'Точно отменить?',
      cancellingBtn: 'Отменяем...',
      keepOrderBtn: 'Назад',
      orderCancelledToast: (id) => `Заказ #${id} отменён, товары возвращены на склад`,
      statusLabels: {
        pending: 'Ожидает оплаты',
        processing: 'Проверка чека',
        paid: 'Оплачен',
        shipped: 'Отправлен',
        cancelled: 'Отменён',
        refunded: 'Возврат',
      },
      trackHint: 'Статус обновляется автоматически, как только администраторы проверят ваш чек оплаты по Единому QR-коду.',
      sendReceiptTgBtn: 'Отправить чек в Telegram',
      receiptUnderReview: (approved, required) =>
        `Чек проверяется администраторами (${approved}/${required})`,
      showQrCardBtn: 'Показать Единый QR',
      hideQrCardBtn: 'Скрыть QR',
    },
    assistant: {
      title: 'AI-консультант и поддержка',
      subtitle: 'Помогу выбрать размер, расскажу о ткани и наличии или решу вопрос по заказу и оплате.',
      askAboutProductBtn: 'Спросить AI об этом товаре',
      needHelpBtn: 'Нужна помощь / вопрос AI',
      modeProduct: 'О товаре и размерах',
      modeTroubleshoot: 'Помощь и заказы',
      placeholder: 'Напишите вопрос (например: подойдёт ли на рост 145 см?)...',
      sendBtn: 'Отправить',
      thinking: 'AI печатает ответ...',
      welcomeMessage:
        'Здравствуйте! Я помощник Marvarid Girls. Спросите меня о размерах, ценах, наличии, доставке Яндексом, самовывозе или оплате по Единому QR-коду.',
      productContextLabel: (title) => `Товар: ${title}`,
      clearContext: 'Сбросить товар',
      quickQuestionsProduct: [
        'Какой размер подойдёт на рост 145 см?',
        'Из какой ткани модель и как стирать?',
        'Какие размеры сейчас есть в наличии?',
      ],
      quickQuestionsTroubleshoot: [
        'Как отменить неоплаченный заказ?',
        'Как оплатить по Единому QR-коду и отправить чек?',
        'Где находится самовывоз и сколько стоит Яндекс Доставка?',
      ],
      openTelegramBot: 'Открыть чат в Telegram-боте',
      unavailableError: 'AI-помощник временно недоступен. Попробуйте чуть позже.',
    },
    products: {
      'prod-101': {
        title: 'Комплект из худи и джоггеров Berry Fleece',
        description:
          'Уютное худи из начёсного хлопка и свободные джоггеры на манжетах. Спущенная линия плеч и мягкая ткань идеально подходят для школы, танцев и прогулок.',
        fabric: '85% чесаный хлопок, 15% переработанный полиэстер (320 г/м²)',
        care: 'Машинная стирка при 30°C с изнаночной стороны. Деликатный отжим.',
      },
      'prod-102': {
        title: 'Плиссированное платье с воротником Campus',
        description:
          'Аккуратное тёмно-синее платье с контрастным белым воротничком, чёткой складкой, съёмным поясом и дышащей хлопковой подкладкой.',
        fabric: '68% хлопковый поплин, 29% вискоза, 3% эластан',
        care: 'Деликатная стирка при 30°C. Сушить на плечиках для сохранения складок.',
      },
      'prod-103': {
        title: 'Широкие джинсы карго светлой варки',
        description:
          'Свободные джинсы карго с удобными боковыми карманами и скрытой регулируемой резинкой на талии — садятся идеально по мере роста.',
        fabric: '100% мягкий хлопковый деним (11 унций)',
        care: 'Стирать отдельно при 30°C. Сушить в тени.',
      },
      'prod-104': {
        title: 'Бомбер в стиле колледж Lilac Block',
        description:
          'Лёгкий сиренево-кремовый бомбер с трикотажными манжетами в полоску, удобными кнопками и мягкой подкладкой для весны и осени.',
        fabric: '78% хлопковый твил, 22% полиэстер',
        care: 'Холодная деликатная стирка. Не гладить по нашивкам.',
      },
      'prod-105': {
        title: 'Комплект: полосатый кардиган и брюки Sunshine',
        description:
          'Вязаный кардиган лимонного оттенка на пуговицах и широкие кремовые хлопковые брюки. Легко комбинировать с базовыми футболками.',
        fabric: '100% гребенной хлопок и мягкий твил',
        care: 'Деликатная стирка в холодной воде. Сушить на горизонтальной поверхности.',
      },
      'prod-106': {
        title: 'Ярусное хлопковое платье с крылышками Lilac',
        description:
          'Лёгкое ярусное платье миди из воздушного хлопкового поплина с рукавами-крылышками — отличный вариант на прогулки, праздники и тёплые дни.',
        fabric: '100% дышащий органический хлопковый поплин',
        care: 'Машинная стирка при 30°C. Гладить с изнаночной стороны.',
      },
      'prod-107': {
        title: 'Оверсайз-худи Chill Berry (из Telegram)',
        description:
          'Новая модель, загруженная через Telegram-бота. Мягкий флис с карманом-кенгуру и двойным капюшоном.',
        fabric: '88% хлопок, 12% полиэстер (флис)',
        care: 'Машинная стирка при 30°C.',
      },
      'prod-108': {
        title: 'Прямые джинсы Sky Wash Street (из Telegram)',
        description:
          'Новая модель, загруженная через Telegram-бота. Удобные прямые джинсы средней посадки из мягкого денима.',
        fabric: '100% хлопковый деним',
        care: 'Стирать с изнаночной стороны при 30°C.',
      },
    },
    promoDescriptions: {
      'promo-1': 'Скидка 15% на школьную и повседневную коллекцию',
      'promo-2': 'Скидка 50 000 сум на заказ от 200 000 сум',
    },
  },

  uz: {
    nav: {
      all: 'Barcha kiyimlar',
      hoodies: 'Xudilar',
      dresses: 'Ko‘ylaklar',
      denim: 'Jinsilar',
      sets: 'To‘plamlar',
      sale: 'Chegirma',
      admin: 'Admin',
      bag: 'Savat',
      menu: 'Menyu',
      closeMenu: 'Menyuni yopish',
      language: 'Til',
      categoriesHeading: 'Katalog bo‘limlari',
      profile: 'Profil',
      signIn: 'Kirish',
      assistant: 'AI Yordamchi',
      home: 'Bosh sahifa',
    },
    hero: {
      kickerLeft: '8–16 yoshli qizlar uchun',
      kickerRight: 'Toshkent · Shayxontohur tumani',
      headline: '8–16 yoshli qizlar uchun yorqin va qulay kundalik liboslar.',
      subtitle:
        'Yumshoq paxtali xudi to‘plamlar, maktab uchun plisseli ko‘ylaklar va bo‘yga mos keng jinsilar.',
      shopCta: 'Kolleksiyani ko‘rish',
      sizeGuideCta: 'O‘lcham jadvali',
      imageAlt:
        'Marvarid Girls xudi, jinsi kargo va maktab plisseli yubka kiygan ikki qiz',
    },
    catalog: {
      searchPlaceholder: 'Xudi, ko‘ylak, jinsi qidirish...',
      searchAria: 'Kiyimlar katalogidan qidirish',
      clearSearch: 'Qidiruvni tozalash',
      filterByAge: 'Yosh bo‘yicha:',
      filterByCategory: 'Kategoriya:',
      allAges: 'Barcha yoshlar',
      stylesAvailable: (count) => `${count} ta model mavjud`,
      resetFilters: 'Filterni tozalash',
      emptyTitle: 'Mos kiyimlar topilmadi',
      emptyDesc:
        'Barcha mavsumiy modellarni ko‘rish uchun qidiruvni tozalang yoki «Barcha yoshlar»ni tanlang.',
      showAll: 'Barchasini ko‘rsatish',
      savePct: (pct) => `−${pct}% chegirma`,
      quickAddSize: 'Tez o‘lcham tanlash',
      details: 'Batafsil →',
      addTitle: (size, qty) => `${size} o‘lchamini savatga qo‘shish (${qty} dona bor)`,
      outTitle: (size) => `${size} o‘lchami tugagan`,
      loading: 'Katalog yuklanmoqda...',
      emptyLiveHint:
        'Hozircha sotuvda faol mahsulot yo‘q. Telegram botga rasm yuboring va Admin panelda holatini «Sotuvda»ga o‘zgartiring.',
    },
    promises: {
      deliveryTitle: 'Yandex Delivery va olib ketish',
      deliveryDesc:
        'Buyurtmalarni Toshkent bo‘ylab Yandex orqali yuboramiz yoki Shayxontohur tumani, Onkologiya shifoxonasi yonidan bepul olib ketishingiz mumkin.',
      swapTitle: '14 kun ichida oson almashtirish',
      swapDesc:
        'Qizingiz tez o‘syaptimi? Kiyilmagan va yorliqli kiyimni 14 kun ichida boshqa o‘lchamga almashtirib beramiz.',
      payTitle: 'Yagona QR-kod orqali to‘lov',
      payDesc:
        'O‘zbekistondagi istalgan bank yoki to‘lov ilovasida yagona QR-kod orqali qulay to‘lov va Telegramda chek tasdig‘i.',
    },
    pdp: {
      backToCatalog: 'Katalogga qaytish',
      agesBadge: '8–16 yosh',
      saveAmount: (amount) => `${amount} tejaysiz`,
      selectSize: 'O‘lchamni tanlang (yosh va bo‘y)',
      sizeGuide: 'O‘lcham jadvali',
      inStock: (qty, size) => `Sotuvda bor (${size} o‘lchamida ${qty} dona)`,
      lowStock: (qty, size) => `Kam qoldi — ${size} o‘lchamida atigi ${qty} dona`,
      outOfStockNote: (size) => `${size} o‘lchami tugagan — boshqa o‘lcham tanlang`,
      addToBagWithPrice: (price) => `Savatga qo‘shish · ${price}`,
      addToBagShort: 'Savatga',
      sizeOutOfStock: 'O‘lcham tugagan',
      outOfStockShort: 'Tugagan',
      fabricCareTitle: 'Mato va parvarish',
      deliveryPickupTitle: 'Yandex Delivery va olib ketish',
      deliveryPickupDesc:
        'Yetkazib berish Yandex orqali (xizmat tarifi bo‘yicha). Olib ketish manzili: Shayxontohur tumani, Onkologiya shifoxonasi yonida.',
      relatedTitle: 'Sizga yoqishi mumkin bo‘lgan modellar',
      defaultDescription: '8–16 yoshli qizlar uchun bo‘y va yoshga mos qulay kundalik model.',
      defaultFabric: 'Tabiiy nafas oladigan paxta mato',
      defaultCare: '30°C da ehtiyotkorlik bilan yuving.',
    },
    sizeGuide: {
      kicker: 'Bo‘y va o‘lcham bo‘yicha qo‘llanma',
      title: 'Qizlar o‘lcham jadvali (8–16 yosh)',
      intro:
        'Bo‘yni poyabzalsiz o‘lchang. Xudi, kurtka yoki oraliq bo‘y uchun bir o‘lcham kattarog‘ini tanlashni tavsiya qilamiz.',
      colSize: 'O‘lcham',
      colAge: 'Yosh',
      colHeight: 'Bo‘y',
      colChest: 'Ko‘krak',
      colWaist: 'Bel',
      colHips: 'Son',
      footerNote: '14 kun ichida bepul almashtirish: Shayxontohur tumani, Onkologiya shifoxonasi yonida.',
      close: 'Yopish',
    },
    ageLabels: {
      '8-9y': '8–9 yosh',
      '10-11y': '10–11 yosh',
      '12-13y': '12–13 yosh',
      '14-16y': '14–16 yosh',
    },
    cart: {
      title: 'Savat',
      confirmedTitle: (id) => `Buyurtma #${id} rasmiylashtirildi`,
      confirmedDesc: () =>
        'Istalgan bank ilovasida Yagona QR-kod orqali to‘lov qiling va chekni Telegram botga yuboring.',
      customer: 'Mijoz',
      phone: 'Telefon',
      delivery: 'Yetkazish',
      total: 'Jami',
      continueShopping: 'Xaridni davom ettirish',
      emptyTitle: 'Savatingiz bo‘sh',
      emptyDesc:
        'Istalgan kiyimdan yosh o‘lchamini tanlab savatga qo‘shing va bir zumda buyurtma bering.',
      browseOutfits: 'Kiyimlarni ko‘rish',
      sizeLabel: (size) => `O‘lcham: ${size}`,
      promoLabel: 'Promokod',
      promoPlaceholder: 'Kodni kiriting',
      apply: 'Qo‘llash',
      appliedPromo: (code, discount) => `${code} qo‘llandi (−${discount})`,
      remove: 'O‘chirish',
      promoInvalid: 'Promokod topilmadi yoki faol emas.',
      fastCheckout: 'Tezkor rasmiylashtirish',
      courierTitle: 'Yandex Delivery',
      courierSub: 'Yandex tarifi bo‘yicha',
      pickupTitle: 'Olib ketish',
      pickupSub: 'Bepul · Shayxontohur',
      pickupAddress: 'Shayxontohur tumani, Onkologiya shifoxonasi yonida',
      pickupLandmarkHint: 'Olib ketish manzili: Toshkent sh., Shayxontohur tumani, Onkologiya shifoxonasi yonida.',
      fullNameLabel: 'Ism va familiya',
      fullNamePlaceholder: 'Nilufar Karimova',
      phoneLabel: 'Telefon raqam (+998)',
      addressLabel: 'Yandex yetkazib berish manzili',
      addressPlaceholder: 'Tuman, ko‘cha, mo‘ljal / xonadon',
      paymentMethodLabel: 'To‘lov usuli',
      subtotal: 'Mahsulotlar',
      promoRow: (code) => `Chegirma (${code})`,
      deliveryRow: 'Yetkazib berish',
      deliveryYandexRate: 'Yandex tarifi bo‘yicha',
      free: 'Bepul',
      payWith: (total) => `Buyurtmani tasdiqlash · ${total}`,
      openPaymentApp: (provider) => `${provider} orqali to‘lash`,
      checkPaymentStatus: 'To‘lov holatini tekshirish',
      checkingStatus: 'Tekshirilmoqda...',
      paymentStatusPaid: 'To‘langan',
      paymentStatusPending: 'To‘lov kutilmoqda',
      paymentPendingHint: () =>
        'To‘lov cheki (rasm yoki PDF) ni Telegram botimizga yuboring — tekshiruvdan so‘ng holat avtomatik yangilanadi.',
      qrPaymentTitle: 'Yagona QR-kod orqali to‘lov',
      qrPaymentDesc:
        'O‘zbekistondagi barcha bank va to‘lov ilovalarida ishlaydi. Buyurtmadan so‘ng QR-kod chiqadi, to‘lov chekini (rasm yoki PDF) Telegram botga yuborasiz.',
      placeOrderQr: (total) => `Buyurtma berish · ${total}`,
      qrScanTitle: 'Yagona QR-kod orqali to‘lang',
      qrScanHint:
        'Istalgan ilovada QR-kodni skanerlang yoki quyidagi kartaga o‘tkazing, so‘ng chek rasmini (yoki PDF) Telegram botga yuboring.',
      qrCardLabel: 'QR biznes-karta raqami',
      qrOrderIdLabel: 'Buyurtma ID (chek uchun)',
      copyBtn: 'Nusxalash',
      copiedBtn: 'Nusxalandi',
      sendReceiptTgBtn: 'Telegramga chek yuborish',
      downloadQrPdfBtn: 'QR PDF ni ochish',
      awaitingReceiptStatus: 'QR to‘lov va Telegramga chek kutilmoqda',
      receiptReviewStatus: (approved, required) =>
        `Chek tekshirilmoqda (${approved}/${required} admin)`,
      paymentStatusCancelled: 'Buyurtma bekor qilingan',
      paymentSubtitles: {
        Click: 'Uzcard / Humo',
        Payme: 'Paycom kassa',
        Uzum: 'Uzum Bank',
      },
      submittingOrder: 'Buyurtma yuborilmoqda...',
      nameRequiredError: 'Ism va familiyangizni kiriting (kamida 2 harf).',
      phoneRequiredError: 'To‘g‘ri telefon raqamini kiriting (masalan, +998 90 123 45 67).',
      addressRequiredError: 'Yandex yetkazib berish manzilini kiriting.',
      signInToCheckoutTitle: 'Buyurtma berish uchun Google orqali kiring',
      signInToCheckoutDesc:
        'Katalogni kirishsiz ko‘rish mumkin. Google orqali tasdiqlash do‘konni bot-buyurtmalardan himoya qiladi va xaridlar tarixini saqlaydi.',
    },
    admin: {
      kicker: 'Admin panel · Do‘kon boshqaruvi',
      title: 'Marvarid Girls boshqaruv paneli',
      tabProducts: (count) => `Mahsulotlar (${count})`,
      tabOrders: (count) => `Buyurtmalar (${count})`,
      tabPromos: (count) => `Promokodlar (${count})`,
      revenueLabel: 'Tasdiqlangan tushum',
      revenueSub: 'To‘langan va jo‘natilgan buyurtmalar',
      ordersLabel: 'Jami buyurtmalar',
      ordersSub: (pending) => `To‘lov kutilmoqda: ${pending}`,
      aovLabel: 'O‘rtacha chek (AOV)',
      aovSub: 'Yakunlangan buyurtmalar bo‘yicha',
      catalogLabel: 'Katalog holati',
      catalogLive: (count) => `${count} ta faol`,
      catalogDrafts: (count) => `Telegramdan ${count} ta qoralama`,
      filterProductsPlaceholder: 'Mahsulot yoki @yuklovchini qidirish...',
      statusAll: 'Barchasi',
      statusDraft: 'Qoralama',
      statusPublished: 'Sotuvda',
      statusArchived: 'Arxiv',
      simulateTelegram: 'Telegram yuklashni sinash',
      captionFormatLabel: 'Telegram izoh formati:',
      createDraftBtn: 'Qoralama yaratish',
      colProduct: 'Mahsulot',
      colSource: 'Manba',
      colPrice: 'Narx',
      colSizesStock: 'O‘lcham va qoldiq',
      colStatusToggle: 'Holat',
      noProductsMatch: 'Filter bo‘yicha mahsulot topilmadi.',
      pcsTotal: (count) => `jami ${count} dona`,
      telegramBot: 'Telegram bot',
      adminManual: 'Qo‘lda qo‘shilgan',
      ordersTrackerTitle: 'Buyurtmalar nazorati',
      orderAll: 'Barchasi',
      orderPending: 'Kutilmoqda',
      orderPaid: 'To‘langan',
      orderShipped: 'Jo‘natilgan',
      orderCancelled: 'Bekor qilingan',
      cancelOrderBtn: 'Bekor qilish',
      colOrderId: 'Buyurtma',
      colCustomerDelivery: 'Mijoz va manzil',
      colItems: 'Tarkibi',
      colPayment: 'To‘lov',
      colTotal: 'Summa',
      colStatus: 'Holat',
      noOrdersMatch: 'Ushbu holatda buyurtmalar yo‘q.',
      createPromoTitle: 'Yangi promokod yaratish',
      createPromoDesc: 'Faol kodlar darhol mijoz savatida ishlay boshlaydi.',
      promoCodeLabel: 'Kod',
      discountTypeLabel: 'Chegirma turi',
      typePercent: 'Foiz (%)',
      typeFixed: 'Aniq summa (so‘m)',
      valueLabel: 'Qiymat',
      expiresLabel: 'Amal qilish muddati',
      activatePromoBtn: 'Promokodni faollashtirish',
      existingPromosTitle: 'Mavjud promokodlar',
      activeCount: (count) => `${count} ta faol`,
      activeTag: '· Faol',
      pausedTag: '· To‘xtatilgan',
      expiresWord: 'muddati',
      pauseBtn: 'To‘xtatish',
      enableBtn: 'Yoqish',
      syncLiveBadge: 'Supabase bilan ulangan',
      syncDemoBadge: 'Lokal demo rejim (VITE_API_URL sozlang)',
      refreshBtn: 'Yangilash',
      syncingBtn: 'Yuklanmoqda...',
      adminKeyTitle: 'Admin kalitini kiriting',
      adminKeyDesc: 'Serverda ADMIN_API_KEY yoqilgan. Mahsulot va buyurtmalarni ko‘rish uchun kalitni kiriting.',
      adminKeyPlaceholder: 'ADMIN_API_KEY',
      adminKeySubmit: 'Kirish',
      adminKeyInvalid: 'Admin kaliti noto‘g‘ri.',
      deleteBtn: 'O‘chirish',
      confirmDeleteBtn: 'Rostdan o‘chirilsinmi?',
      cancelBtn: 'Bekor qilish',
      deletingBtn: 'O‘chirilmoqda...',
      cleanupDraftsBtn: (count) => `Barcha qoralamalarni o‘chirish (${count})`,
      cleanupArchivedBtn: (count) => `Arxivni tozalash (${count})`,
      cleanupConfirmText: (count) =>
        `${count} ta mahsulot va ularning R2 xotiradagi rasmlari butunlay o‘chirilsinmi?`,
      cleanupConfirmBtn: 'Ha, butunlay o‘chirish',
      cleanupStorageHint: 'Supabase va Cloudflare R2 xotirasini bo‘shatadi',
      sellOfflineBtn: 'Oflayn sotildi',
      offlineModalTitle: 'Do‘konda oflayn sotuv',
      offlineModalSubtitle: 'Qoldiqdan ayiradi va summani tushumga qo‘shib hisoblaydi.',
      offlineSizeLabel: 'Qaysi o‘lcham sotildi?',
      offlineQtyLabel: 'Soni (dona)',
      offlinePriceLabel: '1 dona sotuv narxi (so‘m)',
      offlinePaymentLabel: 'To‘lov turi',
      offlineCash: 'Naqd pul',
      offlineCard: 'Terminal / Karta',
      offlineTransfer: 'Karta o‘tkazmasi',
      offlineNoteLabel: 'Izoh (ixtiyoriy)',
      offlineNotePlaceholder: 'Masalan: doimiy mijozga chegirma',
      offlineArchiveZeroLabel: 'Qoldiq 0 dona bo‘lsa arxivga o‘tkazish',
      offlineTotalLabel: 'Kassaga jami',
      offlineConfirmBtn: (totalFormatted) => `Sotuvni saqlash · ${totalFormatted}`,
      offlineNoStockHint: 'Bu mahsulotda qoldiq 0 dona — avval o‘lchamga +1 qo‘shing.',
      revenueBreakdown: (onlineFormatted, offlineFormatted) =>
        `Onlayn: ${onlineFormatted} · Oflayn: ${offlineFormatted}`,
      offlineCustomerDefault: (note) =>
        note ? `Oflayn sotuv (${note})` : 'Oflayn sotuv (Do‘kon)',
      offlineStoreBadge: 'Oflayn (do‘konda)',
      qrPaymentLabel: 'Yagona QR',
      receiptBadgeChecking: (approved, required) => `Chek: ${approved}/${required} admin`,
      receiptBadgeWaiting: 'Chek kutilmoqda',
      editBtn: 'Tahrirlash',
      editModalTitle: 'Mahsulotni tahrirlash',
      editModalSubtitle: 'Nomi, narxi, kategoriyasi, kiyim o‘lchamlari va sonini o‘zgartiring.',
      editTitleLabel: 'Mahsulot nomi',
      editCategoryLabel: 'Kategoriya',
      editPriceLabel: 'Narxi (so‘m)',
      editSizesLabel: 'Kiyim o‘lchamlari va qoldiq (dona)',
      editSizeNamePlaceholder: 'O‘lcham (mas. 8-9y, S, 128)',
      addSizeBtn: 'O‘lcham qo‘shish',
      saveProductBtn: 'O‘zgarishlarni saqlash',
      savingProductBtn: 'Saqlanmoqda...',
      titleRequiredError: 'Mahsulot nomini kiriting.',
      sizeRequiredError: 'Kamida bitta o‘lcham nomini kiriting.',
      sizeDuplicateError: 'O‘lcham nomlari takrorlanmasligi kerak.',
    },
    footer: {
      tagline: 'O‘zbekiston bo‘ylab 8–16 yoshli qizlar uchun zamonaviy va qulay kundalik kiyimlar.',
      shopByAge: 'Yosh bo‘yicha',
      categories: 'Kategoriyalar',
      support: 'Do‘kon va yordam',
      sizeGuideLink: 'Yosh va bo‘y jadvali',
      adminLink: 'Admin boshqaruv paneli',
      storeLocation: 'Shayxontohur tumani, Onkologiya shifoxonasi yonida',
      copyright: '© 2026 Marvarid Girls O‘zbekiston',
      bottomPromise: 'Yandex Delivery · Olib ketish: Shayxontohur tumani',
    },
    toasts: {
      outOfStock: (size) => `${size} o‘lchami sotuvda qolmagan.`,
      maxStock: (stock, size) => `${size} o‘lchami uchun maksimal qoldiq (${stock} dona) tanlandi.`,
      addedToBag: (title, size) => `${title} (${size}) savatga qo‘shildi`,
      orderCreated: (id) => `Buyurtma #${id} yaratildi`,
      statusUpdated: (status) => `Mahsulot holati o‘zgardi: ${status}`,
      draftAdded: (title) => `Telegram qoralamasi «${title}» qo‘shildi`,
      orderStatusUpdated: (id, status) => `Buyurtma #${id} holati: ${status}`,
      promoActivated: (code) => `Promokod ${code} faollashtirildi`,
      syncError: (msg) => `Server xatosi: ${msg}`,
      synced: 'Bazadan ma’lumotlar yangilandi',
      productDeleted: (imagesCount) =>
        imagesCount > 0
          ? `Mahsulot o‘chirildi va R2 dan ${imagesCount} ta rasm tozalandi`
          : 'Mahsulot butunlay o‘chirildi',
      cleanupDeleted: (productsCount, imagesCount) =>
        `O‘chirildi: ${productsCount} ta mahsulot, ${imagesCount} ta R2 rasm`,
      offlineSaleRecorded: (title, size, totalFormatted) =>
        `Sotuv qo‘shildi: «${title}» (${size}) · +${totalFormatted}`,
      productUpdated: (title) => `Mahsulot yangilandi: «${title}»`,
    },
    location: {
      openOnMap: 'Xaritada ochish',
      googleMaps: 'Google Maps',
      yandexMaps: 'Yandex Xarita',
    },
    mapPicker: {
      pickOnMapBtn: 'Xaritadan belgilash',
      changePinBtn: 'Nuqtani o‘zgartirish',
      pinAttachedBadge: 'Kuryer uchun xarita nuqtasi biriktirildi',
      openPinnedMap: 'Xaritadagi nuqta',
      modalTitle: 'Yetkazib berish nuqtasini tanlang',
      searchPlaceholder: 'Toshkentdagi ko‘cha, mavze yoki mo‘ljalni kiriting...',
      useMyLocationBtn: 'Mening joylashuvim',
      locatingBtn: 'Aniqlanmoqda...',
      locationDeniedError: 'GPS aniqlanmadi. Xaritani bosing yoki markerni qo‘lda suring.',
      tapMapHint: 'Xaritani bosing yoki markerni uyingiz ustiga suring.',
      resolvingAddress: 'Manzil aniqlanmoqda...',
      selectedAddressLabel: 'Tanlangan manzil',
      landmarkLabel: 'Podyezd, xonadon yoki mo‘ljal (ixtiyoriy)',
      landmarkPlaceholder: 'Masalan: 2-podyezd, 14-xonadon, mo‘ljal — 12-maktab',
      confirmLocationBtn: 'Manzilni qo‘yish',
      storeMarkerTitle: 'Marvarid Girls do‘koni (olib ketish)',
      mapUnavailableHint: 'Qidiruv vaqtincha ishlamadi. Kerakli nuqtani xaritadan bosing.',
      coordinatesLabel: 'Koordinatalar',
    },
    auth: {
      continueWithGoogle: 'Google orqali kirish',
      signingIn: 'Kirilmoqda...',
      signOut: 'Chiqish',
      telegramConnected: 'Telegram akkaunt',
      adminBadge: 'Admin',
      verifiedAccountBadge: 'Tasdiqlangan Google hisobi',
      signInRequiredOrder: 'Buyurtma berish uchun Google akkauntingiz bilan kiring.',
      popupBlockedHint: 'Brauzer oynani blokladi — Google kirish sahifasiga yo‘naltirilmoqda...',
      tgWaitingTitle: 'Brauzerdagi tasdiqlash kutilmoqda…',
      tgWaitingDesc:
        'Ochilgan brauzerda Google akkauntingizga kiring va Telegramga qayting — buyurtma berish avtomatik ochiladi.',
      tgOpenBrowserFallback: 'Google kirish oynasini ochish',
      tgGoogleRequiredTitle: 'Google orqali tasdiqlash kerak',
      tgGoogleRequiredDesc:
        'Botlardan himoyalanish uchun Telegram Mini App ichida ham Google akkauntni bir marta tasdiqlash lozim.',
      tgAuthScreenTitle: 'Telegram uchun Google akkauntni tasdiqlash',
      tgAuthScreenDesc:
        'Marvarid Girls Telegram do‘konida buyurtma berish uchun Google orqali kiring. Bu bir martalik botlardan himoya.',
      tgAuthConfirmAs: (email) => `${email} sifatida tasdiqlash`,
      tgAuthSwitchAccount: 'Boshqa Google akkauntni tanlash',
      tgAuthSuccessTitle: 'Google akkaunt tasdiqlandi!',
      tgAuthSuccessDesc: 'Endi Telegram Mini App’ga qayting — buyurtma berish darhol ochiladi.',
      tgAuthExpired: 'Havola muddati tugagan. Telegramga qaytib, qaytadan urinib ko‘ring.',
      tgLinkedToast: 'Google akkaunti Telegramga muvaffaqiyatli ulandi!',
      unlinkGoogle: 'Googleni uzish',
      signInFailed: 'Google orqali kirib bo‘lmadi. Qaytadan urinib ko‘ring.',
      adminRestrictedTitle: 'Kirish cheklangan',
      adminRestrictedDesc:
        'Boshqaruv paneli faqat do‘kon adminlari uchun. Admin Google akkaunti bilan kiring yoki kalitni kiriting.',
    },
    profile: {
      kicker: 'Shaxsiy kabinet · Marvarid Girls',
      title: 'Mening profilim va buyurtmalar',
      subtitle: 'To‘lov va yetkazib berish holatini kuzating hamda to‘lanmagan buyurtmalarni bekor qiling.',
      signInPromptTitle: 'Google orqali kiring',
      signInPromptDesc: 'Buyurtmalaringizni kuzatish va tez buyurtma berish uchun tizimga kiring.',
      contactTitle: 'Yetkazib berish ma’lumotlari',
      contactDesc: 'Keyingi buyurtmalarda avtomatik to‘ldiriladi.',
      fullNameLabel: 'Ism va familiya',
      phoneLabel: 'Telefon raqam (+998)',
      addressLabel: 'Doimiy manzil',
      saveProfileBtn: 'Saqlash',
      savingProfileBtn: 'Saqlanmoqda...',
      profileSaved: 'Ma’lumotlar saqlandi',
      ordersTitle: 'Mening buyurtmalarim',
      noOrdersYet: 'Hozircha buyurtmalaringiz yo‘q.',
      browseStore: 'Katalogga o‘tish',
      cancelUnpaidBtn: 'Buyurtmani bekor qilish',
      confirmCancelBtn: 'Aniq bekor qilinsinmi?',
      cancellingBtn: 'Bekor qilinmoqda...',
      keepOrderBtn: 'Orqaga',
      orderCancelledToast: (id) => `Buyurtma #${id} bekor qilindi`,
      statusLabels: {
        pending: 'To‘lov kutilmoqda',
        processing: 'Chek tekshirilmoqda',
        paid: 'To‘langan',
        shipped: 'Jo‘natilgan',
        cancelled: 'Bekor qilingan',
        refunded: 'Qaytarilgan',
      },
      trackHint: 'Yagona QR-kod orqali yuborilgan to‘lov cheki adminlar tomonidan tasdiqlangach holat avtomatik yangilanadi.',
      sendReceiptTgBtn: 'Telegramga chek yuborish',
      receiptUnderReview: (approved, required) =>
        `Chek tekshiruvda (${approved}/${required} admin)`,
      showQrCardBtn: 'QR-kodni ko‘rsatish',
      hideQrCardBtn: 'QR-kodni yopish',
    },
    assistant: {
      title: 'AI maslahatchi va yordam',
      subtitle: 'O‘lcham tanlash, mato, qoldiq va buyurtma muammolari bo‘yicha yordam beraman.',
      askAboutProductBtn: 'AI dan mahsulot haqida so‘rash',
      needHelpBtn: 'Yordam / AI savol',
      modeProduct: 'Mahsulot va o‘lcham',
      modeTroubleshoot: 'Yordam va buyurtmalar',
      placeholder: 'Savolingizni yozing (masalan: 145 sm bo‘yga qaysi o‘lcham?)...',
      sendBtn: 'Yuborish',
      thinking: 'AI javob yozmoqda...',
      welcomeMessage:
        'Assalomu alaykum! Men Marvarid Girls yordamchisiman. O‘lchamlar, narxlar, Yandex yetkazib berish, olib ketish yoki Yagona QR-kod orqali to‘lov haqida so‘rashingiz mumkin.',
      productContextLabel: (title) => `Mahsulot: ${title}`,
      clearContext: 'Tozalash',
      quickQuestionsProduct: [
        '145 sm bo‘yga qaysi o‘lcham mos keladi?',
        'Matosi nima va qanday yuviladi?',
        'Hozir qaysi o‘lchamlar sotuvda bor?',
      ],
      quickQuestionsTroubleshoot: [
        'To‘lanmagan buyurtmani qanday bekor qilaman?',
        'Yagona QR-kod orqali qanday to‘lanadi va chek yuboriladi?',
        'Olib ketish manzili qayerda joylashgan?',
      ],
      openTelegramBot: 'Telegram botda yozish',
      unavailableError: 'AI yordamchi vaqtincha mavjud emas. Birozdan so‘ng urinib ko‘ring.',
    },
    products: {
      'prod-101': {
        title: 'Berry Fleece xudi va jogger to‘plami',
        description:
          'Yumshoq paxtali xudi va manjetli qulay shimlar to‘plami. Maktab, to‘garak va dam olish kunlari sayr qilish uchun juda qulay.',
        fabric: '85% taroqlangan paxta, 15% qayta ishlangan poliester (320 g/m²)',
        care: '30°C da teskari ag‘darib yuving. Past haroratda quriting.',
      },
      'prod-102': {
        title: 'Campus yoqali plisseli ko‘ylak',
        description:
          'Oq yoqali to‘q ko‘k rangli nafis ko‘ylak, yechiladigan kamar va nafas oladigan paxta astar bilan tikilgan.',
        fabric: '68% paxta poplin, 29% viskoza, 3% elastan',
        care: '30°C da ehtiyotkorlik bilan yuving. Burmalar saqlanishi uchun ilgichda quriting.',
      },
      'prod-103': {
        title: 'Keng bichimli kargo jinsi shim',
        description:
          'Chuqur yon cho‘ntakli va bel qismida yashirin rezinkali erkin jinsi shim — qizingiz o‘sgani sari qulay turadi.',
        fabric: '100% yumshoq yuvilgan paxta denimi (11oz)',
        care: '30°C da alohida yuving. Soyada quriting.',
      },
      'prod-104': {
        title: 'Lilac kollej uslubidagi bomber kurtka',
        description:
          'Bahor va kuz uchun yengil siyohrang-krem rangli bomber kurtka, tugmali old qismi va yumshoq astarli.',
        fabric: '78% paxta tvil, 22% poliester',
        care: 'Sovuq suvda yuving. Kashta ustidan dazmollamang.',
      },
      'prod-105': {
        title: 'Sunshine yo‘l-yo‘l kardigan va shim to‘plami',
        description:
          'Och sariq rangli tugmali kardigan va keng krem rangli paxta shimlar. Kundalik futbolkalar bilan osongina moslanadi.',
        fabric: '100% sifatli paxta trikotaji va tvil',
        care: 'Sovuq suvda yuving. Tekis yuzada quriting.',
      },
      'prod-106': {
        title: 'Lilac qavatli yengil paxta ko‘ylak',
        description:
          'Qanot yengli va yengil poplin matodan tikilgan midi ko‘ylak — tug‘ilgan kunlar va iliq Toshkent kunlari uchun ajoyib tanlov.',
        fabric: '100% nafas oladigan organik paxta poplini',
        care: '30°C da yuving. Teskari tomondan dazmollang.',
      },
      'prod-107': {
        title: 'Chill Berry keng xudi (Telegramdan)',
        description:
          'Telegram bot orqali yuklangan yangi model. Yumshoq flis mato, old cho‘ntak va ikki qavatli kapyushon.',
        fabric: '88% paxta, 12% poliester flis',
        care: '30°C da mashinada yuving.',
      },
      'prod-108': {
        title: 'Sky Wash to‘g‘ri bichimli jinsi (Telegramdan)',
        description:
          'Telegram bot orqali yuklangan yangi model. Yumshoq denimdan tikilgan qulay to‘g‘ri bichimli jinsi.',
        fabric: '100% paxta denimi',
        care: '30°C da teskari ag‘darib yuving.',
      },
    },
    promoDescriptions: {
      'promo-1': 'Maktab va kundalik kiyimlar uchun 15% chegirma',
      'promo-2': '200 000 so‘mdan yuqori buyurtmaga 50 000 so‘m chegirma',
    },
  },

  en: {
    nav: {
      all: 'Shop All',
      hoodies: 'Hoodies',
      dresses: 'Dresses',
      denim: 'Denim',
      sets: 'Sets',
      sale: 'Sale',
      admin: 'Admin',
      bag: 'Bag',
      menu: 'Menu',
      closeMenu: 'Close menu',
      language: 'Language',
      categoriesHeading: 'Catalog Sections',
      profile: 'Profile',
      signIn: 'Sign In',
      assistant: 'AI Help',
      home: 'Home',
    },
    hero: {
      kickerLeft: 'Ages 8 to 16',
      kickerRight: 'Tashkent · Shaykhantahur District',
      headline: 'Bright, modern outfits made for growing girls.',
      subtitle:
        'Soft cotton fleece sets, pleated school dresses, and relaxed cargo denim sized by age and height—easy to wear every day.',
      shopCta: 'Shop Collection',
      sizeGuideCta: 'Size Guide',
      imageAlt:
        'Two girls wearing Marvarid Girls berry fleece hoodie with cargo jeans and navy pleated skirt with varsity cardigan',
    },
    catalog: {
      searchPlaceholder: 'Search hoodies, dresses, denim...',
      searchAria: 'Search clothing catalog',
      clearSearch: 'Clear search',
      filterByAge: 'Filter by Age:',
      filterByCategory: 'Category:',
      allAges: 'All Ages',
      stylesAvailable: (count) => `${count} styles available`,
      resetFilters: 'Reset filters',
      emptyTitle: 'No matching outfits found',
      emptyDesc:
        'Try clearing your search or switching back to All Ages to browse our full seasonal collection.',
      showAll: 'Show All Outfits',
      savePct: (pct) => `Save ${pct}%`,
      quickAddSize: 'Quick add size',
      details: 'Details →',
      addTitle: (size, qty) => `Add ${size} to bag (${qty} left)`,
      outTitle: (size) => `${size} out of stock`,
      loading: 'Loading catalog...',
      emptyLiveHint:
        'No published outfits yet. Send a product photo to your Telegram bot and switch its status to Published in the Admin Dashboard.',
    },
    promises: {
      deliveryTitle: 'Yandex Delivery & Local Pickup',
      deliveryDesc:
        'Orders are dispatched via Yandex Delivery across Tashkent, or picked up free in Shaykhantahur district near the Oncology Hospital.',
      swapTitle: '14-day easy size swap',
      swapDesc:
        'Growing fast? Swap any unworn outfit with tags for the next age size up or down within 14 days.',
      payTitle: 'Unified QR Code Payments',
      payDesc:
        'Instant payment via Unified QR Code from any banking or payment app in Uzbekistan, with receipt verification in Telegram.',
    },
    pdp: {
      backToCatalog: 'Back to Catalog',
      agesBadge: 'Ages 8–16',
      saveAmount: (amount) => `Save ${amount}`,
      selectSize: 'Select Size (Age & Height)',
      sizeGuide: 'Size Guide',
      inStock: (qty, size) => `In stock (${qty} available in ${size})`,
      lowStock: (qty, size) => `Low stock — only ${qty} left in ${size}`,
      outOfStockNote: (size) => `Out of stock in ${size} — select another size`,
      addToBagWithPrice: (price) => `Add to Bag · ${price}`,
      addToBagShort: 'Add to Bag',
      sizeOutOfStock: 'Size Out of Stock',
      outOfStockShort: 'Out of Stock',
      fabricCareTitle: 'Fabric & Care',
      deliveryPickupTitle: 'Yandex Delivery & Pickup',
      deliveryPickupDesc:
        'Delivered via Yandex Delivery (at Yandex rate). Free pickup: Shaykhantahur district, near the Oncology Hospital.',
      relatedTitle: 'More styles she might love',
      defaultDescription: 'Comfortable everyday outfit sized for girls aged 8–16.',
      defaultFabric: 'Breathable cotton blend',
      defaultCare: 'Gentle machine wash at 30°C.',
    },
    sizeGuide: {
      kicker: 'Fit & Height Reference',
      title: 'Girls Size Guide (Ages 8–16)',
      intro:
        'Measure height barefoot from head to toe. For hoodies, jackets, or if your daughter is between sizes, we recommend choosing one size up for a relaxed fit.',
      colSize: 'Size',
      colAge: 'Age',
      colHeight: 'Height',
      colChest: 'Chest',
      colWaist: 'Waist',
      colHips: 'Hips',
      footerNote: 'Free 14-day size exchange at our pickup point in Shaykhantahur district, near the Oncology Hospital.',
      close: 'Close',
    },
    ageLabels: {
      '8-9y': '8–9 years',
      '10-11y': '10–11 years',
      '12-13y': '12–13 years',
      '14-16y': '14–16 years',
    },
    cart: {
      title: 'Shopping Bag',
      confirmedTitle: (id) => `Order #${id} Confirmed`,
      confirmedDesc: () =>
        'Pay via the Unified QR Code in any banking app, then send your receipt photo or PDF in Telegram.',
      customer: 'Customer',
      phone: 'Phone',
      delivery: 'Delivery',
      total: 'Total',
      continueShopping: 'Continue Shopping',
      emptyTitle: 'Your bag is empty',
      emptyDesc:
        'Pick an age size on any outfit to add it to your bag and check out in seconds.',
      browseOutfits: 'Browse Outfits',
      sizeLabel: (size) => `Size: ${size}`,
      promoLabel: 'Promo Code',
      promoPlaceholder: 'Enter code',
      apply: 'Apply',
      appliedPromo: (code, discount) => `Applied ${code} (−${discount})`,
      remove: 'Remove',
      promoInvalid: 'Promo code not found or inactive.',
      fastCheckout: 'Fast Checkout',
      courierTitle: 'Yandex Delivery',
      courierSub: 'Yandex Go rate',
      pickupTitle: 'Store Pickup',
      pickupSub: 'Free · Shaykhantahur',
      pickupAddress: 'Shaykhantahur district, near the Oncology Hospital',
      pickupLandmarkHint: 'Pickup address: Tashkent, Shaykhantahur district, near the Oncology Hospital.',
      fullNameLabel: 'Full Name',
      fullNamePlaceholder: 'Nilufar Karimova',
      phoneLabel: 'Phone Number (+998)',
      addressLabel: 'Yandex Delivery Address',
      addressPlaceholder: 'District, street, landmark / apt',
      paymentMethodLabel: 'Payment Method',
      subtotal: 'Subtotal',
      promoRow: (code) => `Promo (${code})`,
      deliveryRow: 'Delivery',
      deliveryYandexRate: 'Yandex rate',
      free: 'Free',
      payWith: (total) => `Place Order · ${total}`,
      openPaymentApp: (provider) => `Pay now with ${provider}`,
      checkPaymentStatus: 'Refresh payment status',
      checkingStatus: 'Checking...',
      paymentStatusPaid: 'Paid',
      paymentStatusPending: 'Awaiting payment',
      paymentPendingHint: () =>
        'Send your payment receipt screenshot or PDF in Telegram so admins can verify it.',
      qrPaymentTitle: 'Unified QR Code Payment',
      qrPaymentDesc:
        'Works with any banking or payment app in Uzbekistan. After placing the order, scan the Unified QR code and send your receipt photo or PDF to our Telegram bot.',
      placeOrderQr: (total) => `Place Order · ${total}`,
      qrScanTitle: 'Pay via Unified QR Code',
      qrScanHint:
        'Scan the QR in any banking/payment app or transfer to the card below, then send your receipt photo or PDF in Telegram.',
      qrCardLabel: 'QR Business Card',
      qrOrderIdLabel: 'Order ID',
      copyBtn: 'Copy',
      copiedBtn: 'Copied',
      sendReceiptTgBtn: 'Send receipt in Telegram',
      downloadQrPdfBtn: 'Open QR PDF',
      awaitingReceiptStatus: 'Awaiting QR payment & Telegram receipt',
      receiptReviewStatus: (approved, required) =>
        `Receipt under review (${approved}/${required} admins)`,
      paymentStatusCancelled: 'Order Cancelled',
      paymentSubtitles: {
        Click: 'Uzcard / Humo',
        Payme: 'Paycom checkout',
        Uzum: 'Uzum Bank',
      },
      submittingOrder: 'Placing order...',
      nameRequiredError: 'Please enter your full name (at least 2 characters).',
      phoneRequiredError: 'Please enter a valid phone number (e.g. +998 90 123 45 67).',
      addressRequiredError: 'Please enter your Yandex delivery address.',
      signInToCheckoutTitle: 'Sign in with Google to place your order',
      signInToCheckoutDesc:
        'Browsing the catalog is open to everyone. Google verification protects checkout from spam bots and lets you track your orders.',
    },
    admin: {
      kicker: 'Admin Workspace · Store Operations',
      title: 'Marvarid Girls Dashboard',
      tabProducts: (count) => `Products (${count})`,
      tabOrders: (count) => `Orders (${count})`,
      tabPromos: (count) => `Promo Codes (${count})`,
      revenueLabel: 'Confirmed Revenue',
      revenueSub: 'Paid & shipped orders',
      ordersLabel: 'Total Orders',
      ordersSub: (pending) => `${pending} pending payment`,
      aovLabel: 'Average Order Value',
      aovSub: 'Per completed checkout',
      catalogLabel: 'Catalog Status',
      catalogLive: (count) => `${count} Live`,
      catalogDrafts: (count) => `${count} Telegram draft(s) awaiting review`,
      filterProductsPlaceholder: 'Filter products or @uploader...',
      statusAll: 'All',
      statusDraft: 'Draft',
      statusPublished: 'Published',
      statusArchived: 'Archived',
      simulateTelegram: 'Simulate Telegram Upload',
      captionFormatLabel: 'Telegram Caption Format:',
      createDraftBtn: 'Create Draft Row',
      colProduct: 'Product',
      colSource: 'Source',
      colPrice: 'Price (UZS)',
      colSizesStock: 'Age Sizes & Stock',
      colStatusToggle: 'Status Toggle',
      noProductsMatch: 'No products match the current filter.',
      pcsTotal: (count) => `${count} pcs total`,
      telegramBot: 'Telegram Bot',
      adminManual: 'Admin Manual',
      ordersTrackerTitle: 'Customer Orders Tracker',
      orderAll: 'All',
      orderPending: 'Pending',
      orderPaid: 'Paid',
      orderShipped: 'Shipped',
      orderCancelled: 'Cancelled',
      cancelOrderBtn: 'Cancel',
      colOrderId: 'Order ID',
      colCustomerDelivery: 'Customer & Delivery',
      colItems: 'Items',
      colPayment: 'Payment',
      colTotal: 'Total',
      colStatus: 'Status',
      noOrdersMatch: 'No orders in this status.',
      createPromoTitle: 'Create Promo Code',
      createPromoDesc: 'Active codes work immediately inside the customer shopping bag drawer.',
      promoCodeLabel: 'Code',
      discountTypeLabel: 'Discount Type',
      typePercent: 'Percentage (%)',
      typeFixed: 'Fixed (UZS)',
      valueLabel: 'Value',
      expiresLabel: 'Expiration Date',
      activatePromoBtn: 'Activate Promo Code',
      existingPromosTitle: 'Existing Promo Codes',
      activeCount: (count) => `${count} active`,
      activeTag: '· Active',
      pausedTag: '· Paused',
      expiresWord: 'Expires',
      pauseBtn: 'Pause',
      enableBtn: 'Enable',
      syncLiveBadge: 'Connected to Supabase',
      syncDemoBadge: 'Local demo mode (set VITE_API_URL)',
      refreshBtn: 'Refresh',
      syncingBtn: 'Syncing...',
      adminKeyTitle: 'Enter Admin Key',
      adminKeyDesc: 'ADMIN_API_KEY is enabled on the server. Enter the key to manage products and orders.',
      adminKeyPlaceholder: 'ADMIN_API_KEY',
      adminKeySubmit: 'Unlock Admin',
      adminKeyInvalid: 'Invalid admin key.',
      deleteBtn: 'Delete',
      confirmDeleteBtn: 'Confirm delete?',
      cancelBtn: 'Cancel',
      deletingBtn: 'Deleting...',
      cleanupDraftsBtn: (count) => `Delete all drafts (${count})`,
      cleanupArchivedBtn: (count) => `Purge archived (${count})`,
      cleanupConfirmText: (count) =>
        `Permanently delete ${count} item(s) from database and remove their photos from R2 storage?`,
      cleanupConfirmBtn: 'Yes, delete forever',
      cleanupStorageHint: 'Frees space in Supabase and Cloudflare R2',
      sellOfflineBtn: 'Sold offline',
      offlineModalTitle: 'Record In-Store Offline Sale',
      offlineModalSubtitle: 'Deducts size stock and adds revenue directly to confirmed store totals.',
      offlineSizeLabel: 'Which size was sold?',
      offlineQtyLabel: 'Quantity (pcs)',
      offlinePriceLabel: 'Sale price per item (UZS)',
      offlinePaymentLabel: 'In-store payment method',
      offlineCash: 'Cash',
      offlineCard: 'Card Terminal',
      offlineTransfer: 'Card Transfer',
      offlineNoteLabel: 'Note (optional)',
      offlineNotePlaceholder: 'e.g. Boutique discount applied',
      offlineArchiveZeroLabel: 'Move to Archive if total stock reaches 0',
      offlineTotalLabel: 'Total to revenue',
      offlineConfirmBtn: (totalFormatted) => `Record Sale · ${totalFormatted}`,
      offlineNoStockHint: 'Total stock is currently 0 — increment a size stock (+1) first.',
      revenueBreakdown: (onlineFormatted, offlineFormatted) =>
        `Online: ${onlineFormatted} · Offline: ${offlineFormatted}`,
      offlineCustomerDefault: (note) =>
        note ? `Offline sale (${note})` : 'Offline Store Sale',
      offlineStoreBadge: 'Offline (In-store)',
      qrPaymentLabel: 'Unified QR',
      receiptBadgeChecking: (approved, required) => `Receipt: ${approved}/${required} admin`,
      receiptBadgeWaiting: 'Awaiting receipt',
      editBtn: 'Edit',
      editModalTitle: 'Edit Product',
      editModalSubtitle: 'Update product name, price, category, size labels, and stock.',
      editTitleLabel: 'Product Name',
      editCategoryLabel: 'Category',
      editPriceLabel: 'Price (UZS)',
      editSizesLabel: 'Clothing Sizes & Stock (pcs)',
      editSizeNamePlaceholder: 'Size (e.g. 8-9y, S, 128)',
      addSizeBtn: 'Add size',
      saveProductBtn: 'Save Changes',
      savingProductBtn: 'Saving...',
      titleRequiredError: 'Please enter a product name.',
      sizeRequiredError: 'Add at least one size label.',
      sizeDuplicateError: 'Size labels must be unique.',
    },
    footer: {
      tagline: 'Trendy, comfortable everyday outfits for girls aged 8 to 16 across Uzbekistan.',
      shopByAge: 'Shop by Age',
      categories: 'Categories',
      support: 'Store & Support',
      sizeGuideLink: 'Age & Height Size Guide',
      adminLink: 'Admin Operations Panel',
      storeLocation: 'Shaykhantahur district, near Oncology Hospital',
      copyright: '© 2026 Marvarid Girls Uzbekistan',
      bottomPromise: 'Yandex Delivery · Pickup: Shaykhantahur district',
    },
    toasts: {
      outOfStock: (size) => `Size ${size} is out of stock.`,
      maxStock: (stock, size) => `Maximum available stock (${stock}) reached for ${size}.`,
      addedToBag: (title, size) => `Added ${title} (${size}) to bag`,
      orderCreated: (id) => `Order #${id} created`,
      statusUpdated: (status) => `Product status set to ${status}`,
      draftAdded: (title) => `Telegram draft "${title}" added`,
      orderStatusUpdated: (id, status) => `Order #${id} marked as ${status}`,
      promoActivated: (code) => `Promo code ${code} activated`,
      syncError: (msg) => `Server error: ${msg}`,
      synced: 'Synced from database',
      productDeleted: (imagesCount) =>
        imagesCount > 0
          ? `Deleted product & freed ${imagesCount} R2 photo(s)`
          : 'Product permanently deleted',
      cleanupDeleted: (productsCount, imagesCount) =>
        `Deleted ${productsCount} product(s) & freed ${imagesCount} R2 photo(s)`,
      offlineSaleRecorded: (title, size, totalFormatted) =>
        `Offline sale recorded: ${title} (${size}) · +${totalFormatted}`,
      productUpdated: (title) => `Product updated: ${title}`,
    },
    location: {
      openOnMap: 'Open on map',
      googleMaps: 'Google Maps',
      yandexMaps: 'Yandex Maps',
    },
    mapPicker: {
      pickOnMapBtn: 'Pick on map',
      changePinBtn: 'Change map pin',
      pinAttachedBadge: 'Map pin attached for courier',
      openPinnedMap: 'Pinned location',
      modalTitle: 'Select delivery point on map',
      searchPlaceholder: 'Search street, district, or landmark in Tashkent...',
      useMyLocationBtn: 'Use my location',
      locatingBtn: 'Locating...',
      locationDeniedError: 'Could not detect GPS. Tap the map or drag the pin manually.',
      tapMapHint: 'Tap anywhere on the map or drag the marker to your entrance.',
      resolvingAddress: 'Resolving address...',
      selectedAddressLabel: 'Selected address',
      landmarkLabel: 'Apartment, entrance, or landmark (optional)',
      landmarkPlaceholder: 'e.g. Entrance 2, Apt 14, near School #12',
      confirmLocationBtn: 'Use this address',
      storeMarkerTitle: 'Marvarid Girls Store (Pickup)',
      mapUnavailableHint: 'Search could not load. Tap the desired point directly on the map.',
      coordinatesLabel: 'Coordinates',
    },
    auth: {
      continueWithGoogle: 'Continue with Google',
      signingIn: 'Signing in...',
      signOut: 'Sign Out',
      telegramConnected: 'Telegram Account',
      adminBadge: 'Admin',
      verifiedAccountBadge: 'Verified Google Account',
      signInRequiredOrder: 'Please sign in with your Google account to place an order.',
      popupBlockedHint: 'Popup was blocked — redirecting to Google sign-in...',
      tgWaitingTitle: 'Waiting for browser confirmation…',
      tgWaitingDesc:
        'Sign in with Google in the browser tab that opened, then switch back to Telegram — checkout unlocks automatically.',
      tgOpenBrowserFallback: 'Open Google Sign-In Page',
      tgGoogleRequiredTitle: 'Google Verification Required',
      tgGoogleRequiredDesc:
        'To block bots, please verify your Google account once before ordering inside Telegram Mini App.',
      tgAuthScreenTitle: 'Verify Google Account for Telegram',
      tgAuthScreenDesc:
        'Sign in with Google to unlock checkout inside the Marvarid Girls Telegram Mini App.',
      tgAuthConfirmAs: (email) => `Continue as ${email}`,
      tgAuthSwitchAccount: 'Use another Google account',
      tgAuthSuccessTitle: 'Google Account Verified!',
      tgAuthSuccessDesc: 'Return to the Telegram Mini App now — your checkout is ready.',
      tgAuthExpired: 'Verification link expired. Go back to Telegram and tap Continue with Google again.',
      tgLinkedToast: 'Google account linked to Telegram!',
      unlinkGoogle: 'Unlink Google',
      signInFailed: 'Google sign-in could not be completed. Please try again.',
      adminRestrictedTitle: 'Admin Access Required',
      adminRestrictedDesc:
        'The store operations panel is restricted to authorized store admins. Sign in with an admin Google account or enter the access key.',
    },
    profile: {
      kicker: 'Customer Account · Marvarid Girls',
      title: 'My Profile & Orders',
      subtitle: 'Track payment and delivery status, save checkout details, and cancel unpaid orders.',
      signInPromptTitle: 'Sign in with Google',
      signInPromptDesc: 'Track your orders, save delivery details, and check out faster.',
      contactTitle: 'Saved Delivery Details',
      contactDesc: 'Pre-filled automatically when checking out.',
      fullNameLabel: 'Full Name',
      phoneLabel: 'Phone Number (+998)',
      addressLabel: 'Default Delivery Address',
      saveProfileBtn: 'Save Contact Details',
      savingProfileBtn: 'Saving...',
      profileSaved: 'Profile saved',
      ordersTitle: 'My Orders',
      noOrdersYet: 'You have not placed any orders yet.',
      browseStore: 'Browse Outfits',
      cancelUnpaidBtn: 'Cancel Unpaid Order',
      confirmCancelBtn: 'Confirm Cancel?',
      cancellingBtn: 'Cancelling...',
      keepOrderBtn: 'Keep Order',
      orderCancelledToast: (id) => `Order #${id} cancelled and stock restored`,
      statusLabels: {
        pending: 'Awaiting Payment',
        processing: 'Verifying Receipt',
        paid: 'Paid',
        shipped: 'Shipped',
        cancelled: 'Cancelled',
        refunded: 'Refunded',
      },
      trackHint: 'Status updates automatically once all store admins verify your Unified QR receipt.',
      sendReceiptTgBtn: 'Send receipt in Telegram',
      receiptUnderReview: (approved, required) =>
        `Receipt verification (${approved}/${required} admins)`,
      showQrCardBtn: 'Show Unified QR',
      hideQrCardBtn: 'Hide QR',
    },
    assistant: {
      title: 'AI Product & Support Assistant',
      subtitle: 'Ask about sizing, fabric, live stock, or get troubleshooting help for orders and payments.',
      askAboutProductBtn: 'Ask AI about this outfit',
      needHelpBtn: 'Help / Ask AI',
      modeProduct: 'Product & Sizing',
      modeTroubleshoot: 'Order Troubleshooting',
      placeholder: 'Ask a question (e.g., What size fits 145 cm height?)...',
      sendBtn: 'Send',
      thinking: 'Thinking...',
      welcomeMessage:
        'Hello! I am the Marvarid Girls assistant. Ask me about age sizing, fabric & care, live stock, Yandex delivery, pickup location, or Unified QR Code payments.',
      productContextLabel: (title) => `Product: ${title}`,
      clearContext: 'Clear product',
      quickQuestionsProduct: [
        'Which age size fits 145 cm height?',
        'What is the fabric and washing care?',
        'Which sizes are currently in stock?',
      ],
      quickQuestionsTroubleshoot: [
        'How do I cancel an unpaid order?',
        'How do I pay by Unified QR Code and send my receipt?',
        'Where is the store pickup point and how does Yandex Delivery work?',
      ],
      openTelegramBot: 'Chat in Telegram Bot',
      unavailableError: 'AI assistant is currently unavailable. Please try again shortly.',
    },
    products: {
      'prod-101': {
        title: 'Berry Fleece Hoodie & Jogger Set',
        description:
          'Brushed heavyweight cotton fleece hoodie paired with matching cuffed joggers. Relaxed drop-shoulder cut built for school mornings, dance practice, and weekend hangouts.',
        fabric: '85% Combed Cotton, 15% Recycled Polyester (320gsm)',
        care: 'Machine wash cold at 30°C inside out. Tumble dry low.',
      },
      'prod-102': {
        title: 'Campus Collar Pleated Dress',
        description:
          'Crisp contrast-collar navy dress with knife pleats, removable waist belt, and soft cotton lining for breathable comfort all day.',
        fabric: '68% Cotton Poplin, 29% Viscose, 3% Elastane',
        care: 'Gentle wash at 30°C. Hang dry to hold crisp pleats.',
      },
      'prod-103': {
        title: 'Wide-Leg Utility Cargo Denim',
        description:
          'Light-wash relaxed wide-leg cargo jeans with deep side pockets and an internal adjustable elastic waist tab so they fit comfortably as she grows.',
        fabric: '100% Soft-Wash Cotton Denim (11oz)',
        care: 'Wash separately at 30°C. Line dry in shade.',
      },
      'prod-104': {
        title: 'Lilac Color-Block Varsity Bomber',
        description:
          'Lightweight lilac and cream varsity jacket with striped rib-knit cuffs, snap-button front, and soft brushed lining built for spring and autumn layering.',
        fabric: '78% Cotton Twill, 22% Polyester',
        care: 'Machine wash cold gentle cycle. Do not iron directly on embroidery.',
      },
      'prod-105': {
        title: 'Sunshine Stripe Knit & Chino Set',
        description:
          'Butter-yellow striped button cardigan paired with cream wide-leg cotton trousers. Breathable, cheerful, and easy to mix and match with existing wardrobe basics.',
        fabric: '100% Combed Cotton Knit & Twill',
        care: 'Gentle cold wash. Dry flat to keep cardigan shape.',
      },
      'prod-106': {
        title: 'Lilac Tiered Flutter Cotton Dress',
        description:
          'Airy tiered cotton poplin midi dress with flutter sleeves and soft gathering—effortless for birthdays, family outings, and warm Tashkent afternoons.',
        fabric: '100% Breathable Organic Cotton Poplin',
        care: 'Machine wash at 30°C. Warm iron on reverse.',
      },
      'prod-107': {
        title: 'Chill Oversized Berry Zip Hoodie',
        description:
          'Freshly uploaded via Telegram Bot. Soft brushed berry fleece hoodie with kangaroo pocket and double-lined hood.',
        fabric: '88% Cotton, 12% Polyester Fleece',
        care: 'Machine wash cold at 30°C.',
      },
      'prod-108': {
        title: 'Sky Wash Relaxed Street Jeans',
        description:
          'Freshly uploaded via Telegram Bot. Mid-rise relaxed straight-leg denim washed for immediate softness.',
        fabric: '100% Cotton Denim',
        care: 'Machine wash inside out at 30°C.',
      },
    },
    promoDescriptions: {
      'promo-1': '15% off Back to School essentials',
      'promo-2': '50 000 UZS off any order over 200 000 UZS',
    },
  },
};

export function getLocalizedProductText(
  productId: string,
  lang: Language,
  fallback: ProductTranslation,
): ProductTranslation {
  const translated = TRANSLATIONS[lang].products[productId];
  if (!translated) return fallback;
  const defaultEnTitle = TRANSLATIONS.en.products[productId]?.title;
  if (defaultEnTitle && fallback.title && fallback.title !== defaultEnTitle) {
    return { ...translated, title: fallback.title };
  }
  return translated;
}
