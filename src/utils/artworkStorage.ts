import type { ComicChapter, ComicPanel, GeneratedArtwork } from '../types/studio';

const DB_PREFIX = 'inkframe_studio_db';
const DB_VERSION = 2;
const ARTWORKS_STORE = 'artworks';
const COMIC_PANELS_STORE = 'comic_panels';
const COMIC_CHAPTERS_STORE = 'comic_chapters';

function getScopedDbName(userId: string): string {
  const safe = userId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return safe ? `${DB_PREFIX}_${safe}` : DB_PREFIX;
}

function openDatabase(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = window.indexedDB.open(getScopedDbName(userId), DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ARTWORKS_STORE)) {
        db.createObjectStore(ARTWORKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(COMIC_PANELS_STORE)) {
        db.createObjectStore(COMIC_PANELS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(COMIC_CHAPTERS_STORE)) {
        db.createObjectStore(COMIC_CHAPTERS_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

function normalizePanel(panel: ComicPanel): ComicPanel {
  return {
    ...panel,
    status: panel.imageSrc ? 'done' : 'idle',
    errorMessage: undefined,
  };
}

export async function loadStoredArtworks(userId: string): Promise<GeneratedArtwork[]> {
  try {
    const db = await openDatabase(userId);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(ARTWORKS_STORE, 'readonly');
      const store = tx.objectStore(ARTWORKS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as GeneratedArtwork[]) : [];
        items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveStoredArtworks(userId: string, items: GeneratedArtwork[]): Promise<void> {
  if (items.length === 0) return;
  try {
    const db = await openDatabase(userId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ARTWORKS_STORE, 'readwrite');
      const store = tx.objectStore(ARTWORKS_STORE);
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export async function deleteStoredArtwork(userId: string, id: string): Promise<void> {
  try {
    const db = await openDatabase(userId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ARTWORKS_STORE, 'readwrite');
      tx.objectStore(ARTWORKS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore errors
  }
}

export async function loadStoredComicChapters(
  userId: string,
  builtinChapter: ComicChapter,
): Promise<ComicChapter[]> {
  try {
    const db = await openDatabase(userId);
    const storedChapters = await new Promise<ComicChapter[]>((resolve, reject) => {
      const tx = db.transaction(COMIC_CHAPTERS_STORE, 'readonly');
      const req = tx.objectStore(COMIC_CHAPTERS_STORE).getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as ComicChapter[]) : []);
      req.onerror = () => reject(req.error);
    });

    const savedBuiltin = storedChapters.find((c) => c.id === builtinChapter.id);
    const resolvedBuiltin: ComicChapter = savedBuiltin
      ? {
          ...builtinChapter,
          ...savedBuiltin,
          panels: Array.isArray(savedBuiltin.panels)
            ? savedBuiltin.panels.map(normalizePanel)
            : builtinChapter.panels,
        }
      : builtinChapter;

    const customChapters = storedChapters
      .filter((c) => c.id !== builtinChapter.id)
      .map((c) => ({
        ...c,
        panels: Array.isArray(c.panels) ? c.panels.map(normalizePanel) : [],
      }))
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    return [resolvedBuiltin, ...customChapters];
  } catch {
    return [builtinChapter];
  }
}

export async function saveStoredComicChapter(
  userId: string,
  chapter: ComicChapter,
): Promise<void> {
  try {
    const db = await openDatabase(userId);
    const toStore: ComicChapter = {
      ...chapter,
      panels: chapter.panels.map(normalizePanel),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COMIC_CHAPTERS_STORE, 'readwrite');
      tx.objectStore(COMIC_CHAPTERS_STORE).put(toStore);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors
  }
}

export async function deleteStoredComicChapter(userId: string, chapterId: string): Promise<void> {
  try {
    const db = await openDatabase(userId);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COMIC_CHAPTERS_STORE, 'readwrite');
      tx.objectStore(COMIC_CHAPTERS_STORE).delete(chapterId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage errors
  }
}
