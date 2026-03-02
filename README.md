# Self-hosted WA Link (Custom Domain Ready)

Ab yeh sirf static demo nahi hai. Is version me backend included hai jisse aap apne domain par real short links chala sakte ho:
- `yourdomain.com/brandname` redirect hota hai WhatsApp URL par
- click analytics server-side track hoti hai
- links create, edit, delete APIs available hain

## Features
- Premium wa.link style UI + offer panel
- Custom slug (`/yourbrand`) creation
- Chat + Catalog link type support
- Country code, phone, custom message
- Server-side slug uniqueness
- Real redirect routes
- Click counter + last clicks log
- Search, edit, delete, copy actions

## Run
```bash
node server.js
```
App: `http://localhost:4173`

## Files
- `server.js` → API + redirect server + JSON storage
- `index.html` / `styles.css` / `app.js` → frontend dashboard
- `data.json` → auto-created local database file

## Deploy on your domain
1. VPS ya Node-enabled hosting par repo upload karo.
2. `node server.js` ko PM2/systemd se run karo.
3. Nginx/Apache reverse proxy `yourdomain.com` → `localhost:4173`.
4. SSL enable karo (Let's Encrypt).

> Production scale ke liye JSON ke badle PostgreSQL/MySQL use karo.
