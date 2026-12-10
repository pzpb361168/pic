import type { ComicChapter, ComicPanel, GeneratedArtwork } from '../types/studio';

const DB_NAME = 'inkframe_studio_db';
const DB_VERSION = 2;
const ARTWORKS_STORE = 'artworks';
const COMIC_PANELS_STORE = 'comic_panels';
const COMIC_CHAPTERS_STORE = 'comic_chapters';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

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

export async function loadStoredArtworks(): Promise<GeneratedArtwork[]> {
  try {
    const db = await openDatabase();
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

export async function saveStoredArtworks(items: GeneratedArtwork[]): Promise<void> {
  if (items.length === 0) return;
  try {
    const db = await openDatabase();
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

export async function deleteStoredArtwork(id: string): Promise<void> {
  try {
    const db = await openDatabase();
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

export async function loadStoredComicPanels(defaults: ComicPanel[]): Promise<ComicPanel[]> {
  try {
    const db = await openDatabase();
    const stored = await new Promise<ComicPanel[]>((resolve, reject) => {
      const tx = db.transaction(COMIC_PANELS_STORE, 'readonly');
      const req = tx.objectStore(COMIC_PANELS_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as ComicPanel[]) : []);
      req.onerror = () => reject(req.error);
    });

    if (stored.length === 0) return defaults;

    const storedMap = new Map(stored.map((item) => [item.id, item]));
    return defaults.map((def) => {
      const saved = storedMap.get(def.id);
      if (!saved) return def;
      return normalizePanel({ ...def, ...saved });
    });
  } catch {
    return defaults;
  }
}

export async function loadStoredComicChapters(
  builtinChapter: ComicChapter,
): Promise<ComicChapter[]> {
  try {
    const db = await openDatabase();
    const storedChapters = await new Promise<ComicChapter[]>((resolve, reject) => {
      const tx = db.transaction(COMIC_CHAPTERS_STORE, 'readonly');
      const req = tx.objectStore(COMIC_CHAPTERS_STORE).getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as ComicChapter[]) : []);
      req.onerror = () => reject(req.error);
    });

    // Backward compatibility: merge legacy v1 Chapter 1 panels if chapter 1 wasn't stored yet in v2 store
    const savedBuiltin = storedChapters.find((c) => c.id === builtinChapter.id);
    let resolvedBuiltin: ComicChapter;
    if (savedBuiltin) {
      resolvedBuiltin = {
        ...builtinChapter,
        ...savedBuiltin,
        panels: Array.isArray(savedBuiltin.panels)
          ? savedBuiltin.panels.map(normalizePanel)
          : builtinChapter.panels,
      };
    } else {
      const migratedPanels = await loadStoredComicPanels(builtinChapter.panels);
      resolvedBuiltin = {
        ...builtinChapter,
        panels: migratedPanels,
      };
    }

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

export async function saveStoredComicChapter(chapter: ComicChapter): Promise<void> {
  try {
    const db = await openDatabase();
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

export async function deleteStoredComicChapter(chapterId: string): Promise<void> {
  try {
    const db = await openDatabase();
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
