export type StandardAgeSizeKey = '8-9y' | '10-11y' | '12-13y' | '14-16y';

export type AgeSizeKey = string;

export type CategoryFilter = 'All' | 'Hoodies' | 'Dresses' | 'Denim' | 'Sets' | 'Sale';

export type ProductCategory = string;

export type ProductStatus = 'draft' | 'published' | 'archived';

export type OrderStatus = 'pending' | 'processing' | 'paid' | 'shipped' | 'cancelled' | 'refunded';

export type OfflinePaymentMethod = 'Cash' | 'Card' | 'Transfer';

export type PaymentProvider = 'QR' | OfflinePaymentMethod | 'Click' | 'Payme' | 'Uzum';

export type DeliveryMethod = 'courier' | 'pickup';

export interface OrderVerificationProgress {
  approvedCount: number;
  requiredCount: number;
  rejected: boolean;
  receiptSubmitted: boolean;
}

export interface AuthUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phone: string;
  defaultAddress: string;
  provider: 'google' | 'telegram';
  googleLinked?: boolean;
  googleUid?: string;
  isAdmin: boolean;
}

export interface Product {
  id: string;
  title: string;
  category: ProductCategory;
  priceUzs: number;
  originalPriceUzs: number | null;
  status: ProductStatus;
  source: 'telegram_bot' | 'manual';
  telegramMeta?: {
    uploadedBy: string;
    uploadedAt: string;
    captionRaw: string;
  };
  images: string[];
  description: string;
  fabric: string;
  care: string;
  ageSizes: Record<AgeSizeKey, number>;
}

export interface CartItem {
  productId: string;
  size: AgeSizeKey;
  quantity: number;
}

export interface PromoCode {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  expiresAt: string;
  active: boolean;
  description: string;
}

export interface OrderItem {
  productId: string;
  title: string;
  size: AgeSizeKey;
  quantity: number;
  priceUzs: number;
}

export interface Order {
  id: string;
  userUid?: string;
  customerName: string;
  phone: string;
  deliveryMethod: DeliveryMethod;
  address: string;
  paymentProvider: PaymentProvider;
  status: OrderStatus;
  totalUzs: number;
  discountUzs: number;
  promoCode?: string;
  paymentUrl?: string | null;
  telegramReceiptUrl?: string | null;
  qrCardNumber?: string | null;
  verificationProgress?: OrderVerificationProgress;
  rejectionReason?: string | null;
  createdAt: string;
  items: OrderItem[];
}

export interface AgeSizeSpec {
  key: StandardAgeSizeKey;
  ageLabel: string;
  heightCm: string;
  chestCm: string;
  waistCm: string;
  hipsCm: string;
}
