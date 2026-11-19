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
  ageLabels: Record<'8-9y' | '10-11y' | '12-13y' | '14-16y', string>;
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
    pickupTitle: string;
    pickupSub: string;
    pickupAddress: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    phoneLabel: string;
    addressLabel: string;
    addressPlaceholder: string;
    paymentMethodLabel: string;
    subtotal: string;
    promoRow: (code: string) => string;
    deliveryRow: string;
    free: string;
    payWith: (total: string, provider: string) => string;
    paymentSubtitles: {
      Click: string;
      Payme: string;
      Uzum: string;
    };
    submittingOrder: string;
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
    },
    hero: {
      kickerLeft: 'Возраст 8–16 лет',
      kickerRight: 'Доставка по Ташкенту и всему Узбекистану',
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
      deliveryTitle: 'Доставка по Ташкенту в день заказа',
      deliveryDesc:
        'Курьерская доставка до двери за 25 000 сум или бесплатный самовывоз из бутика в Tashkent City Mall.',
      swapTitle: 'Лёгкий обмен размера за 14 дней',
      swapDesc:
        'Ребёнок быстро растёт? Обменяйте неношеную вещь с бирками на размер больше или меньше в течение 14 дней.',
      payTitle: 'Оплата через Click, Payme или Uzum',
      payDesc:
        'Быстрое оформление заказа привычными способами оплаты в Узбекистане и натуральные дышащие ткани.',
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
      deliveryPickupTitle: 'Доставка и самовывоз',
      deliveryPickupDesc:
        'Доставка курьером по Ташкенту в день заказа (25 000 сум) или бесплатная примерка и самовывоз в Tashkent City Mall.',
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
      footerNote: 'Бесплатный обмен размера в течение 14 дней в Tashkent City Mall или курьером.',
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
      confirmedDesc: (provider) =>
        `Счёт на оплату через ${provider} сформирован. Наша команда в Ташкенте уже готовит ваш заказ.`,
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
      promoLabel: 'Промокод (попробуйте SCHOOL15 или MARVARID50)',
      promoPlaceholder: 'Введите промокод',
      apply: 'Применить',
      appliedPromo: (code, discount) => `Промокод ${code} применён (−${discount})`,
      remove: 'Удалить',
      promoInvalid: 'Код не найден или отключён. Попробуйте SCHOOL15 или MARVARID50.',
      fastCheckout: 'Быстрое оформление',
      courierTitle: 'Курьер по Ташкенту',
      pickupTitle: 'Самовывоз',
      pickupSub: 'Бесплатно · City Mall',
      pickupAddress: 'Tashkent City Mall, 2-й этаж, бутик Marvarid Girls',
      fullNameLabel: 'Имя и фамилия',
      fullNamePlaceholder: 'Нилуфар Каримова',
      phoneLabel: 'Номер телефона (+998)',
      addressLabel: 'Адрес доставки',
      addressPlaceholder: 'Район, улица, дом / квартира',
      paymentMethodLabel: 'Способ оплаты',
      subtotal: 'Товары',
      promoRow: (code) => `Скидка (${code})`,
      deliveryRow: 'Доставка',
      free: 'Бесплатно',
      payWith: (total, provider) => `Оплатить ${total} через ${provider}`,
      paymentSubtitles: {
        Click: 'Uzcard / Humo',
        Payme: 'Мгновенно',
        Uzum: 'Uzum Pay',
      },
      submittingOrder: 'Оформляем заказ...',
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
    },
    footer: {
      tagline: 'Стильная и удобная одежда на каждый день для девочек 8–16 лет по всему Узбекистану.',
      shopByAge: 'По возрасту',
      categories: 'Категории',
      support: 'Магазин и помощь',
      sizeGuideLink: 'Таблица размеров и роста',
      adminLink: 'Админ-панель магазина',
      storeLocation: 'Tashkent City Mall, 2-й этаж',
      copyright: '© 2026 Marvarid Girls Узбекистан',
      bottomPromise: 'Доставка по Ташкенту в день заказа · Обмен 14 дней',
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
    },
    hero: {
      kickerLeft: '8–16 yoshli qizlar uchun',
      kickerRight: 'Toshkent va butun O‘zbekiston bo‘ylab yetkazib berish',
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
      deliveryTitle: 'Toshkent bo‘ylab shu kuni yetkazish',
      deliveryDesc:
        'Eshikkacha kuryer orqali 25 000 so‘mga yetkazib berish yoki Tashkent City Mall do‘konidan bepul olib ketish.',
      swapTitle: '14 kun ichida oson almashtirish',
      swapDesc:
        'Qizingiz tez o‘syaptimi? Kiyilmagan va yorliqli kiyimni 14 kun ichida boshqa o‘lchamga bepul almashtiring.',
      payTitle: 'Click, Payme yoki Uzum orqali to‘lov',
      payDesc:
        'O‘zbekistonda qulay va tezkor to‘lov usullari hamda nafas oladigan tabiiy paxta matolar.',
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
      deliveryPickupTitle: 'Yetkazib berish va olib ketish',
      deliveryPickupDesc:
        'Toshkent bo‘ylab shu kuni kuryer (25 000 so‘m) yoki Tashkent City Mall butikida bepul kiyib ko‘rib olish.',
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
      footerNote: 'Tashkent City Mall yoki kuryer orqali 14 kun ichida bepul almashtirish.',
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
      confirmedTitle: (id) => `Buyurtma #${id} tasdiqlandi`,
      confirmedDesc: (provider) =>
        `${provider} orqali to‘lov so‘rovi tayyor. Toshkentdagi jamoamiz buyurtmangizni yig‘moqda.`,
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
      promoLabel: 'Promokod (SCHOOL15 yoki MARVARID50 ni sinab ko‘ring)',
      promoPlaceholder: 'Kodni kiriting',
      apply: 'Qo‘llash',
      appliedPromo: (code, discount) => `${code} qo‘llandi (−${discount})`,
      remove: 'O‘chirish',
      promoInvalid: 'Kod topilmadi yoki faol emas. SCHOOL15 yoki MARVARID50 ni kiriting.',
      fastCheckout: 'Tezkor rasmiylashtirish',
      courierTitle: 'Toshkent kuryeri',
      pickupTitle: 'Olib ketish',
      pickupSub: 'Bepul · City Mall',
      pickupAddress: 'Tashkent City Mall, 2-qavat, Marvarid Girls do‘koni',
      fullNameLabel: 'Ism va familiya',
      fullNamePlaceholder: 'Nilufar Karimova',
      phoneLabel: 'Telefon raqam (+998)',
      addressLabel: 'Yetkazish manzili',
      addressPlaceholder: 'Tuman, ko‘cha, uy / xonadon',
      paymentMethodLabel: 'To‘lov usuli',
      subtotal: 'Mahsulotlar',
      promoRow: (code) => `Chegirma (${code})`,
      deliveryRow: 'Yetkazib berish',
      free: 'Bepul',
      payWith: (total, provider) => `${provider} orqali ${total} to‘lash`,
      paymentSubtitles: {
        Click: 'Uzcard / Humo',
        Payme: 'Tezkor to‘lov',
        Uzum: 'Uzum Pay',
      },
      submittingOrder: 'Buyurtma yuborilmoqda...',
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
    },
    footer: {
      tagline: 'O‘zbekiston bo‘ylab 8–16 yoshli qizlar uchun zamonaviy va qulay kundalik kiyimlar.',
      shopByAge: 'Yosh bo‘yicha',
      categories: 'Kategoriyalar',
      support: 'Do‘kon va yordam',
      sizeGuideLink: 'Yosh va bo‘y jadvali',
      adminLink: 'Admin boshqaruv paneli',
      storeLocation: 'Tashkent City Mall, 2-qavat',
      copyright: '© 2026 Marvarid Girls O‘zbekiston',
      bottomPromise: 'Toshkentda shu kuni yetkazish · 14 kunlik almashtirish',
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
    },
    hero: {
      kickerLeft: 'Ages 8 to 16',
      kickerRight: 'Tashkent & Nationwide Delivery',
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
      deliveryTitle: 'Same-day Tashkent delivery',
      deliveryDesc:
        'Courier delivery right to your door for 25 000 UZS, or free pickup at our Tashkent City Mall boutique.',
      swapTitle: '14-day easy size swap',
      swapDesc:
        'Growing fast? Swap any unworn outfit with tags for the next age size up or down within 14 days.',
      payTitle: 'Pay with Click, Payme, or Uzum',
      payDesc:
        'Fast, familiar Uzbekistan checkout with instant receipt confirmation and breathable cotton-first fabrics.',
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
      deliveryPickupTitle: 'Delivery & Pickup',
      deliveryPickupDesc:
        'Same-day courier across Tashkent (25 000 UZS) or free try-on pickup at Tashkent City Mall.',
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
      footerNote: 'Free 14-day size exchange at Tashkent City Mall or via courier.',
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
      confirmedDesc: (provider) =>
        `Payment request via ${provider} is ready. Our Tashkent team is preparing your items.`,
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
      promoLabel: 'Promo Code (try SCHOOL15 or MARVARID50)',
      promoPlaceholder: 'Enter code',
      apply: 'Apply',
      appliedPromo: (code, discount) => `Applied ${code} (−${discount})`,
      remove: 'Remove',
      promoInvalid: 'Code not found or paused. Try SCHOOL15 or MARVARID50.',
      fastCheckout: 'Fast Checkout',
      courierTitle: 'Tashkent Courier',
      pickupTitle: 'Store Pickup',
      pickupSub: 'Free · City Mall',
      pickupAddress: 'Tashkent City Mall, 2nd Floor Boutique',
      fullNameLabel: 'Full Name',
      fullNamePlaceholder: 'Nilufar Karimova',
      phoneLabel: 'Phone Number (+998)',
      addressLabel: 'Delivery Address',
      addressPlaceholder: 'District, street, house / apt',
      paymentMethodLabel: 'Payment Method',
      subtotal: 'Subtotal',
      promoRow: (code) => `Promo (${code})`,
      deliveryRow: 'Delivery',
      free: 'Free',
      payWith: (total, provider) => `Pay ${total} with ${provider}`,
      paymentSubtitles: {
        Click: 'Uzcard / Humo',
        Payme: 'Instant card',
        Uzum: 'Uzum Pay',
      },
      submittingOrder: 'Placing order...',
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
    },
    footer: {
      tagline: 'Trendy, comfortable everyday outfits for girls aged 8 to 16 across Uzbekistan.',
      shopByAge: 'Shop by Age',
      categories: 'Categories',
      support: 'Store & Support',
      sizeGuideLink: 'Age & Height Size Guide',
      adminLink: 'Admin Operations Panel',
      storeLocation: 'Tashkent City Mall, 2nd Floor',
      copyright: '© 2026 Marvarid Girls Uzbekistan',
      bottomPromise: 'Same-day Tashkent courier · 14-day size swap',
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
  return TRANSLATIONS[lang].products[productId] ?? fallback;
}
