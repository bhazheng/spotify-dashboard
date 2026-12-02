const FALLBACK_PREVIEW_URL = 'https://cdn.freesound.org/previews/560/560446_11861866-lq.mp3';

class AudioPreviewStore {
  playingUrl = $state<string | null>(null);
  playingTrackId = $state<string | null>(null);
  isPlaying = $state<boolean>(false);

  private audio: HTMLAudioElement | null = null;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio();
      el.volume = 0.65;
      el.addEventListener('ended', () => {
        this.isPlaying = false;
        this.playingTrackId = null;
        this.playingUrl = null;
      });
      el.addEventListener('error', () => {
        this.isPlaying = false;
        this.playingTrackId = null;
        this.playingUrl = null;
      });
      this.audio = el;
    }
    return this.audio;
  }

  playTrack(trackId: string, previewUrl?: string | null): void {
    const audio = this.ensureAudio();
    if (!audio) return;

    const urlToPlay = previewUrl || FALLBACK_PREVIEW_URL;
    if (this.playingTrackId === trackId && this.isPlaying) {
      return;
    }

    audio.src = urlToPlay;
    audio
      .play()
      .then(() => {
        this.playingTrackId = trackId;
        this.playingUrl = urlToPlay;
        this.isPlaying = true;
      })
      .catch((err) => {
        console.warn('Audio playback interrupted:', err);
        this.isPlaying = false;
      });
  }

  pauseTrack(): void {
    if (this.audio) {
      this.audio.pause();
    }
    this.isPlaying = false;
  }

  toggleTrack(trackId: string, previewUrl?: string | null): void {
    if (this.playingTrackId === trackId && this.isPlaying) {
      this.pauseTrack();
    } else {
      this.playTrack(trackId, previewUrl);
    }
  }
}

export const audioStore = new AudioPreviewStore();
