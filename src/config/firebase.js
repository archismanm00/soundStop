import "dotenv/config";

import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";

const firebaseApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({
        credential: applicationDefault(),
        projectId: process.env.FIREBASE_PROJECT_ID,
      });

export const firebaseAuth = getAuth(firebaseApp);
