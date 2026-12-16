/**
 * 하이라이트 미리듣기 컨트롤러
 * 1순위: 공식 Apple Music 30초 미리듣기 음원(song.previewUrl) -> 광고 0%, 실섭 HTTPS/모바일 웹뷰 즉시 재생
 * 2순위: previewUrl이 없거나 로드 실패 시 YouTube IFrame Player API(song.youtubeId) 폴백
 * 3순위: YouTube 임베드 제한(onError) 등 발생 시 에러 없이 '유튜브에서 듣기 ↗' 링크로 자동 전환
 */

(function () {
  class HighlightPlayer {
    constructor() {
      // 1순위: HTML5 Audio (광고 없음, 모바일 웹뷰 즉각 반응)
      this.audio = new Audio();
      this.audio.preload = 'none';
      this.audio.setAttribute('playsinline', '');
      this.activeEngine = null; // 'audio' | 'youtube' | null

      // 2순위: YouTube IFrame Player API
      this.apiReady = false;
      this.apiLoading = false;
      this.player = null;
      this.playerReady = false;
      this.pendingSong = null;

      this.currentSong = null;
      this.isPlaying = false;
      this.timerId = null;
      this.playStartedAt = 0;
      this.durationSec = 30;

      this.failedAudioIds = new Set();
      this.failedSongIds = new Set();
      this.listeners = new Set();

      this._bindAudioEvents();
    }

    _bindAudioEvents() {
      this.audio.addEventListener('playing', () => {
        if (this.activeEngine !== 'audio' || !this.currentSong) return;
        this.isPlaying = true;
        const dur = Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? Math.ceil(this.audio.duration)
          : 30;
        this.durationSec = dur;
        this._startAudioCountdown();
      });

      this.audio.addEventListener('ended', () => {
        if (this.activeEngine !== 'audio') return;
        this.stop();
      });

      this.audio.addEventListener('error', () => {
        if (this.activeEngine !== 'audio' || !this.currentSong) return;
        const failedSong = this.currentSong;
        this.failedAudioIds.add(failedSong.id);
        this._clearTimer();
        this.activeEngine = null;
        this.isPlaying = false;
        this.currentSong = null;
        // 오디오 실패 시 YouTube IFrame으로 자연 폴백
        this._playViaYoutube(failedSong);
      });
    }

    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    _emit(payload) {
      this.listeners.forEach((fn) => {
        try {
          fn(payload);
        } catch (err) {
          console.error('HighlightPlayer listener error:', err);
        }
      });
    }

    hasValidPreviewUrl(song) {
      if (!song || !song.previewUrl) return false;
      return String(song.previewUrl).trim().startsWith('http') && !this.failedAudioIds.has(song.id);
    }

    hasValidYoutubeId(song) {
      if (!song || !song.youtubeId) return false;
      const trimmed = String(song.youtubeId).trim();
      return trimmed.length >= 6 && !this.failedSongIds.has(song.id);
    }

    isFallback(song) {
      return Boolean(song && this.failedSongIds.has(song.id));
    }

    getActiveSongId() {
      return this.isPlaying && this.currentSong ? this.currentSong.id : null;
    }

    _clearTimer() {
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
    }

    // ==================== Engine 1: Ad-Free HTML5 Audio ====================
    _playViaAudio(song) {
      this.activeEngine = 'audio';
      this.currentSong = song;
      this.isPlaying = true;
      this.durationSec = 30;

      this._emit({
        type: 'loading',
        songId: song.id,
        remainingSec: 30,
      });

      try {
        this.audio.pause();
        this.audio.src = String(song.previewUrl).trim();
        this.audio.currentTime = 0;
        const playPromise = this.audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (this.currentSong && this.currentSong.id === song.id && this.activeEngine === 'audio') {
              this.failedAudioIds.add(song.id);
              this.activeEngine = null;
              this.isPlaying = false;
              this.currentSong = null;
              this._playViaYoutube(song);
            }
          });
        }
      } catch (err) {
        this.failedAudioIds.add(song.id);
        this.activeEngine = null;
        this.isPlaying = false;
        this.currentSong = null;
        this._playViaYoutube(song);
      }
    }

    _startAudioCountdown() {
      this._clearTimer();
      if (!this.currentSong || this.activeEngine !== 'audio') return;

      const song = this.currentSong;
      const getRemaining = () => {
        const dur = Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : this.durationSec;
        return Math.max(0, Math.ceil(dur - (this.audio.currentTime || 0)));
      };

      this._emit({
        type: 'playing',
        songId: song.id,
        remainingSec: getRemaining(),
      });

      this.timerId = setInterval(() => {
        if (!this.currentSong || this.currentSong.id !== song.id || this.activeEngine !== 'audio') {
          this._clearTimer();
          return;
        }
        const rem = getRemaining();
        if (this.audio.ended) {
          this.stop();
        } else {
          this._emit({
            type: 'tick',
            songId: song.id,
            remainingSec: rem,
          });
        }
      }, 400);
    }

    // ==================== Engine 2: YouTube IFrame Fallback ====================
    _ensureYouTubeApi() {
      if (window.YT && window.YT.Player) {
        this.apiReady = true;
        this._initPlayerIfNeeded();
        return;
      }

      if (this.apiLoading) return;
      this.apiLoading = true;

      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof prevCallback === 'function') prevCallback();
        this.apiReady = true;
        this.apiLoading = false;
        this._initPlayerIfNeeded();
      };

      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        this.apiLoading = false;
        if (this.pendingSong) {
          this._markSongFallback(this.pendingSong);
          this.pendingSong = null;
        }
      };
      document.head.appendChild(script);
    }

    _showYoutubeDock(song) {
      const dock = document.getElementById('yt-mini-dock');
      const titleEl = document.getElementById('yt-dock-title');
      if (titleEl && song) {
        const startSec = Math.max(0, Number(song.highlightStart) || 0);
        const mm = Math.floor(startSec / 60);
        const ss = String(startSec % 60).padStart(2, '0');
        titleEl.textContent = `${song.title} (${mm}:${ss}~)`;
      }
      if (dock) dock.classList.add('visible');
    }

    _hideYoutubeDock() {
      const dock = document.getElementById('yt-mini-dock');
      if (dock) dock.classList.remove('visible');
    }

    _initPlayerIfNeeded() {
      if (this.player || !this.apiReady) return;
      const host = document.getElementById('yt-player-host');
      if (!host) return;

      try {
        this.player = new window.YT.Player('yt-player-host', {
          height: '186',
          width: '332',
          playerVars: {
            autoplay: 1,
            controls: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            origin: window.location.origin && window.location.origin !== 'null' ? window.location.origin : undefined,
          },
          events: {
            onReady: () => {
              this.playerReady = true;
              if (this.pendingSong) {
                const song = this.pendingSong;
                this.pendingSong = null;
                this._loadAndPlayYt(song);
              }
            },
            onStateChange: (event) => {
              if (!this.currentSong || this.activeEngine !== 'youtube') return;
              if (event.data === window.YT.PlayerState.PLAYING) {
                this.isPlaying = true;
                this._startYtCountdown();
              } else if (event.data === window.YT.PlayerState.ENDED) {
                this.stop();
              }
            },
            onError: () => {
              if (this.currentSong && this.activeEngine === 'youtube') {
                this._markSongFallback(this.currentSong);
              }
            },
          },
        });
      } catch (err) {
        if (this.pendingSong) {
          this._markSongFallback(this.pendingSong);
          this.pendingSong = null;
        }
      }
    }

    _startYtCountdown() {
      this._clearTimer();
      if (!this.currentSong || this.activeEngine !== 'youtube') return;

      const song = this.currentSong;
      const startSec = Math.max(0, Number(song.highlightStart) || 0);
      const duration = Math.max(5, Number(song.highlightDuration) || 25);
      this.durationSec = duration;
      this.playStartedAt = Date.now();
      let highlightReachedAt = null;

      this._emit({
        type: 'loading',
        songId: song.id,
        remainingSec: duration,
      });

      this.timerId = setInterval(() => {
        if (!this.currentSong || this.currentSong.id !== song.id || this.activeEngine !== 'youtube') {
          this._clearTimer();
          return;
        }

        const totalWaited = (Date.now() - this.playStartedAt) / 1000;
        let ytTime = null;
        if (this.player && typeof this.player.getCurrentTime === 'function') {
          const t = this.player.getCurrentTime();
          if (typeof t === 'number' && !Number.isNaN(t)) ytTime = t;
        }

        // 프리롤 광고 등(ytTime < startSec - 2)이 재생 중이면 본곡 구간 진입까지 카운트다운 보류
        if (ytTime !== null && ytTime >= Math.max(0, startSec - 2)) {
          if (highlightReachedAt === null) highlightReachedAt = Date.now();
          const elapsed = Math.max(ytTime - startSec, (Date.now() - highlightReachedAt) / 1000);
          const remaining = Math.max(0, Math.ceil(duration - elapsed));
          if (elapsed >= duration) {
            this.stop();
          } else {
            this._emit({
              type: 'tick',
              songId: song.id,
              remainingSec: remaining,
            });
          }
          return;
        }

        // 안전장치: 45초 넘게 본곡 시작점에 못 도달하면 정지
        if (totalWaited >= 45) {
          this.stop();
        }
      }, 400);
    }

    _loadAndPlayYt(song) {
      if (!this.player || !this.playerReady) {
        this.pendingSong = song;
        return;
      }

      const startSeconds = Math.max(0, Number(song.highlightStart) || 0);
      const duration = Math.max(5, Number(song.highlightDuration) || 25);
      this.activeEngine = 'youtube';
      this.currentSong = song;
      this.isPlaying = true;
      this.durationSec = duration;
      this._showYoutubeDock(song);

      this._emit({
        type: 'loading',
        songId: song.id,
        remainingSec: duration,
      });

      try {
        this.player.loadVideoById({
          videoId: String(song.youtubeId).trim(),
          startSeconds,
          endSeconds: startSeconds + duration,
        });
        this._startYtCountdown();
      } catch (err) {
        this._markSongFallback(song);
      }
    }

    _playViaYoutube(song) {
      if (!this.hasValidYoutubeId(song)) {
        this._markSongFallback(song);
        return 'fallback';
      }

      this.activeEngine = 'youtube';
      this.currentSong = song;
      this._showYoutubeDock(song);

      if (!this.apiReady) {
        this.pendingSong = song;
        this._emit({
          type: 'loading',
          songId: song.id,
          remainingSec: Number(song.highlightDuration) || 25,
        });
        this._ensureYouTubeApi();
      } else if (!this.playerReady) {
        this.pendingSong = song;
        this._initPlayerIfNeeded();
      } else {
        this._loadAndPlayYt(song);
      }
      return 'playing';
    }

    _markSongFallback(song) {
      this.failedSongIds.add(song.id);
      this._clearTimer();
      this._hideYoutubeDock();
      this.activeEngine = null;
      this.isPlaying = false;
      this.currentSong = null;
      this._emit({
        type: 'fallback',
        songId: song.id,
        song,
      });
    }

    // ==================== Public Controls ====================
    toggle(song) {
      if (!song) return 'stopped';

      if (this.currentSong && this.currentSong.id === song.id && this.isPlaying) {
        this.stop();
        return 'stopped';
      }

      this.stop();

      // 1순위: 광고 없는 공식 미리듣기 음원 (Apple Music .m4a)
      // 단, 특정 멤버 피처링 구간 지정(preferYoutube: true) 곡은 YouTube 지정 초(highlightStart)로 우선 재생
      if (!song.preferYoutube && this.hasValidPreviewUrl(song)) {
        this._playViaAudio(song);
        return 'playing';
      }

      // 2순위: YouTube IFrame Player (예: 유튜브 전용 음원 '우리는 해')
      return this._playViaYoutube(song);
    }

    stop() {
      const prevSongId = this.currentSong ? this.currentSong.id : null;
      this._clearTimer();
      this._hideYoutubeDock();
      this.pendingSong = null;
      this.isPlaying = false;
      this.currentSong = null;
      this.activeEngine = null;

      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch (err) {
        // ignore
      }

      if (this.player && this.playerReady && typeof this.player.stopVideo === 'function') {
        try {
          this.player.stopVideo();
        } catch (err) {
          // ignore
        }
      }

      if (prevSongId) {
        this._emit({
          type: 'stopped',
          songId: prevSongId,
        });
      }
    }
  }

  window.highlightPlayer = new HighlightPlayer();
})();
