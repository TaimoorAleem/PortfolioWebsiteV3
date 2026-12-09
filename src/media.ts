/// <reference types="vite/client" />
// Folder-driven images. Drop image files into media/<folder>/ and the page that reads that folder
// shows them, in filename order (prefix with 01-, 02-, ... to set the order). Captions come from
// file names: "03-hud-in-thermal-mode.jpg" -> "Hud in thermal mode". A file named `logo.*` or
// `cover.*` in a folder is picked out by name and left out of that folder's photo list.
// The folder map lives in media/README.md.
import type { SlideData } from './data';

const URLS = import.meta.glob('/media/**/*.{jpg,jpeg,png,gif,webp,avif,svg,JPG,JPEG,PNG,GIF,WEBP}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const PATHS = Object.keys(URLS).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
const SPECIAL = /^(cover|logo)\./i;

const filesIn = (folder: string) => {
  const prefix = `/media/${folder.replace(/^\/+|\/+$/g, '')}/`;
  return PATHS.filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'));
};
const fileName = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** Caption from a file name: drops the order prefix and extension, dashes become spaces. */
export function captionFor(path: string): string {
  const base = fileName(path).replace(/\.[^.]+$/, '').replace(/^\d+[-_ ]*/, '').replace(/[-_]+/g, ' ').trim();
  return base ? base[0].toUpperCase() + base.slice(1) : 'Photo';
}

/** URLs of the photos in a folder (not `logo.*` / `cover.*`), in filename order. */
export const pics = (folder: string): string[] =>
  filesIn(folder).filter((p) => !SPECIAL.test(fileName(p))).map((p) => URLS[p]);

/** The photos in a folder with captions from their file names. */
export const slides = (folder: string): SlideData[] =>
  filesIn(folder).filter((p) => !SPECIAL.test(fileName(p))).map((p) => ({ src: URLS[p], label: captionFor(p) }));

/** One image from a folder: the file called `name.*` (e.g. 'logo', 'cover') or, without a name, the first photo. */
export function pic(folder: string, name?: string): string | undefined {
  const files = filesIn(folder);
  const hit = name ? files.find((p) => new RegExp(`^${name}\\.`, 'i').test(fileName(p))) : files.find((p) => !SPECIAL.test(fileName(p)));
  return hit ? URLS[hit] : undefined;
}
