// src/lib/auth/sign-out-marker.ts
//
// "This device pressed Sign out everywhere, in this tab, during this visit."
//
// WHY. The server side of "sign out everywhere" is a counter on the user row
// (User.sessionVersion): every older session is refused. The device that
// pressed the button is not older - it is about to sign in again, and a fresh
// sign-in is stamped with the new number, so it is valid immediately. That is
// correct for every other device and wrong for this one: Pi's SDK answers
// authenticate() without a consent sheet for an app the user already
// authorised, so without a marker the same visit can end up signed in again
// the moment anything asks for a session.
//
// The marker is the only thing that stops that, and it is deliberately local:
// sessionStorage, so it covers this tab across reloads and disappears when the
// tab closes. It is not a credential and grants nothing - it only tells the
// sign-in page "do not resume silently". An explicit tap on Sign in clears it
// (see src/app/[locale]/auth/signin/page.tsx), so nobody can be locked out by
// a marker they cannot see: the button always works.
//
// Every read and write is wrapped: private-mode browsers throw on storage, and
// a marker that cannot be read must not break signing in or out.

const KEY = 'va.signed-out-everywhere';

export function markSignedOutEverywhere(): void {
  try {
    window.sessionStorage.setItem(KEY, '1');
  } catch {
    // No storage: the marker is simply absent, and the flow is today's.
  }
}

export function isSignedOutEverywhere(): boolean {
  try {
    return window.sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/** Called by an explicit sign-in tap: the user has asked to come back. */
export function clearSignedOutEverywhere(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}
