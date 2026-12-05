# Google Login diagnosis (no changes made)

## What was checked
- Sign-in page: "Continue with Google" calls the managed Lovable sign-in helper with return address `<site>/auth` and `prompt: select_account`, then waits for the session on /auth. This is the supported pattern; the earlier "explicit token restore / duplicate exchange" edits were reverted to this baseline.
- The managed sign-in helper file is the untouched auto-generated version.
- Backend sign-in settings: Site URL is the published site; allowed return addresses cover the preview, the published site and every Lovable preview host, so `/auth` is allowed on all of them.
- Backend sign-in logs for the last 7 days: zero Google token or callback events.

## Most likely root cause
Google attempts never reach the backend. The failure happens earlier, between the Google account screen and the Lovable sign-in broker, so it is not the app code and not the return-address list. Two causes fit this, depending on where you test:

1. Your own Google Cloud client is set in Auth settings (you referred to an "existing Google Cloud OAuth setup"). If its "Authorized redirect URIs" does not hold exactly the callback URL shown in Auth settings → Sign In Methods → Google, Google rejects it (redirect_uri_mismatch / cancel) before the backend is ever reached.
2. Inside the APK (TWA/WebView), Google blocks sign-in in embedded webviews ("disallowed_useragent"), and the broker popup/redirect cannot finish there.

## No-credit fix path (you do it, no app change)
1. Open More → Users → Auth settings → Sign In Methods → Google.
2. If your own Client ID/Secret is filled in: copy the callback URL shown there and paste it exactly into Google Cloud Console → Credentials → your Web client → Authorized redirect URIs. Add `scholar-studio-pro.lovable.app` under Authorized domains on the consent screen, and make sure the consent screen is "In production" (or your test account is listed as a test user).
   Or clear your own credentials there to go back to Lovable's managed Google login, which needs no Google Console setup.
3. Test on the published site in Chrome first, not in the editor preview or the APK.
4. For the APK, make sure it opens as a real Trusted Web Activity (assetlinks verified, shows no address bar) and not a plain WebView. In a WebView, Google sign-in cannot work.

## If it still fails
Send the exact text shown on the sign-in page (the app now displays Google's real error). That pins it down to one of: redirect_uri_mismatch (step 2), access_denied/unverified app (consent screen state), or disallowed_useragent (step 4).
