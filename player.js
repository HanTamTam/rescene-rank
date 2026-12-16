/**
 * YouTube IFrame Player API 기반 하이라이트 미리듣기 컨트롤러
 * - 지정된 highlightStart ~ highlightDuration(기본 25초) 구간만 재생
 * - 다른 곡 재생 / 카드 선택 / 화면 전환 시 자동 정지
 * - youtubeId 미입력 또는 외부 임베드 제한(onError) 발생 시 에러 노출 없이
 *   '유튜브에서 듣기' 링크로 자동 전환 신호 전달
 */

(function () {
  class HighlightPlayer {
    constructor() {
      this.apiReady = false;
      this.apiLoading = false;
      this.player = null;
      this.playerReady = false;
      this.pendingSong = null;

      this.currentSong = null;
      this.isPlaying = false;
      this.timerId = null;
      this.playStartedAt = 0;
      this.durationSec = 25;

      this.failedSongIds = new Set();
      this.listeners = new Set();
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

    _initPlayerIfNeeded() {
      if (this.player || !this.apiReady) return;
      const host = document.getElementById('yt-player-host');
      if (!host) return;

      try {
        this.player = new window.YT.Player('yt-player-host', {
          height: '2',
          width: '2',
          playerVars: {
            autoplay: 0,
            controls: 0,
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
                this._loadAndPlay(song);
              }
            },
            onStateChange: (event) => {
              if (!this.currentSong) return;
              if (event.data === window.YT.PlayerState.PLAYING) {
                this.isPlaying = true;
                this._startCountdown();
              } else if (event.data === window.YT.PlayerState.ENDED) {
                this.stop();
              }
            },
            onError: () => {
              if (this.currentSong) {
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

    _markSongFallback(song) {
      this.failedSongIds.add(song.id);
      this._clearTimer();
      this.isPlaying = false;
      this.currentSong = null;
      this._emit({
        type: 'fallback',
        songId: song.id,
        song,
      });
    }

    _clearTimer() {
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
    }

    _startCountdown() {
      this._clearTimer();
      if (!this.currentSong) return;

      const song = this.currentSong;
      const startSec = Math.max(0, Number(song.highlightStart) || 0);
      const duration = Math.max(5, Number(song.highlightDuration) || 25);
      this.durationSec = duration;
      this.playStartedAt = Date.now();

      this._emit({
        type: 'playing',
        songId: song.id,
        remainingSec: duration,
      });

      this.timerId = setInterval(() => {
        if (!this.currentSong || this.currentSong.id !== song.id) {
          this._clearTimer();
          return;
        }

        let elapsed = (Date.now() - this.playStartedAt) / 1000;
        if (this.player && typeof this.player.getCurrentTime === 'function') {
          const ytTime = this.player.getCurrentTime();
          if (typeof ytTime === 'number' && ytTime >= startSec) {
            elapsed = ytTime - startSec;
          }
        }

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
      }, 450);
    }

    _loadAndPlay(song) {
      if (!this.player || !this.playerReady) {
        this.pendingSong = song;
        return;
      }

      const startSeconds = Math.max(0, Number(song.highlightStart) || 0);
      const duration = Math.max(5, Number(song.highlightDuration) || 25);
      this.currentSong = song;
      this.isPlaying = true;
      this.durationSec = duration;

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
        // 일부 모바일 웹뷰에서 onStateChange 지연 대비 카운트다운 시작
        this._startCountdown();
      } catch (err) {
        this._markSongFallback(song);
      }
    }

    /**
     * 하이라이트 토글 재생
     * - 반환값: 'stopped' | 'playing' | 'fallback'
     */
    toggle(song) {
      if (!song) return 'stopped';

      // 이미 재생 중인 곡이면 정지
      if (this.currentSong && this.currentSong.id === song.id && this.isPlaying) {
        this.stop();
        return 'stopped';
      }

      // 기존 곡 정지
      this.stop();

      // youtubeId 미설정 또는 임베드 제한 기록이 있는 경우 유튜브 링크로 전환
      if (!this.hasValidYoutubeId(song)) {
        this._markSongFallback(song);
        return 'fallback';
      }

      this.currentSong = song;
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
        this._loadAndPlay(song);
      }

      return 'playing';
    }

    stop() {
      const prevSongId = this.currentSong ? this.currentSong.id : null;
      this._clearTimer();
      this.pendingSong = null;
      this.isPlaying = false;
      this.currentSong = null;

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
