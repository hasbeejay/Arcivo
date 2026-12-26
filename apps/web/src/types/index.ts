export type ResourceType = 'article' | 'video' | 'book' | 'code' | 'general';

export interface User {
  id: string;
  email: string | null;
  fullName: string;
  username?: string | null;
  avatarUrl?: string | null;
  age?: number | null;
  occupation?: string | null;
  bio?: string | null;
  location?: string | null;
  website?: string | null;
  deletionScheduledFor?: string | null;
  emailVerified?: boolean;
  createdAt: string;
}

export interface RegisterInput {
  username: string;
  password: string;
  age: number;
  occupation: string;
}

export interface UpdateProfileInput {
  fullName?: string;
  username?: string;
  avatarUrl?: string | null;
  age?: number | null;
  occupation?: string | null;
  bio?: string | null;
  location?: string | null;
  website?: string | null;
}

export interface UsernameAvailability {
  username: string;
  valid: boolean;
  available: boolean;
  email: string | null;
  suggestions: string[];
}

export interface Tag {
  id: string;
  name: string;
  color?: string;
  _count?: {
    resources: number;
  };
}

export interface Folder {
  id: string;
  name: string;
  color: string;
  icon?: string;
  parentId?: string | null;
  createdAt: string;
  _count?: {
    resources: number;
    subfolders?: number;
  };
}

export interface Note {
  id: string;
  title: string;
  contentMarkdown: string;
  resourceId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Resource {
  id: string;
  url: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  resourceType: ResourceType;
  contentSnapshot?: string;
  aiSummary?: string;
  isFavorite: boolean;
  isArchived: boolean;
  folderId?: string | null;
  folder?: Folder;
  tags?: Tag[];
  notes?: Note[];
  createdAt: string;
  updatedAt: string;
}

export interface ScrapedPreview {
  url: string;
  title: string;
  description: string;
  thumbnailUrl?: string;
  faviconUrl?: string;
  siteName?: string;
  resourceType: ResourceType;
  readingTimeMinutes?: number;
}

