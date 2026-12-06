export type TextAlignment = 'left' | 'center' | 'right';

export type TextPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface HeroSlide {
  id: number;
  title: string;
  subtitle: string;
  description: string;
  desktop_image: string;
  mobile_image: string;
  image_alt: string;
  button_text: string;
  button_url: string;
  secondary_button_text: string;
  secondary_button_url: string;
  text_alignment: TextAlignment;
  text_position: TextPosition;
  text_color: string;
  overlay_opacity: number;
  image_position: string;
  display_order: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface HeroSlidePayload {
  title: string;
  subtitle: string;
  description: string;
  desktop_image: string;
  mobile_image: string;
  image_alt: string;
  button_text: string;
  button_url: string;
  secondary_button_text: string;
  secondary_button_url: string;
  text_alignment: TextAlignment;
  text_position: TextPosition;
  text_color: string;
  overlay_opacity: number;
  image_position: string;
  display_order?: number;
  is_active: boolean;
}

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: string;
}

export interface FooterLink {
  label: string;
  url: string;
}

export interface FooterColumn {
  heading: string;
  links: FooterLink[];
}

export interface FooterSocialLink {
  platform: string;
  url: string;
}

export interface LogoOption {
  id: string;
  label: string;
  url: string;
}

export interface FooterSettings {
  logo_url: string;
  available_logos: LogoOption[];
  brand_description: string;
  columns: FooterColumn[];
  contact_email: string;
  contact_phone: string;
  contact_address: string;
  support_hours: string;
  social_links: FooterSocialLink[];
  show_newsletter: boolean;
  newsletter_heading: string;
  newsletter_subtext: string;
  copyright_text: string;
  privacy_policy_url: string;
  terms_url: string;
  bg_color: string;
  text_color: string;
  muted_color: string;
  accent_color: string;
  updated_at?: string;
}

export type FooterSettingsPayload = Omit<FooterSettings, 'available_logos' | 'updated_at'>;

export interface ProductImage {
  id: number;
  color_id?: number | null;
  image_url: string;
  alt_text: string;
  display_order: number;
  is_primary: boolean;
}

export interface ProductColor {
  id: number;
  name: string;
  hex: string;
  display_order?: number;
  is_active: boolean;
  images: ProductImage[];
}

export interface ProductVariant {
  id: number;
  color_id: number;
  size_id: number;
  size_name: string;
  sku: string;
  regular_price: number;
  sale_price: number | null;
  effective_price: number;
  discount_percent: number | null;
  stock_quantity: number;
  is_active: boolean;
  is_in_stock: boolean;
}

export interface CategoryRef {
  id: number;
  name: string;
  slug: string;
  parent_id?: number | null;
  display_order?: number;
  is_active?: boolean;
  subcategories?: CategoryRef[];
}

export interface Product {
  id: number;
  product_code: string;
  name: string;
  slug: string;
  subtitle: string;
  description: string;
  category: string;
  product_type: string;
  primary_category: CategoryRef | null;
  subcategory: CategoryRef | null;
  price: number;
  compare_at_price: number | null;
  badges: string[];
  is_new_arrival: boolean;
  colors: ProductColor[];
  sizes: string[];
  variants: ProductVariant[];
  stock_quantity: number;
  is_in_stock: boolean;
  is_featured: boolean;
  sales_count: number;
  is_active: boolean;
  images: ProductImage[];
  all_images?: ProductImage[];
  fabric?: string;
  care_instructions?: string;
  fit_notes?: string;
  specifications?: { label: string; value: string }[];
  review_summary?: ReviewSummary;
  collection_ids?: number[];
  collections?: { id: number; name: string; slug: string }[];
}

export interface ReviewSummary {
  averageRating: number;
  totalApproved: number;
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface ProductReview {
  id: number;
  product_id: number;
  customer_name: string;
  rating: number;
  review_title: string;
  review_body: string;
  review_images: string[];
  verified_purchase: boolean;
  helpful_count: number;
  admin_reply: string;
  created_at: string;
}

export interface AdminProductReview extends ProductReview {
  product_name: string;
  product_slug: string;
  customer_email: string;
  status: 'pending' | 'approved' | 'rejected';
  moderation_history: { adminEmail: string; timestamp: string; changes: Record<string, unknown> }[];
  updated_at: string;
}

export interface AssuranceItem {
  id: string;
  title: string;
  description: string;
  icon: 'shield-check' | 'truck' | 'headphones' | 'lock' | 'award' | 'refresh-cw';
  enabled: boolean;
  display_order: number;
}

export interface PdpSettings {
  delivery_enabled: boolean;
  delivery_text: string;
  delivery_subtext: string;
  assurances: AssuranceItem[];
}

export interface CartItem {
  id: number;
  product_id: number;
  variant_id: number;
  color_name: string;
  size_name: string;
  sku: string;
  unit_price: number;
  line_total: number;
  quantity: number;
  product_name: string;
  product_slug: string;
  stock_quantity: number;
  image_url: string | null;
}

export interface CartResponse {
  items: CartItem[];
  subtotal: number;
  totalItems: number;
}

export interface Collection {
  id: number;
  name: string;
  slug: string;
  description: string;
  desktop_banner: string;
  mobile_banner: string;
  seo_title: string;
  seo_description: string;
  display_order: number;
  is_active: boolean;
  product_count?: number;
  product_ids?: number[];
}

export interface CollectionFacets {
  primaryCategories?: { name: string; slug: string }[];
  subcategories?: { name: string; slug: string }[];
  categories: string[];
  productTypes: string[];
  sizes: string[];
  colors: { name: string; hex: string; count: number }[];
  priceRange: { min: number; max: number };
  availability: { inStock: number; outOfStock: number };
  onSaleCount?: number;
  newArrivalsCount?: number;
}

export interface CollectionPageResponse {
  collection: Collection;
  products: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  facets: CollectionFacets;
}

export interface ProductImportReport {
  sourceDirectory: string;
  totalFilesScanned: number;
  totalMatchedImages: number;
  totalProductsIdentified: number;
  groups: {
    productCode: string;
    productNumber: number;
    images: { originalFilename: string; sourcePath: string; sequence: number }[];
  }[];
  unmatchedFiles: string[];
}

