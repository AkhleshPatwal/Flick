export const VALIDATION_LIMITS = {
  EVENT_ID_PATTERN: /^[A-Z0-9]{6,10}$/,
  EVENT_NAME_MIN: 1,
  EVENT_NAME_MAX: 80,
  EVENT_DESCRIPTION_MAX: 300,
  EVENT_LOCATION_MAX: 100,
  EVENT_DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  PHOTO_LIMIT_MIN: 1,
  PHOTO_LIMIT_MAX: 100,
  PARTICIPANTS_MIN: 1,
  PARTICIPANTS_MAX: 500,
  HOST_PIN_PATTERN: /^[0-9]{4}$/,
  GUEST_NAME_MIN: 1,
  GUEST_NAME_MAX: 40,
  CAPTION_MAX: 180,
  NOTE_MAX: 200,
  BIO_MAX: 240,
  IMAGE_URL_MAX: 900000,
  AVATAR_URL_MAX: 300000,
} as const;

export type EventPrivacy = 'open' | 'invite_only';

export interface FlickEvent {
  id: string;
  name: string;
  description?: string;
  location?: string;
  coverImageUrl?: string;
  eventDate: string;
  photoLimit: number;
  maxParticipants?: number;
  privacy?: EventPrivacy;
  revealAt?: number;
  isUnlocked: boolean;
  unlockedAt?: number;
  totalPhotos: number;
  nextPhotoSeq?: number;
  hostUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FlickGuest {
  eventId: string;
  guestUid: string;
  displayName: string;
  avatarUrl?: string;
  shotsTaken: number;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface FlickPhoto {
  id: string;
  eventId: string;
  guestUid: string;
  guestName: string;
  shotNumber: number;
  imageUrl: string;
  storagePath: string;
  caption?: string;
  aspectRatio?: number;
  takenAt: number;
  revealAt?: number;
  isUnlocked: boolean;
  createdAt?: unknown;
}

export interface FlickPhotoNote {
  id: string;
  eventId: string;
  photoId: string;
  authorUid: string;
  authorName: string;
  kind: 'reaction' | 'comment';
  text: string;
  isUnlocked: boolean;
  revealAt?: number;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  bio: string;
  avatarUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecentEventEntry {
  id: string;
  name: string;
  eventDate: string;
  role: 'host' | 'guest';
  lastVisitedAt: number;
}
