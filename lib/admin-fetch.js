"use client";
// fetch() for /api/admin/* calls from admin pages: attaches the signed-in user's
// Firebase ID token so the server can check admin rights (see lib/admin-auth.js).
import { auth } from "@/lib/firebase";

export async function adminFetch(url, options = {}) {
  await auth.authStateReady();
  const user = auth.currentUser;
  const headers = new Headers(options.headers || {});
  if (user) headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
  return fetch(url, { ...options, headers });
}
