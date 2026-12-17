# Divija Jewels — Local Study Replica

This project contains a local, self-contained replica of [Divija Jewels](https://divijajewels.com/) created for study and educational purposes.

All assets (HTML, CSS, JavaScript, Web Fonts, high-resolution product photography, menu artwork icons, and Atelier film video) are stored locally in the `assets/` folder. The site operates completely offline with zero missing assets.

---

## 🚀 How to Run Locally

The site is served locally using Python's built-in HTTP server or direct browser file access:

### Method 1: Local HTTP Server (Active)
```bash
python3 -m http.server 8080
```
Then visit:
- **Home**: [`http://localhost:8080/`](http://localhost:8080/)
- **Product (Aurelia Solitaire Ring)**: [`http://localhost:8080/aurelia-solitaire-ring.html`](http://localhost:8080/aurelia-solitaire-ring.html)
- **Rings Catalog**: [`http://localhost:8080/rings.html`](http://localhost:8080/rings.html)
- **Collections Directory**: [`http://localhost:8080/collections.html`](http://localhost:8080/collections.html)

### Method 2: Double-Click (Direct in Browser)
Double-click any `.html` file (`index.html`, `aurelia-solitaire-ring.html`, `rings.html`, or `collections.html`) to open directly in Google Chrome, Safari, or Microsoft Edge. All asset paths are relative (`./assets/...`).

---

## 📁 Project Structure

```
Divijaweb/
├── index.html                       # Main home page (fully cleaned & local)
├── aurelia-solitaire-ring.html       # Aurelia Solitaire Ring PDP (/products/aurelia-solitaire-ring)
├── rings.html                       # Rings Catalog page (/collections/all?filter.p.product_type=Rings)
├── collections.html                 # Full Collections directory page (/collections)
├── products/
│   ├── aurelia-solitaire-ring.html  # Standalone product file route
│   └── aurelia-solitaire-ring/
│       └── index.html               # Clean URL fallback route
├── collections/
│   └── index.html                   # Directory fallback for /collections routing
├── assets/                          # 360+ local assets
│   ├── *.css                        # 70+ CSS stylesheets (pdp, gallery, variant-picker, facets, etc.)
│   ├── *.js                         # 50+ JavaScript modules & custom elements
│   ├── *.jpg / *.png / *.svg        # 250+ jewelry product photos, swatches, and menu icons
│   ├── *.woff / *.woff2             # Manrope & Cormorant Garamond typography
│   └── divija-film.mp4              # 1080p Tennis Set Atelier video
└── README.md                        # Project documentation
```

---

## 🔗 Attached Pages & Cross-Navigation

- **From Home (`index.html`)**:
  - Clicking the **"Divija Aurelia Solitaire Ring"** card in Bestsellers opens [`aurelia-solitaire-ring.html`](file:///Users/dhavaldabhoya/Documents/Web-Projects/Divijaweb/aurelia-solitaire-ring.html).
  - Header **"RINGS"** links to [`rings.html`](file:///Users/dhavaldabhoya/Documents/Web-Projects/Divijaweb/rings.html).
  - Header **"COLLECTIONS"** links to [`collections.html`](file:///Users/dhavaldabhoya/Documents/Web-Projects/Divijaweb/collections.html).
- **From Rings Catalog (`rings.html`)**:
  - The **"Divija Aurelia Solitaire Ring"** product tile links directly to [`aurelia-solitaire-ring.html`](file:///Users/dhavaldabhoya/Documents/Web-Projects/Divijaweb/aurelia-solitaire-ring.html).
- **From Product Page (`aurelia-solitaire-ring.html`)**:
  - Breadcrumbs navigate back to **Home** (`index.html`) and **Rings** (`rings.html`).
  - The **Divija Jewels logo** navigates to `index.html`.
  - Related product cards link back to corresponding catalog pieces.
  - Interactive metal/karat swatches (14K/18K Yellow, Rose, White Gold), angle photography, and certification tabs function offline.
