# Shiqi Lin — Portfolio

A pastel poppy meadow in 3D. The whole page floats over a live three.js scene: wind-blown grass and coral, blush and peach poppies up close, seven rolling hill layers fading into a lavender haze, soft clouds and drifting petals. Scrolling walks the camera slowly through the meadow. Content sits on frosted-glass panels stacked like layers of pastel paper. Plain HTML, CSS and JavaScript, no build step.

## Files

- `index.html` – all page content (edit text here)
- `styles.css` – colors, fonts and layout (palette variables are at the top)
- `meadow.js` – the 3D meadow behind the page (grass, poppies, hills, sky, clouds, petals). It uses fewer blades on phones and small laptops, pauses when the tab is hidden, and holds still for visitors who prefer reduced motion. If WebGL isn't available, a CSS sky-and-hills drawing shows instead.
- `script.js` – project and experience pop-ups, honors and certificates, timeline poppies, skills filter, copy email
- `cad.js` – the CAD lab 3D viewer (three.js)
- `vendor/` – bundled three.js, so the site has no outside script dependencies
- `media/` – photos (`domi/` for Domi, `me/` for photos of me)
- `favicon.svg` – browser tab icon

Project pop-up text lives in the `projects` object in `script.js`, experience pop-ups in the `experience` object, and certificates in `CERTS` and `HONORS`.

## Adding photos, videos and links

Put files in `media/`, then add to any project or experience entry in `script.js`:

```js
media: [
  { type: "image", src: "media/robot.jpg", alt: "Robot on the field", caption: "2023 season" },
  { type: "video", src: "media/demo.mp4" },
  { type: "youtube", id: "VIDEO_ID" },
],
links: [{ label: "Visit the site", href: "https://example.com" }],
```

Entries without media show "coming soon" placeholders.

### Photos of me

Put pictures in `media/me/` and list them in `ME_PHOTOS` in `script.js`. The first one goes in the About portrait.

### CAD models

Export from Fusion 360 as `.stl` into `cad/`. File names and descriptions are listed at the top of `cad.js`.

## Preview locally

The CAD viewer needs a local server (opening the file directly won't load it). Run:

```bash
python3 -m http.server 8000
```

then visit http://localhost:8000.

## Deploy on Cloudflare

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Pick the `ShiqiLin17/portfolio` repo.
3. Framework preset: **None**. Build command: *(leave empty)*. Build output directory: `/`.
4. Save and deploy. Every push to `main` redeploys automatically.
