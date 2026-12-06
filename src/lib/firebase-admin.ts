import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

const globalForFb = globalThis as unknown as {
  __atelierFirestore?: Firestore;
};

function parseServiceAccount() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      // ignore invalid JSON
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (projectId && clientEmail && privateKey) {
    return {
      projectId,
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, "\n"),
    };
  }

  return null;
}

export function isFirestoreConfigured(): boolean {
  return parseServiceAccount() !== null;
}

export function getFirestoreDb(): Firestore {
  if (globalForFb.__atelierFirestore) {
    return globalForFb.__atelierFirestore;
  }

  const creds = parseServiceAccount();
  if (!creds) {
    throw new Error("Firebase Admin credentials are not configured.");
  }

  let app: App;
  if (getApps().length > 0) {
    app = getApp();
  } else {
    app = initializeApp({
      credential: cert(creds),
      projectId: creds.projectId,
    });
  }

  const db = getFirestore(app);
  globalForFb.__atelierFirestore = db;
  return db;
}
