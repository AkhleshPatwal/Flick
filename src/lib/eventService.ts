import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  VALIDATION_LIMITS,
  type EventPrivacy,
  type FlickEvent,
  type FlickGuest,
  type FlickPhoto,
  type FlickPhotoNote,
  type UserProfile,
} from '../types';
import { generateEventCode, hashEventPin } from './crypto';
import { db, handleFirestoreError, OperationType, storage } from './firebase';

export interface CreateEventInput {
  name: string;
  description?: string;
  location?: string;
  coverImageUrl?: string;
  eventDate: string;
  photoLimit: number;
  maxParticipants?: number | null;
  privacy?: EventPrivacy;
  revealAt?: number | null;
  pin?: string;
  hostUid: string;
}

export interface UpdateEventSettingsInput {
  name: string;
  description: string;
  location: string;
  coverImageUrl: string;
  photoLimit: number;
  maxParticipants?: number | null;
  privacy: EventPrivacy;
}

export async function createEvent(input: CreateEventInput): Promise<FlickEvent> {
  const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.EVENT_NAME_MAX);
  const cleanDesc = (input.description || '').trim().slice(0, VALIDATION_LIMITS.EVENT_DESCRIPTION_MAX);
  const cleanLocation = (input.location || '').trim().slice(0, VALIDATION_LIMITS.EVENT_LOCATION_MAX);
  const cleanCover = (input.coverImageUrl || '').trim();
  const cleanDate = input.eventDate.trim();
  const cleanLimit = Math.max(
    VALIDATION_LIMITS.PHOTO_LIMIT_MIN,
    Math.min(VALIDATION_LIMITS.PHOTO_LIMIT_MAX, Math.round(input.photoLimit)),
  );
  const hasMaxParticipants =
    typeof input.maxParticipants === 'number' &&
    Number.isFinite(input.maxParticipants) &&
    input.maxParticipants >= VALIDATION_LIMITS.PARTICIPANTS_MIN;
  const cleanMaxParticipants = hasMaxParticipants
    ? Math.min(VALIDATION_LIMITS.PARTICIPANTS_MAX, Math.round(input.maxParticipants!))
    : undefined;
  const cleanPrivacy: EventPrivacy = input.privacy === 'invite_only' ? 'invite_only' : 'open';

  const hasRevealTime =
    typeof input.revealAt === 'number' && Number.isFinite(input.revealAt) && input.revealAt > 0;
  const cleanPin = (input.pin || '').trim();

  if (!cleanName) {
    throw new Error('Please enter an event name.');
  }
  if (!VALIDATION_LIMITS.EVENT_DATE_PATTERN.test(cleanDate)) {
    throw new Error('Please choose a valid event date.');
  }
  if (cleanCover.length > VALIDATION_LIMITS.IMAGE_URL_MAX) {
    throw new Error('Cover photograph is too large.');
  }
  if (hasRevealTime && !VALIDATION_LIMITS.HOST_PIN_PATTERN.test(cleanPin)) {
    throw new Error('Host PIN must be exactly 4 digits when Reveal Time is enabled.');
  }
  if (!hasRevealTime && cleanPin && !VALIDATION_LIMITS.HOST_PIN_PATTERN.test(cleanPin)) {
    throw new Error('Host PIN must be exactly 4 digits.');
  }

  let eventId = generateEventCode(6);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDoc(doc(db, 'events', eventId));
    if (!existing.exists()) break;
    eventId = generateEventCode(6);
  }

  const effectivePin = cleanPin || String(Math.floor(1000 + Math.random() * 9000));
  const pinHash = await hashEventPin(eventId, effectivePin);
  const eventPath = `events/${eventId}`;

  const eventPayload: Record<string, unknown> = {
    id: eventId,
    name: cleanName,
    eventDate: cleanDate,
    photoLimit: cleanLimit,
    privacy: cleanPrivacy,
    isUnlocked: !hasRevealTime,
    totalPhotos: 0,
    nextPhotoSeq: 0,
    hostUid: input.hostUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanDesc) eventPayload.description = cleanDesc;
  if (cleanLocation) eventPayload.location = cleanLocation;
  if (cleanCover) eventPayload.coverImageUrl = cleanCover;
  if (cleanMaxParticipants !== undefined) eventPayload.maxParticipants = cleanMaxParticipants;
  if (hasRevealTime && input.revealAt) {
    eventPayload.revealAt = Math.round(input.revealAt);
  }

  const secretPayload = {
    eventId,
    hostUid: input.hostUid,
    pinHash,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'events', eventId), eventPayload);
    batch.set(doc(db, 'events', eventId, 'secrets', 'host'), secretPayload);
    await batch.commit();

    return {
      id: eventId,
      name: cleanName,
      ...(cleanDesc ? { description: cleanDesc } : {}),
      ...(cleanLocation ? { location: cleanLocation } : {}),
      ...(cleanCover ? { coverImageUrl: cleanCover } : {}),
      eventDate: cleanDate,
      photoLimit: cleanLimit,
      ...(cleanMaxParticipants !== undefined ? { maxParticipants: cleanMaxParticipants } : {}),
      privacy: cleanPrivacy,
      ...(hasRevealTime && input.revealAt ? { revealAt: Math.round(input.revealAt) } : {}),
      isUnlocked: !hasRevealTime,
      totalPhotos: 0,
      nextPhotoSeq: 0,
      hostUid: input.hostUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, eventPath);
  }
}

export async function updateEventSettings(
  eventId: string,
  input: UpdateEventSettingsInput,
): Promise<void> {
  const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.EVENT_NAME_MAX);
  if (!cleanName) throw new Error('Event name is required.');

  const cleanDesc = input.description.trim().slice(0, VALIDATION_LIMITS.EVENT_DESCRIPTION_MAX);
  const cleanLocation = input.location.trim().slice(0, VALIDATION_LIMITS.EVENT_LOCATION_MAX);
  const cleanCover = input.coverImageUrl.trim();
  const cleanLimit = Math.max(
    VALIDATION_LIMITS.PHOTO_LIMIT_MIN,
    Math.min(VALIDATION_LIMITS.PHOTO_LIMIT_MAX, Math.round(input.photoLimit)),
  );
  const cleanPrivacy: EventPrivacy = input.privacy === 'invite_only' ? 'invite_only' : 'open';

  if (cleanCover.length > VALIDATION_LIMITS.IMAGE_URL_MAX) {
    throw new Error('Cover photograph exceeds maximum storage size.');
  }

  const payload: Record<string, unknown> = {
    name: cleanName,
    description: cleanDesc,
    location: cleanLocation,
    coverImageUrl: cleanCover,
    photoLimit: cleanLimit,
    privacy: cleanPrivacy,
    updatedAt: serverTimestamp(),
  };

  if (
    typeof input.maxParticipants === 'number' &&
    Number.isFinite(input.maxParticipants) &&
    input.maxParticipants >= 1
  ) {
    payload.maxParticipants = Math.min(
      VALIDATION_LIMITS.PARTICIPANTS_MAX,
      Math.round(input.maxParticipants),
    );
  }

  try {
    await updateDoc(doc(db, 'events', eventId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
  }
}

export async function getEventByCode(rawCode: string): Promise<FlickEvent | null> {
  const code = rawCode.trim().toUpperCase();
  if (!VALIDATION_LIMITS.EVENT_ID_PATTERN.test(code)) {
    return null;
  }

  const path = `events/${code}`;
  try {
    const snap = await getDoc(doc(db, 'events', code));
    if (!snap.exists()) return null;
    return snap.data() as FlickEvent;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchEventsByCodes(codes: string[]): Promise<FlickEvent[]> {
  const uniqueCodes = Array.from(
    new Set(
      codes
        .map((c) => c.trim().toUpperCase())
        .filter((c) => VALIDATION_LIMITS.EVENT_ID_PATTERN.test(c)),
    ),
  );
  const results = await Promise.all(
    uniqueCodes.map(async (code) => {
      try {
        const snap = await getDoc(doc(db, 'events', code));
        return snap.exists() ? (snap.data() as FlickEvent) : null;
      } catch {
        return null;
      }
    }),
  );
  return results.filter((ev): ev is FlickEvent => ev !== null);
}

export function subscribeHostedEvents(
  hostUid: string,
  onData: (events: FlickEvent[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'events'), where('hostUid', '==', hostUid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as FlickEvent);
      items.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'events');
    },
  );
}

export function subscribeEvent(
  eventId: string,
  onData: (event: FlickEvent | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `events/${eventId}`;
  return onSnapshot(
    doc(db, 'events', eventId),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as FlickEvent) : null);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function joinEventAsGuest(
  eventId: string,
  guestUid: string,
  displayName: string,
  avatarUrl?: string,
): Promise<FlickGuest> {
  const cleanName = displayName.trim().slice(0, VALIDATION_LIMITS.GUEST_NAME_MAX);
  if (!cleanName) {
    throw new Error('Please enter your name to join.');
  }

  const cleanAvatar = (avatarUrl || '').trim().slice(0, VALIDATION_LIMITS.AVATAR_URL_MAX);
  const path = `events/${eventId}/guests/${guestUid}`;
  const guestRef = doc(db, 'events', eventId, 'guests', guestUid);

  try {
    const existing = await getDoc(guestRef);
    if (existing.exists()) {
      const data = existing.data() as FlickGuest;
      const updates: Record<string, unknown> = {};
      if (data.displayName !== cleanName) updates.displayName = cleanName;
      if (cleanAvatar && data.avatarUrl !== cleanAvatar) updates.avatarUrl = cleanAvatar;
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDoc(guestRef, updates);
      }
      return {
        ...data,
        displayName: cleanName,
        ...(cleanAvatar ? { avatarUrl: cleanAvatar } : {}),
      };
    }

    const eventSnap = await getDoc(doc(db, 'events', eventId));
    if (eventSnap.exists()) {
      const ev = eventSnap.data() as FlickEvent;
      if (typeof ev.maxParticipants === 'number' && ev.maxParticipants > 0) {
        const guestsSnap = await getDocs(collection(db, 'events', eventId, 'guests'));
        if (guestsSnap.size >= ev.maxParticipants) {
          throw new Error(
            `This camera roll has reached its limit of ${ev.maxParticipants} participants.`,
          );
        }
      }
    }

    const newGuest: FlickGuest = {
      eventId,
      guestUid,
      displayName: cleanName,
      ...(cleanAvatar ? { avatarUrl: cleanAvatar } : {}),
      shotsTaken: 0,
    };

    await setDoc(guestRef, {
      ...newGuest,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return newGuest;
  } catch (error) {
    if (error instanceof Error && error.message.includes('reached its limit of')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeGuest(
  eventId: string,
  guestUid: string,
  onData: (guest: FlickGuest | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `events/${eventId}/guests/${guestUid}`;
  return onSnapshot(
    doc(db, 'events', eventId, 'guests', guestUid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as FlickGuest) : null);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeEventGuests(
  eventId: string,
  onData: (guests: FlickGuest[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'events', eventId, 'guests'), where('eventId', '==', eventId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as FlickGuest);
      list.sort((a, b) => b.shotsTaken - a.shotsTaken || a.displayName.localeCompare(b.displayName));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

export interface CapturePhotoInput {
  eventId: string;
  guestUid: string;
  guestName: string;
  blob: Blob;
  fallbackDataUrl: string;
  aspectRatio?: number;
  takenAt: number;
}

export interface CapturePhotoResult {
  photo: FlickPhoto;
  usedStorageFallback: boolean;
}

async function uploadPhotoBlobWithTimeout(
  eventId: string,
  guestUid: string,
  takenAt: number,
  blob: Blob,
): Promise<{ imageUrl: string; storagePath: string } | null> {
  const objectName = `${takenAt}_${guestUid.slice(0, 8)}_${Math.random().toString(36).slice(2, 7)}.jpg`;
  const storagePath = `events/${eventId}/photos/${objectName}`;
  const storageRef = ref(storage, storagePath);

  try {
    const uploadTask = (async () => {
      await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
      const imageUrl = await getDownloadURL(storageRef);
      return { imageUrl, storagePath };
    })();

    const timeout = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), 6500);
    });

    return await Promise.race([uploadTask, timeout]);
  } catch {
    return null;
  }
}

export async function captureAndSavePhoto(
  input: CapturePhotoInput,
): Promise<CapturePhotoResult> {
  const cleanGuestName = input.guestName.trim().slice(0, VALIDATION_LIMITS.GUEST_NAME_MAX);
  if (!cleanGuestName) {
    throw new Error('Guest display name is required.');
  }

  const storageResult = await uploadPhotoBlobWithTimeout(
    input.eventId,
    input.guestUid,
    input.takenAt,
    input.blob,
  );

  const usedStorageFallback = !storageResult;
  const imageUrl = storageResult ? storageResult.imageUrl : input.fallbackDataUrl;
  const storagePath = storageResult ? storageResult.storagePath : '';

  if (imageUrl.length > VALIDATION_LIMITS.IMAGE_URL_MAX) {
    throw new Error('Captured photo exceeded maximum storage size.');
  }

  const eventRef = doc(db, 'events', input.eventId);
  const guestRef = doc(db, 'events', input.eventId, 'guests', input.guestUid);

  try {
    const savedPhoto = await runTransaction(db, async (tx) => {
      const eventSnap = await tx.get(eventRef);
      if (!eventSnap.exists()) {
        throw new Error('This event no longer exists.');
      }
      const eventData = eventSnap.data() as FlickEvent;

      const guestSnap = await tx.get(guestRef);
      if (!guestSnap.exists()) {
        throw new Error('Please join the event before taking photos.');
      }
      const guestData = guestSnap.data() as FlickGuest;

      if (guestData.shotsTaken >= eventData.photoLimit) {
        throw new Error('You have used all shots on your disposable camera roll.');
      }

      const nextShotNumber = guestData.shotsTaken + 1;
      const nextTotalPhotos = eventData.totalPhotos + 1;
      const currentSeq =
        typeof eventData.nextPhotoSeq === 'number'
          ? eventData.nextPhotoSeq
          : eventData.totalPhotos;
      const nextSeq = currentSeq + 1;
      const photoId = `p_${nextSeq}`;
      const photoRef = doc(db, 'events', input.eventId, 'photos', photoId);

      const photoPayload: FlickPhoto = {
        id: photoId,
        eventId: input.eventId,
        guestUid: input.guestUid,
        guestName: cleanGuestName,
        shotNumber: nextShotNumber,
        imageUrl,
        storagePath,
        ...(typeof input.aspectRatio === 'number' && Number.isFinite(input.aspectRatio)
          ? { aspectRatio: Math.max(0.4, Math.min(2.5, input.aspectRatio)) }
          : {}),
        takenAt: input.takenAt,
        ...(typeof eventData.revealAt === 'number' && eventData.revealAt > 0
          ? { revealAt: eventData.revealAt }
          : {}),
        isUnlocked: eventData.isUnlocked,
      };

      tx.set(photoRef, {
        ...photoPayload,
        createdAt: serverTimestamp(),
      });

      tx.update(guestRef, {
        shotsTaken: nextShotNumber,
        updatedAt: serverTimestamp(),
      });

      tx.update(eventRef, {
        totalPhotos: nextTotalPhotos,
        nextPhotoSeq: nextSeq,
        updatedAt: serverTimestamp(),
      });

      return photoPayload;
    });

    return {
      photo: savedPhoto,
      usedStorageFallback,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('disposable camera roll')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `events/${input.eventId}/photos`);
  }
}

export function subscribeEventPhotos(
  event: FlickEvent,
  onData: (photos: FlickPhoto[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const photosCol = collection(db, 'events', event.id, 'photos');
  const q =
    event.isUnlocked || !event.revealAt
      ? query(photosCol, where('eventId', '==', event.id), where('isUnlocked', '==', true))
      : query(photosCol, where('eventId', '==', event.id), where('revealAt', '<=', event.revealAt));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as FlickPhoto);
      items.sort((a, b) => b.takenAt - a.takenAt);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, `events/${event.id}/photos`);
    },
  );
}

export async function fetchUnlockedPhotosForEvents(events: FlickEvent[]): Promise<FlickPhoto[]> {
  const now = Date.now();
  const unlockedEvents = events.filter(
    (ev) => ev.isUnlocked || (typeof ev.revealAt === 'number' && now >= ev.revealAt),
  );

  const chunks = await Promise.all(
    unlockedEvents.slice(0, 8).map(async (ev) => {
      try {
        const photosCol = collection(db, 'events', ev.id, 'photos');
        const q =
          ev.isUnlocked || !ev.revealAt
            ? query(photosCol, where('eventId', '==', ev.id), where('isUnlocked', '==', true))
            : query(photosCol, where('eventId', '==', ev.id), where('revealAt', '<=', ev.revealAt));
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.data() as FlickPhoto);
      } catch {
        return [] as FlickPhoto[];
      }
    }),
  );

  return chunks.flat().sort((a, b) => b.takenAt - a.takenAt);
}

export async function updatePhotoCaption(
  eventId: string,
  photoId: string,
  caption: string,
): Promise<void> {
  const cleanCaption = caption.trim().slice(0, VALIDATION_LIMITS.CAPTION_MAX);
  try {
    await updateDoc(doc(db, 'events', eventId, 'photos', photoId), {
      caption: cleanCaption,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}/photos/${photoId}`);
  }
}

export function subscribePhotoNotes(
  eventId: string,
  photo: FlickPhoto,
  onData: (notes: FlickPhotoNote[]) => void,
): Unsubscribe {
  const notesCol = collection(db, 'events', eventId, 'photos', photo.id, 'notes');
  const q =
    photo.isUnlocked || !photo.revealAt
      ? query(
          notesCol,
          where('eventId', '==', eventId),
          where('photoId', '==', photo.id),
          where('isUnlocked', '==', true),
        )
      : query(
          notesCol,
          where('eventId', '==', eventId),
          where('photoId', '==', photo.id),
          where('revealAt', '<=', photo.revealAt),
        );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as FlickPhotoNote);
      onData(items);
    },
    () => {
      onData([]);
    },
  );
}

export async function addPhotoNote(input: {
  eventId: string;
  photo: FlickPhoto;
  authorUid: string;
  authorName: string;
  kind: 'reaction' | 'comment';
  text: string;
}): Promise<void> {
  const cleanText = input.text.trim().slice(0, VALIDATION_LIMITS.NOTE_MAX);
  const cleanAuthor = input.authorName.trim().slice(0, VALIDATION_LIMITS.GUEST_NAME_MAX) || 'Guest';
  if (!cleanText) return;

  const noteId =
    input.kind === 'reaction'
      ? `rx_${input.authorUid}`
      : `cm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const noteRef = doc(db, 'events', input.eventId, 'photos', input.photo.id, 'notes', noteId);
  const payload: Record<string, unknown> = {
    id: noteId,
    eventId: input.eventId,
    photoId: input.photo.id,
    authorUid: input.authorUid,
    authorName: cleanAuthor,
    kind: input.kind,
    text: cleanText,
    isUnlocked: input.photo.isUnlocked,
    createdAt: serverTimestamp(),
  };
  if (typeof input.photo.revealAt === 'number' && input.photo.revealAt > 0) {
    payload.revealAt = input.photo.revealAt;
  }

  try {
    await setDoc(noteRef, payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `events/${input.eventId}/photos/${input.photo.id}/notes/${noteId}`,
    );
  }
}

export async function deletePhotoNote(
  eventId: string,
  photoId: string,
  noteId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'events', eventId, 'photos', photoId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `events/${eventId}/photos/${photoId}/notes/${noteId}`,
    );
  }
}

export async function deletePhoto(eventId: string, photo: FlickPhoto): Promise<void> {
  const eventRef = doc(db, 'events', eventId);
  const photoRef = doc(db, 'events', eventId, 'photos', photo.id);

  try {
    await runTransaction(db, async (tx) => {
      const photoSnap = await tx.get(photoRef);
      if (!photoSnap.exists()) return;

      const eventSnap = await tx.get(eventRef);
      tx.delete(photoRef);

      if (eventSnap.exists()) {
        const eventData = eventSnap.data() as FlickEvent;
        if (eventData.totalPhotos >= 1) {
          tx.update(eventRef, {
            totalPhotos: eventData.totalPhotos - 1,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}/photos/${photo.id}`);
  }

  if (photo.storagePath) {
    try {
      await deleteObject(ref(storage, photo.storagePath));
    } catch {
      // Ignore storage error if unavailable
    }
  }
}

export async function deleteEventAsHost(eventId: string, currentUid: string): Promise<void> {
  const eventRef = doc(db, 'events', eventId);
  try {
    const eventSnap = await getDoc(eventRef);
    if (!eventSnap.exists()) return;

    const eventData = eventSnap.data() as FlickEvent;
    const maxSeq = Math.max(eventData.nextPhotoSeq ?? 0, eventData.totalPhotos);

    for (let idx = 1; idx <= maxSeq; idx += 1) {
      const photoRef = doc(db, 'events', eventId, 'photos', `p_${idx}`);
      try {
        const pSnap = await getDoc(photoRef);
        if (pSnap.exists()) {
          const pData = pSnap.data() as FlickPhoto;
          if (pData.storagePath) {
            await deleteObject(ref(storage, pData.storagePath)).catch(() => undefined);
          }
          await deleteDoc(photoRef);
        }
      } catch {
        await deleteDoc(photoRef).catch(() => undefined);
      }
    }

    await deleteDoc(doc(db, 'events', eventId, 'guests', currentUid)).catch(() => undefined);
    await deleteDoc(doc(db, 'events', eventId, 'secrets', 'host')).catch(() => undefined);
    await deleteDoc(eventRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
  }
}

export async function unlockEventWithPin(
  eventId: string,
  pin: string,
  currentUid: string,
): Promise<void> {
  const cleanPin = pin.trim();
  if (!VALIDATION_LIMITS.HOST_PIN_PATTERN.test(cleanPin)) {
    throw new Error('Enter the 4-digit numeric Host PIN.');
  }

  const attemptPinHash = await hashEventPin(eventId, cleanPin);
  const eventRef = doc(db, 'events', eventId);
  const secretRef = doc(db, 'events', eventId, 'secrets', 'host');

  const eventSnap = await getDoc(eventRef);
  if (!eventSnap.exists()) {
    throw new Error('Event not found.');
  }
  const eventData = eventSnap.data() as FlickEvent;

  try {
    const batch = writeBatch(db);
    batch.update(secretRef, {
      attemptPinHash,
      unlockedBy: currentUid,
      updatedAt: serverTimestamp(),
    });
    if (!eventData.isUnlocked) {
      batch.update(eventRef, {
        isUnlocked: true,
        unlockedAt: Date.now(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'permission-denied') {
      throw new Error('Incorrect 4-digit Host PIN. Please try again.');
    }
    handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
  }

  const maxSeq = Math.max(eventData.nextPhotoSeq ?? 0, eventData.totalPhotos);
  const chunkSize = 400;
  for (let start = 1; start <= maxSeq; start += chunkSize) {
    const end = Math.min(maxSeq, start + chunkSize - 1);
    const photoBatch = writeBatch(db);
    for (let idx = start; idx <= end; idx += 1) {
      const photoRef = doc(db, 'events', eventId, 'photos', `p_${idx}`);
      photoBatch.update(photoRef, { isUnlocked: true });
    }
    try {
      await photoBatch.commit();
    } catch {
      for (let idx = start; idx <= end; idx += 1) {
        try {
          await updateDoc(doc(db, 'events', eventId, 'photos', `p_${idx}`), {
            isUnlocked: true,
          });
        } catch {
          // Skip missing or deleted doc
        }
      }
    }
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    () => {
      onData(null);
    },
  );
}

export async function saveUserProfile(
  uid: string,
  input: { displayName: string; bio: string; avatarUrl?: string },
): Promise<UserProfile> {
  const cleanName = input.displayName.trim().slice(0, VALIDATION_LIMITS.GUEST_NAME_MAX);
  if (!cleanName) {
    throw new Error('Username cannot be empty.');
  }
  const cleanBio = input.bio.trim().slice(0, VALIDATION_LIMITS.BIO_MAX);
  const cleanAvatar = (input.avatarUrl || '').trim().slice(0, VALIDATION_LIMITS.AVATAR_URL_MAX);

  const refDoc = doc(db, 'users', uid);
  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) {
      await updateDoc(refDoc, {
        displayName: cleanName,
        bio: cleanBio,
        avatarUrl: cleanAvatar,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(refDoc, {
        uid,
        displayName: cleanName,
        bio: cleanBio,
        ...(cleanAvatar ? { avatarUrl: cleanAvatar } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      uid,
      displayName: cleanName,
      bio: cleanBio,
      ...(cleanAvatar ? { avatarUrl: cleanAvatar } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
