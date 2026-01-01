# Getting Started with Firebase (TetraChess)

This doc is the **minimum** you need to go from "I have a repo" → "I can play online with friends".

## A) Create and configure Firebase project (once)
1. Go to Firebase Console → create a project.
2. Enable:
   - **Firestore Database** (Native mode)
   - **Authentication → Sign-in method → Anonymous**
   - **Hosting**

Firebase Hosting quickstart: https://firebase.google.com/docs/hosting/quickstart

## B) Install Firebase CLI (once)
```bash
npm i -g firebase-tools
firebase login
```

## C) Link this repo to your Firebase project
From repo root:
```bash
firebase use --add
```
Choose your project; this updates `.firebaserc`.

## D) Add your Web App config into `app/.env.local`
In Firebase Console:
Project settings → General → Your apps → Web app → Config

Copy values into `app/.env.local` (see `app/.env.example`).

## E) Local dev with emulators (recommended)
Firebase Emulator Suite docs: https://firebase.google.com/docs/emulator-suite

You need **Node.js** and **Java JDK 11+** for the emulators.

Run emulators:
```bash
npm run emu
```
Run app:
```bash
npm run dev
```

## F) Deploy
Build:
```bash
npm run build
```
Deploy:
```bash
firebase deploy
```

Your app will be available on:
- https://<project>.web.app
- https://<project>.firebaseapp.com
