
export interface CustomerDocument {
  id: string;
  name: string;
  url: string;
  createdAt: any;
}

export interface AppUpdate {
  id: string;
  title: string;
  body: string;
  type: 'feature' | 'fix' | 'info' | 'alert';
  publishedAt: any;
  active: boolean;
}


export interface User {
  id: string;
  name?: string; // name is not on the default user object
  email: string;
  status: 'ACTIVE' | 'DISABLED';
  avatar?: string;
  isEnabled?: boolean;
  isAdmin?: boolean;
  username: string;
  uid: string; // From Firebase Auth
  displayName?: string | null;
  photoURL?: string | null;
  signatureDataUrl?: string;
}

export interface ActivityLog {
  id: string;
  adminId: string;
  adminName:string;
  action: string;
  timestamp: any;
  details?: string;
  entityId: string;
  entityType: string;
}

export interface Customer {
  id: string;
  name: string;
  accountNumber: string;
  address: string;
  phoneNumber?: string;
  idType: 'ID' | 'PASSPORT' | 'DRIVERS';
  idNumber: string;
  tin: string;
  location?: string;
  sdNumbers: string[];
  idImageUrlFront?: string;
  idImageUrlBack?: string;
  documents?: CustomerDocument[];
  createdAt?: {
    seconds: number;
    nanoseconds: number;
  } | any;
   updatedAt?: {
    seconds: number;
    nanoseconds: number;
  } | any;
  isPortalEnabled?: boolean;
  portalPin?: string;
  portalPinHasBeenChanged?: boolean;
  addressStructured?: { lot: string; street: string; town: string; region: string; } | null;
  signatureDataUrl?: string;
}

export interface Transaction {
    id: string;
    customerId: string;
    customerName: string;
    date: string;
    address: string;
    phoneNumber?: string;
    idType: 'ID' | 'PASSPORT' | 'DRIVERS';
    idNumber: string;
    tin: string;
    location?: string;
    sdNumber: string;
    district: string;
    amountDwt: number;
    grossDwt: number;
    purity?: number;
    total: number;
    er: number;
    usRate: number;
    g: number;
    r: number;
    t: number;
    receiptUrl?: string;
    isPrinted?: boolean;
    createdAt?: {
        seconds: number;
        nanoseconds: number;
    } | any;
    beforeSmelt?: number;
    dryWeight?: number;
    wetWeight?: number;
    addressStructured?: { lot: string; street: string; town: string; region: string; } | null;
}

export interface IdCropSettings {
  x: number; // Center X percentage (0 - 100)
  y: number; // Center Y percentage (0 - 100)
  size: number; // Diameter percentage of card width (10 - 60)
  sampleIdUrl?: string;
}

export interface CompanyProfile {
  id: string;
  name: string;
  address: string;
  phone: string;
  logoUrl: string;
  email?: string;
  website?: string;
  tin?: string;
  masterPin?: string;
  enablePrintQueue?: boolean;
  receiptPrintColor?: boolean;
  notificationSoundUrl?: string;
  idCropSettings?: IdCropSettings;
}

export interface FeatureSetting {
  title: string;
  description: string;
  icon?: string;
}

export interface ContactPerson {
  id: string;
  name: string;
  number: string;
  location?: string;
}

export interface Testimonial {
  id: string;
  quote: string;
  author: string;
  authorTitle?: string;
  avatarUrl?: string;
}

export interface LandingPageSettings {
  id: string;
  heroHeading?: string;
  heroDescription?: string;
  heroButtonText?: string;
  heroButtonLink?: string;
  heroImageUrl?: string;
  aboutUsTagline?: string;
  aboutUsHeading?: string;
  aboutUsDescription?: string;
  aboutUsImageUrl?: string;
  features?: FeatureSetting[];
  testimonials?: Testimonial[];
  copyrightText?: string;
  poweredByText?: string;
  poweredByLogoUrl?: string;
  poweredByLink?: string;
  contactPersons?: ContactPerson[];
  contactEmail?: string;
  businessHours?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  twitterUrl?: string;
  linkedinUrl?: string;
  developerName?: string;
  developerLink?: string;
  developerLogoUrl?: string;
  developerEmail?: string;
  developerPhone?: string;
}

export interface Queue {
  id: string;
  transactionIds: string[];
}

export interface BillingHistory {
  id: string;
  month: string; // YYYY-MM
  amount: number; // In GYD
  status: 'paid' | 'unpaid';
  createdAt: any;
  paidAt?: any;
  usage: {
    ggbInjectionsCount: number;
    ggbInjectionsCharge: number; // GYD
    fiuDownloadsCount: number;
    fiuDownloadsCharge: number; // GYD
    declarationDownloadsCount?: number;
    declarationDownloadsCharge?: number; // GYD
    // Legacy fields — present on old invoices only
    totalCustomers?: number;
    totalTransactions?: number;
    totalUsers?: number;
    totalFiles?: number;
    totalDeletes?: number;
    hostingCharge?: number;
    domainCharge?: number;
    reportDownloadsCount?: number;
    reportDownloadsCharge?: number;
  }
}

export interface ChatChannel {
  id: string;
  name: string;
  description?: string;
  memberIds: string[];
  createdAt: any;
  lastMessageAt?: any;
  lastMessageText?: string;
  lastMessageAuthor?: string;
  isPublic?: boolean;
  publicVisitorName?: string;
  hasUnreadAdminMessages?: boolean;
  visitorIsTyping?: boolean;
  visitorTypingPreview?: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  text?: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  createdAt: any;
}

export interface AppearanceSettings {
  id: string;
  light?: {
    primary?: string;
    background?: string;
    accent?: string;
  };
  dark?: {
    primary?: string;
    background?: string;
    accent?: string;
  };
}

export interface Business {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  purchaseDate: any;
  licenseKey: string;
  systemVersion: string;
  amountPaid: number;
  receiptNotes?: string;
  createdAt?: any;
}

export interface Invoice {
  id: string;
  businessId: string;
  date: any;
  description: string;
  amount: number;
  status: 'paid' | 'unpaid';
  paidAt?: any;
}

export interface CaptureSession {
    id: string;
    status: 'pending_front' | 'pending_back' | 'completed' | 'expired';
    frontImageUrl?: string;
    backImageUrl?: string;
    createdAt: any;
}

export interface AccountingEntry {
  id: string;
  sheetNumber?: string;
  ggbExtractNumber?: string;
  date: string;
  amountDwt: number;
  taxRoyalty: number;
  total: number; // Total Paid
  totalSold: number; // Total Sold
  profit: number;
  createdAt: any;
  isGGB?: boolean;
  status?: 'sold' | 'unsold';
}
