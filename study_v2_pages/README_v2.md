# Mesh Saliency Study, version 2 (one task per page)

## What is in this zip
| File | What it is |
|---|---|
| `v2/index.html` | Start page. Each person presses Start and gets ONE task (the task with the fewest answers is picked most often). |
| `v2/free.html` | Free viewing: no question, the person explores and presses "Done". |
| `v2/object.html` | "What is the object?" |
| `v2/describe.html` | "Describe the object" |
| `v2/rating.html` | "How aesthetic is the object?" (1 to 5) |
| `v2/study.js` | Shared code for the 4 pages. **All settings are at the top** (views, objects, cover colour, circle size). |
| `v2/study.css` | Shared look (same as the first study). |
| `api/submit.js` | Updated save code. The first study's answers are saved exactly as before; version 2 answers go to `submissions_v2/<task>/<object>/` and keep the extra fields. |

The old page (`index.html` at the top of the repo) is NOT changed.

## How to put it online
1. Copy the `v2` folder into the top of the GitHub repo (next to `index.html` and `models`).
2. Replace `api/submit.js` in the repo with the one in this zip.
3. Commit and push. GitHub Pages updates the pages, and Vercel redeploys the save code.

## Links
- Start page: https://ysoni2-art.github.io/mesh-saliency-study/v2/
- Review links (test mode, **nothing is saved**): https://ysoni2-art.github.io/mesh-saliency-study/v2/?review=1
- Any page with `?test=1` saves nothing, e.g. `v2/free.html?test=1`
- Try 4 views (keep the right view too): add `?views=left,front,right,top`

## What is new compared with the first study
- One task per person, on its own page, for all objects.
- New free-viewing page.
- Views: Left, Front and a new angled view from above and to the side (40 degrees up, 45 degrees round). The right view is off by default; it can be added back in `DEFAULT_VIEWS`.
- Two new objects: a brilliant-cut diamond and a drop earring (made in code, like the mug).
- Each click is saved with its order number and the time since the object appeared.
- Each answer also saves: task, views, an anonymous session id (to link one person's answers), the object's position in the session, total time on the object, and time to the first click.
- If saving fails, the person can press the button again (nothing is lost).

## Adding a downloaded model (fancy chair, fancy lamp, ...)
1. Put the `.obj` file in the repo's `models/` folder.
2. In `v2/study.js`, add a line to `OBJ_MODELS`, for example `fancy_chair: MODEL_DIR + 'fancy_chair.obj',`
3. Add `'fancy_chair'` to `SHAPE_KEYS`.
Use models with a licence that allows research use (for example CC-BY or CC0 on Sketchfab), and keep the source link.
