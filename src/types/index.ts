// Shared type definitions for CreatorGear Admin

export type PublishStatus = "draft" | "published";

export type TeamRole =
  | "owner"
  | "admin"
  | "editor"
  | "researcher"
  | "reviewer";

export interface TeamMember {
  id: string;
  full_name: string | null;
  role: TeamRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductType {
  id: string;
  name: string;
  slug: string;
}

export interface Retailer {
  id: string;
  name: string;
}

export interface Creator {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  country_name: string | null;
  follower_count: number | null;
  status: string;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  product_type_id: string | null;
  model: string | null;
  description: string | null;
  image_url: string | null;
  status: string;
  created_at: string;
}

export interface AffiliateLinkForm {
  id?: string;
  retailer_id: string;
  affiliate_url: string;
}

export interface FeedbackEntry {
  id: string;
  message: string;
  page_path: string;
  created_at: string;
}
