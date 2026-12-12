# Loyalty360 frontend

React + Vite + Tailwind CSS 4.

```bash
npm install
npm run dev      # http://localhost:5173 – /api is proxied to http://localhost:5000
npm run build
```

| Folder | Contents |
|---|---|
| `src/lib` | API client (adds JWT), auth context, formatting, data hook |
| `src/components` | Design system (`ui.jsx`), app shell, 3D loyalty card, logo |
| `src/pages/AuthPage.jsx` | Sign in, register business, customer sign-up |
| `src/pages/dashboard` | Owner/cashier: overview, new purchase (POS), customers, rewards, messages, billing, settings |
| `src/pages/portal` | Customer portal |
| `src/pages/admin` | Platform admin |

Design tokens live at the top of `src/index.css` (forest green brand, saffron gold reserved for points, Bricolage Grotesque + Figtree).
