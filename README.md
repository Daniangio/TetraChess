# TetraChess

A tiny real-time web app (PWA) to play a 4-player role-split chess variant with friends.

- Hosting: Firebase Hosting
- Realtime state: Cloud Firestore
- Auth: Firebase Anonymous Auth (no sign-up needed)

> This repo ships a minimal working skeleton. You can run locally with Firebase Emulators or connect to a real Firebase project.

## Quick start (local dev, recommended)

### 1) Prereqs
- Node.js (LTS)
- Java JDK 11+ (for Firebase emulators)
- Firebase CLI (`npm i -g firebase-tools`)

### 2) Install deps
```bash
cd app
npm install
cd ..
sudo npm i -g firebase-tools
```

### 3) Login to firebase
```bash
firebase login
```

### 4) Start emulators + app
In one terminal:
```bash
npm run emu
```

In another terminal:
```bash
npm run dev
```

Open: http://localhost:5173

## Connect to a real Firebase project (production)
1. Create a Firebase project in the Firebase Console
2. Enable:
   - Firestore (Native mode)
   - Authentication → Anonymous
   - Hosting
3. In the repo root:
```bash
firebase login
firebase use --add
```
4. Put your Firebase web config into `app/.env.local` (copy from `.env.example`)
5. Build and deploy:
```bash
npm run build
firebase deploy
```

## Scripts
From repo root:
- `npm run dev` — runs the Vite dev server
- `npm run build` — builds the web app to `app/dist`
- `npm run emu` — starts Firebase emulators (Auth + Firestore + Hosting)
