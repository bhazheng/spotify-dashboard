import { authApi, spotifyApi } from '$lib/api/client';
import type { SpotifyUserProfile } from '$lib/types';

class AuthStore {
  user = $state<SpotifyUserProfile | null>(null);
  accessToken = $state<string | null>(null);
  authenticated = $state<boolean>(false);
  loading = $state<boolean>(true);
  error = $state<string | null>(null);

  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    await this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading = true;
    this.error = null;
    try {
      const session = await authApi.getSession();
      if (session?.error === 'SessionExpiredError') {
        this.user = null;
        this.accessToken = null;
        this.authenticated = false;
        this.error = 'Session expired. Please reconnect with Spotify.';
        return;
      }

      if (session?.user) {
        this.authenticated = true;
        this.accessToken = session.accessToken ?? null;
        this.user = session.user;

        // Enrich full Spotify profile (followers, product, country, images)
        const profile = await spotifyApi.getMe(this.accessToken);
        if (profile) {
          this.user = { ...session.user, ...profile };
        }
      } else {
        this.user = null;
        this.accessToken = null;
        this.authenticated = false;
      }
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Failed to verify session';
      this.user = null;
      this.accessToken = null;
      this.authenticated = false;
    } finally {
      this.loading = false;
    }
  }

  login(callbackUrl = '/'): void {
    if (typeof window === 'undefined') return;
    if (window.location.hostname === 'localhost') {
      window.location.href = window.location.href.replace('//localhost', '//127.0.0.1');
      return;
    }
    window.location.href = authApi.getSignInUrl(callbackUrl);
  }

  async logout(): Promise<void> {
    await authApi.signOut();
    this.user = null;
    this.accessToken = null;
    this.authenticated = false;
  }
}

export const authStore = new AuthStore();
