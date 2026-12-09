# Media

Drop images into a folder and that part of the site shows them. There's nothing to edit in code.

- **Order** is by filename. Prefix with `01-`, `02-`, … to choose it.
- **Captions** come from the filename: `03-hud-in-thermal-mode.jpg` reads "Hud in thermal mode".
- **Formats:** jpg, jpeg, png, gif, webp, avif, svg. Keep each file under about 600 KB; resize anything wider than 1920px.
- **Empty folder:** the site shows a placeholder.
- **Special names:** a file named `logo.*` or `cover.*` is used for that role only and left out of the photo list.
- **Dev server:** `npm run dev` picks up new files straight away. The live site updates after you commit and push.

| Folder | Where it shows |
| --- | --- |
| `profile/portrait/` | Profile portrait (first image) |
| `home/latest/` | Home: the large LATEST image (first image) |
| `home/bearhacks/`, `home/cricket/` | Home: the two small tiles under LATEST (first image) |
| `projects/<id>/` | Project slideshow. Ids: `ember`, `proprio`, `mercato`, `vouch`, `rocky`, `prismarine`, `voxel`, `cricket` |
| `experience/<id>/` | Experience chapter: `logo.*` in the header, every other image in the gallery. A YouTube video is set with `video` on the chapter in `src/data.ts`; it shows first in the gallery. Ids: `ignisxr`, `dayforce`, `skill-squirrel`, `sheridan-college` |
| `leadership/<id>/` | Leadership chapter, same rules. Ids: `gdg-sheridan`, `visionhacks`, `bearhacks-2026`, `sheridan-datathon-2025`, `bearhacks-2025`, `hackville-2025` |
| `awards/<id>/` | Photos on an award row. Ids: `capstone-first-place`, `gsc-top-3-north-america`, `hack-canada-google-build-with-ai`, `hack-canada-spur-startup`, `deerhacks-2nd-place`, `deerhacks-best-use-of-vultr`, `genai-genesis-ibm`, `hack-ai-top-6`, `ctrl-hack-del-5th`, `hackville-best-ui` |
| `blogs/<id>/` | Blog post: `cover.*` is the cover, every other image is a figure. Ids: `building-proprio`, `datathon-behind-the-scenes`. The capstone post's images load from Medium, set in `src/data.ts`. |
| `hobbies/<name>/` | Hobby photo slideshows. They're off for now; turn them on with `HOBBY_PHOTOS` in `src/data.ts`. Folders: `piano`, `cooking`, `running`, `music`, `gaming`, `sports` |

## Adding something new

A new project, award, chapter or blog post is added in `src/data.ts` as usual. It reads the folder named in its `pics('…')`, `pic('…')` or `slides('…')` call, so create that folder here and drop the images in.

## Unused images

`media-unused/` (next to this folder, not in git) holds the images no page uses, such as the rest of the LinkedIn crawl. Move a file from there into a folder above to use it.
