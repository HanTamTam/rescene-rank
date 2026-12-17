/**
 * RESCENE(리센느) 최애곡 랭킹 만들기 & 최애곡 월드컵 — 메인 UI 컨트롤러
 */

(function () {
  const state = {
    view: 'home', // 'home' | 'battle' | 'result'
    includeOst: true,
    worldcupBracket: 16,

    activeMode: null, // 'sorter' | 'worldcup'
    sorterEngine: null,
    worldcupEngine: null,
    isTransitioning: false,
    lastAnnouncedRoundSize: null,
    roundBannerTimer: null,

    // 완료 결과 컨텍스트
    lastResult: null,
  };

  // ==================== Helpers ====================
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getFilteredSongs() {
    if (state.includeOst) return window.SONGS.slice();
    return window.SONGS.filter((s) => s.category === 'album');
  }

  function showToast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 260);
    }, 3200);
  }

  function updateAmbientOrbs(primaryHex, secondaryHex) {
    const orb1 = document.getElementById('orb-1');
    const orb2 = document.getElementById('orb-2');
    if (orb1 && primaryHex) {
      orb1.style.background = `radial-gradient(circle, ${primaryHex}66, transparent 70%)`;
    }
    if (orb2 && secondaryHex) {
      orb2.style.background = `radial-gradient(circle, ${secondaryHex}55, transparent 70%)`;
    }
  }

  function clearWorldCupRoundTheme() {
    document.body.removeAttribute('data-wc-round');
    const vsBadge = document.getElementById('vs-badge');
    if (vsBadge) vsBadge.textContent = 'VS';
    hideRoundBanner();
  }

  function hideRoundBanner() {
    if (state.roundBannerTimer) {
      clearTimeout(state.roundBannerTimer);
      state.roundBannerTimer = null;
    }
    const banner = document.getElementById('round-banner');
    if (banner) banner.classList.add('hidden');
  }

  function showRoundBanner(roundSize) {
    const metaMap = {
      32: {
        kicker: 'ROUND OF 32',
        title: '🫧 32강 시작!',
        sub: '최애곡을 향한 첫 번째 향기가 시작됩니다',
        isFinal: false,
      },
      16: {
        kicker: 'ROUND OF 16',
        title: '✨ 16강 돌입!',
        sub: '이제부터 슬슬 고민이 깊어집니다…',
        isFinal: false,
      },
      8: {
        kicker: 'QUARTERFINALS',
        title: '💖 8강 진출!',
        sub: '명곡들만 살아남은 치열한 대결!',
        isFinal: false,
      },
      4: {
        kicker: 'SEMIFINALS',
        title: '🌟 4강 준결승!',
        sub: '대망의 결승전까지 단 한 걸음!',
        isFinal: false,
      },
      2: {
        kicker: 'GRAND FINAL',
        title: '👑 대망의 결승전!',
        sub: '당신의 비공식 ~단이 지금 결정됩니다!',
        isFinal: true,
      },
    };

    const meta = metaMap[roundSize];
    const banner = document.getElementById('round-banner');
    const card = document.getElementById('round-banner-card');
    if (!meta || !banner || !card) return;

    hideRoundBanner();
    document.getElementById('round-banner-kicker').textContent = meta.kicker;
    document.getElementById('round-banner-title').textContent = meta.title;
    document.getElementById('round-banner-sub').textContent = meta.sub;
    card.classList.toggle('is-final', meta.isFinal);
    banner.classList.remove('hidden');

    state.roundBannerTimer = setTimeout(() => {
      hideRoundBanner();
    }, meta.isFinal ? 1550 : 1150);
  }

  function applyWorldCupRoundTheme(roundSize, shouldAnnounce) {
    document.body.setAttribute('data-wc-round', String(roundSize));
    const vsBadge = document.getElementById('vs-badge');
    if (vsBadge) {
      vsBadge.innerHTML =
        roundSize === 2
          ? '<span class="final-crown">👑</span><span>FINAL</span>'
          : 'VS';
    }
    if (shouldAnnounce && state.lastAnnouncedRoundSize !== roundSize) {
      state.lastAnnouncedRoundSize = roundSize;
      showRoundBanner(roundSize);
    }
  }

  function switchView(nextView) {
    window.highlightPlayer.stop();
    if (nextView !== 'battle') {
      clearWorldCupRoundTheme();
      state.lastAnnouncedRoundSize = null;
    }
    state.view = nextView;

    const views = {
      home: document.getElementById('view-home'),
      battle: document.getElementById('view-battle'),
      result: document.getElementById('view-result'),
      shared: document.getElementById('view-shared-rank'),
    };

    Object.entries(views).forEach(([key, el]) => {
      if (!el) return;
      el.classList.toggle('hidden', key !== nextView);
      el.classList.toggle('active', key === nextView);
    });

    if (
      nextView !== 'shared' &&
      window.location.search &&
      (window.location.search.includes('top=') || window.location.search.includes('wc='))
    ) {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch (err) {
        // ignore history restrictions
      }
    }

    const headerHomeBtn = document.getElementById('btn-header-home');
    if (headerHomeBtn) {
      headerHomeBtn.classList.toggle('hidden', nextView === 'home');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderMiniStreamLinks(song) {
    const melonUrl = window.SongLinks.getMelonUrl(song);
    const spotifyUrl = window.SongLinks.getSpotifyUrl(song);
    return `
      <div class="mini-stream-group">
        <a
          class="mini-stream-btn mini-melon"
          href="${escapeHtml(melonUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          title="${escapeHtml(song.title)} 멜론에서 듣기"
          aria-label="${escapeHtml(song.title)} 멜론에서 듣기"
        >M</a>
        <a
          class="mini-stream-btn mini-spotify"
          href="${escapeHtml(spotifyUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          title="${escapeHtml(song.title)} 스포티파이에서 듣기"
          aria-label="${escapeHtml(song.title)} 스포티파이에서 듣기"
        >S</a>
      </div>
    `;
  }

  function renderAlbumBadge(song) {
    const theme = window.SongLinks.getAlbumTheme(song.album);
    return `
      <span
        class="album-badge"
        style="--badge-bg:${theme.badgeBg};--badge-border:${theme.badgeBorder};--badge-text:${theme.badgeText};"
      >
        <span class="album-dot" style="--dot-color:${theme.primary};"></span>
        <span>${escapeHtml(theme.shortLabel)}</span>
      </span>
    `;
  }

  function renderDeltaBadge(delta) {
    if (delta === null || delta === undefined) {
      return `<span class="delta-pill delta-same" title="전체 순위 비교 불가">-</span>`;
    }
    if (delta > 0) {
      return `<span class="delta-pill delta-up" title="전체 평균 순위보다 ${delta}단계 높게 평가">▲${delta}</span>`;
    }
    if (delta < 0) {
      return `<span class="delta-pill delta-down" title="전체 평균 순위보다 ${Math.abs(delta)}단계 낮게 평가">▼${Math.abs(delta)}</span>`;
    }
    return `<span class="delta-pill delta-same" title="전체 평균 순위와 동일">-</span>`;
  }

  // ==================== Home View Logic ====================
  function updatePoolUi() {
    const albumSongs = window.SONGS.filter((s) => s.category === 'album');
    const ostSongs = window.SONGS.filter((s) => s.category === 'ost');
    const activeSongs = getFilteredSongs();

    const ostCountLabel = document.getElementById('ost-count-label');
    const summaryEl = document.getElementById('pool-summary-text');
    const poolPill = document.getElementById('active-pool-pill');
    const bracket32Note = document.getElementById('bracket-32-note');

    if (ostCountLabel) ostCountLabel.textContent = String(ostSongs.length);

    if (summaryEl) {
      summaryEl.textContent = state.includeOst
        ? `정규 앨범·싱글 ${albumSongs.length}곡 + OST·컬래버·피처링 ${ostSongs.length}곡 전체 포함`
        : `정규 앨범 · 싱글 수록곡 ${albumSongs.length}곡만 참여 (OST·컬래버·피처링 제외)`;
    }

    if (poolPill) {
      poolPill.textContent = `현재 참여 곡: ${activeSongs.length}곡`;
    }

    if (bracket32Note) {
      if (activeSongs.length > 32) {
        bracket32Note.textContent = `랜덤 32곡 · 31매치`;
      } else {
        const byeCount = Math.max(0, 32 - activeSongs.length);
        bracket32Note.textContent =
          byeCount > 0
            ? `전체 ${activeSongs.length}곡 · ${byeCount}곡 부전승`
            : `전체 ${activeSongs.length}곡 · 31매치`;
      }
    }

    renderTracklistDrawer(activeSongs);
  }

  function renderTracklistDrawer(songs) {
    const drawer = document.getElementById('tracklist-drawer');
    if (!drawer) return;

    const groups = new Map();
    songs.forEach((song) => {
      if (!groups.has(song.album)) groups.set(song.album, []);
      groups.get(song.album).push(song);
    });

    const html = Array.from(groups.entries())
      .map(([albumName, albumSongs]) => {
        const theme = window.SongLinks.getAlbumTheme(albumName);
        const chips = albumSongs
          .map((s) => `<span class="drawer-track-chip">${escapeHtml(s.title)}</span>`)
          .join('');
        return `
          <div class="drawer-album-group">
            <div class="drawer-album-head">
              <span class="album-dot" style="--dot-color:${theme.primary};"></span>
              <span>${escapeHtml(theme.shortLabel)} (${albumSongs.length}곡)</span>
              <span class="drawer-album-scent">· ${escapeHtml(theme.scent)} (${escapeHtml(theme.scentKo)})</span>
            </div>
            <div class="drawer-tracks">${chips}</div>
          </div>
        `;
      })
      .join('');

    drawer.innerHTML = html;
  }

  function updateLiveStatusBadge(isLive) {
    const badge = document.getElementById('stats-mode-badge');
    if (!badge) return;
    if (isLive) {
      badge.textContent = '실시간 Firestore 집계';
      badge.classList.add('live');
    } else {
      badge.textContent = '로컬 데모 집계';
      badge.classList.remove('live');
    }
  }

  // ==================== Battle View Logic ====================
  async function startSorter() {
    const startBtn = document.getElementById('btn-start-sorter');
    if (startBtn && startBtn.disabled) return;
    if (startBtn) startBtn.disabled = true;

    try {
      const pool = getFilteredSongs();
      // DB 전체 순위로 사전 정렬(네트워크 지연 시 최대 2.5초 후 기본 순위로 즉시 시작)
      const fallbackOrder = pool
        .slice()
        .sort((a, b) => (Number(a.mockSorterAvgRank) || 20) - (Number(b.mockSorterAvgRank) || 20));

      const orderedPool = await Promise.race([
        window.statsService.getPreSortedSongsForSorter(pool),
        new Promise((resolve) => setTimeout(() => resolve(fallbackOrder), 2500)),
      ]);

      state.activeMode = 'sorter';
      state.sorterEngine = new window.SongSorterEngine(orderedPool);
      state.worldcupEngine = null;
      state.isTransitioning = false;
      state.lastAnnouncedRoundSize = null;
      clearWorldCupRoundTheme();

      switchView('battle');
      renderCurrentBattle();
    } finally {
      if (startBtn) startBtn.disabled = false;
    }
  }

  function startWorldCup() {
    const pool = getFilteredSongs();
    state.activeMode = 'worldcup';
    state.worldcupEngine = new window.WorldCupEngine(pool, state.worldcupBracket);
    state.sorterEngine = null;
    state.isTransitioning = false;
    state.lastAnnouncedRoundSize = null;

    switchView('battle');
    renderCurrentBattle(true);
  }

  function buildBattleCardHtml(song, side) {
    const theme = window.SongLinks.getAlbumTheme(song.album);
    const melonUrl = window.SongLinks.getMelonUrl(song);
    const spotifyUrl = window.SongLinks.getSpotifyUrl(song);
    const youtubeUrl = window.SongLinks.getYoutubeUrl(song);
    const coverUrl = window.SongLinks.getCoverUrl(song);
    const isFallback = window.highlightPlayer.isFallback(song);

    const previewControlHtml = isFallback
      ? `
        <a
          class="card-action-btn btn-preview yt-fallback"
          data-action="yt-fallback"
          data-song-id="${escapeHtml(song.id)}"
          href="${escapeHtml(youtubeUrl)}"
          target="_blank"
          rel="noopener noreferrer"
        >▶ 유튜브에서 듣기 ↗</a>
      `
      : `
        <button
          type="button"
          class="card-action-btn btn-preview"
          data-action="preview"
          data-song-id="${escapeHtml(song.id)}"
        >▶ 하이라이트</button>
      `;

    return `
      <div
        class="song-choice-card"
        role="button"
        tabindex="0"
        data-side="${side}"
        data-song-id="${escapeHtml(song.id)}"
        style="--card-grad:${theme.cardGrad};--card-primary:${theme.primary};--card-border:${theme.badgeBorder};--card-glow:${theme.glow};"
      >
        <div class="card-top-badges">
          ${renderAlbumBadge(song)}
          <span class="scent-pill">${escapeHtml(theme.scent)}</span>
        </div>

        <div class="card-center-body">
          <div class="battle-cover-wrap">
            <img
              class="battle-cover-img"
              src="${escapeHtml(coverUrl)}"
              alt="${escapeHtml(song.title)} 앨범 커버"
              loading="eager"
              onerror="this.onerror=null;this.src='watermark.png';"
            />
          </div>
          <div class="card-title-group">
            <span class="song-tag-chip">${escapeHtml(song.tag || 'Track')}</span>
            <h3 class="song-card-title">${escapeHtml(song.title)}</h3>
            <div class="song-card-meta">${escapeHtml(song.album)} · ${escapeHtml(song.releaseYear)}</div>
            <div class="eq-bars" data-eq-song-id="${escapeHtml(song.id)}" aria-hidden="true">
              <span></span><span></span><span></span><span></span>
            </div>
          </div>
        </div>

        <div class="card-action-bar">
          ${previewControlHtml}
          <a
            class="card-action-btn btn-melon"
            data-action="melon"
            href="${escapeHtml(melonUrl)}"
            target="_blank"
            rel="noopener noreferrer"
          >멜론 ↗</a>
          <a
            class="card-action-btn btn-spotify"
            data-action="spotify"
            href="${escapeHtml(spotifyUrl)}"
            target="_blank"
            rel="noopener noreferrer"
          >스포티파이 ↗</a>
        </div>
      </div>
    `;
  }

  function renderCurrentBattle(allowRoundBanner = true) {
    window.highlightPlayer.stop();

    const modeBadge = document.getElementById('battle-mode-badge');
    const roundLabel = document.getElementById('battle-round-label');
    const pctEl = document.getElementById('battle-progress-pct');
    const fillEl = document.getElementById('battle-progress-fill');
    const barWrap = document.getElementById('battle-progress-bar-wrap');
    const helperText = document.getElementById('battle-helper-text');
    const undoBtn = document.getElementById('btn-battle-undo');
    const leftSlot = document.getElementById('battle-card-left');
    const rightSlot = document.getElementById('battle-card-right');

    let match = null;
    let canUndo = false;

    if (state.activeMode === 'sorter') {
      clearWorldCupRoundTheme();
      match = state.sorterEngine.getCurrentMatch();
      canUndo = state.sorterEngine.canUndo();
      if (!match) {
        finishSorter();
        return;
      }

      modeBadge.textContent = '최애곡 랭킹 만들기';
      modeBadge.classList.remove('badge-alt');
      roundLabel.textContent = `갤로핑 비교 #${match.battleNumber}`;
      helperText.textContent = '더 마음에 드는 곡의 카드를 눌러 선택하세요';
    } else {
      match = state.worldcupEngine.getCurrentMatch();
      canUndo = state.worldcupEngine.canUndo();
      if (!match) {
        finishWorldCup();
        return;
      }

      applyWorldCupRoundTheme(match.roundSize, allowRoundBanner);

      modeBadge.textContent =
        match.roundSize === 2
          ? `👑 GRAND FINAL · 결승전`
          : `최애곡 월드컵 · ${state.worldcupEngine.bracketSize}강`;
      modeBadge.classList.add('badge-alt');
      const byeSuffix = match.byeCount > 0 ? ` (부전승 ${match.byeCount}곡 대기)` : '';
      roundLabel.textContent =
        match.roundSize === 2
          ? `결승전 · 최후의 1:1 매치`
          : `${match.roundLabel} · ${match.matchNumber} / ${match.roundTotalMatches}${byeSuffix}`;
      helperText.textContent =
        match.roundSize === 2
          ? '👑 대망의 결승전! 당신의 비공식 ~단을 결정하세요'
          : '다음 라운드에 진출할 곡을 선택하세요';
    }

    const pct = match.progress;
    pctEl.textContent = `${pct}%`;
    fillEl.style.width = `${pct}%`;
    barWrap.setAttribute('aria-valuenow', String(pct));
    undoBtn.disabled = !canUndo;

    leftSlot.innerHTML = buildBattleCardHtml(match.left, 'left');
    rightSlot.innerHTML = buildBattleCardHtml(match.right, 'right');

    bindBattleCardEvents(leftSlot, match.left, -1);
    bindBattleCardEvents(rightSlot, match.right, 1);

    // 대결 중인 두 곡의 앨범 컬러로 배경 향기 미스트 은은하게 전환
    const leftTheme = window.SongLinks.getAlbumTheme(match.left.album);
    const rightTheme = window.SongLinks.getAlbumTheme(match.right.album);
    updateAmbientOrbs(leftTheme.primary, rightTheme.primary);
  }

  function bindBattleCardEvents(slotEl, song, choiceValue) {
    const card = slotEl.querySelector('.song-choice-card');
    if (!card) return;

    // 카드 전체 클릭 -> 곡 선택
    card.addEventListener('click', () => {
      handleBattleChoice(choiceValue, card);
    });

    card.addEventListener('keydown', (event) => {
      if (event.target && event.target.closest('.card-action-btn')) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleBattleChoice(choiceValue, card);
      }
    });

    // 중요: 하단 3개 액션 버튼(하이라이트 / 멜론 / 스포티파이) 모두 event.stopPropagation() 처리!
    const actionButtons = card.querySelectorAll('.card-action-btn');
    actionButtons.forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();

        const action = btn.getAttribute('data-action');
        if (action === 'preview') {
          event.preventDefault();
          const result = window.highlightPlayer.toggle(song);
          if (result === 'fallback') {
            replacePreviewWithYoutubeLink(btn, song);
            showToast('유튜브에서 듣기 링크로 전환되었습니다. 버튼을 다시 눌러 유튜브에서 들어보세요.');
          }
        }
        // melon, spotify, yt-fallback 링크는 stopPropagation 후 새 탭(target="_blank")으로 정상 이동
      });
    });
  }

  function replacePreviewWithYoutubeLink(btnEl, song) {
    const youtubeUrl = window.SongLinks.getYoutubeUrl(song);
    const link = document.createElement('a');
    link.className = 'card-action-btn btn-preview yt-fallback';
    link.setAttribute('data-action', 'yt-fallback');
    link.setAttribute('data-song-id', song.id);
    link.href = youtubeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '▶ 유튜브에서 듣기 ↗';
    link.addEventListener('click', (event) => {
      event.stopPropagation();
    });
    if (btnEl.parentNode) {
      btnEl.parentNode.replaceChild(link, btnEl);
    }
  }

  function handleBattleChoice(choiceValue, cardEl) {
    if (state.isTransitioning) return;
    state.isTransitioning = true;

    // 카드 선택 시 재생 중인 하이라이트 즉시 정지
    window.highlightPlayer.stop();

    if (cardEl) {
      cardEl.classList.add('picked');
    }

    setTimeout(() => {
      if (state.activeMode === 'sorter') {
        state.sorterEngine.choose(choiceValue);
      } else if (state.activeMode === 'worldcup') {
        state.worldcupEngine.choose(choiceValue);
      }
      state.isTransitioning = false;
      renderCurrentBattle();
    }, 150);
  }

  function handleBattleUndo() {
    if (state.isTransitioning) return;
    window.highlightPlayer.stop();

    const ok =
      state.activeMode === 'sorter'
        ? state.sorterEngine && state.sorterEngine.undo()
        : state.worldcupEngine && state.worldcupEngine.undo();

    if (ok) {
      if (state.activeMode === 'worldcup' && state.worldcupEngine) {
        const cur = state.worldcupEngine.getCurrentMatch();
        state.lastAnnouncedRoundSize = cur ? cur.roundSize : null;
      }
      renderCurrentBattle(false);
      showToast('이전 선택으로 되돌렸습니다.');
    }
  }

  // ==================== Player UI Sync ====================
  function syncPlayerUi(evt) {
    // 모든 preview 버튼과 eq-bars 초기화
    document.querySelectorAll('.btn-preview[data-action="preview"]').forEach((btn) => {
      const songId = btn.getAttribute('data-song-id');
      if (evt.type === 'fallback' && songId === evt.songId) {
        const song = window.SONGS.find((s) => s.id === songId);
        if (song) replacePreviewWithYoutubeLink(btn, song);
        return;
      }

      if ((evt.type === 'playing' || evt.type === 'tick' || evt.type === 'loading') && songId === evt.songId) {
        btn.classList.add('playing');
        btn.textContent =
          evt.type === 'loading' ? '⏳ 로딩 중...' : `⏸ 정지 (${evt.remainingSec}s)`;
      } else {
        btn.classList.remove('playing');
        btn.textContent = '▶ 하이라이트';
      }
    });

    document.querySelectorAll('.eq-bars').forEach((eq) => {
      const songId = eq.getAttribute('data-eq-song-id');
      const isActive = (evt.type === 'playing' || evt.type === 'tick') && songId === evt.songId;
      eq.classList.toggle('active', isActive);
    });
  }

  // ==================== Result View Logic ====================
  function setSorterResultSubView(subView) {
    // subView: 'personal' | 'global'
    const personalSection = document.getElementById('personal-result-section');
    const sharePanel = document.querySelector('#view-result .share-panel');
    const ctaWrap = document.getElementById('sorter-global-cta-wrap');
    const globalSection = document.getElementById('global-result-section');
    const backBar = document.getElementById('global-back-bar');

    const isGlobal = subView === 'global';
    if (personalSection) personalSection.classList.toggle('hidden', isGlobal);
    if (sharePanel) sharePanel.classList.toggle('hidden', isGlobal);
    if (ctaWrap) ctaWrap.classList.toggle('hidden', isGlobal);
    if (globalSection) globalSection.classList.toggle('hidden', !isGlobal);
    if (backBar) backBar.classList.toggle('hidden', !isGlobal);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function finishSorter() {
    const rankedList = state.sorterEngine.getRankedResults();
    const topSong = rankedList[0].song;
    const pool = getFilteredSongs();

    state.lastResult = {
      mode: 'sorter',
      topSong,
      rankedList,
      worldcup: null,
      pool,
    };

    switchView('result');
    const resultView = document.getElementById('view-result');
    const heroCard = document.getElementById('result-hero-card');
    const downloadBtn = document.getElementById('btn-download-png');

    // 최애곡 랭킹 만들기: 1위 단독 히어로 카드 숨기고 순수 랭킹 화면으로 시작
    if (resultView) resultView.classList.add('result-mode-sorter');
    if (heroCard) {
      heroCard.innerHTML = '';
      heroCard.classList.add('hidden');
    }
    if (downloadBtn) {
      downloadBtn.innerHTML = `<span>결과 이미지(PNG) 저장</span>`;
    }

    // 배경 미스트는 1위 곡 앨범 톤으로 은은하게 세팅
    const topTheme = window.SongLinks.getAlbumTheme(topSong.album);
    updateAmbientOrbs(topTheme.primary, topTheme.secondary);

    updateDirectShareButtonUi(state.lastResult);
    const currentCtx = state.lastResult;
    setTimeout(() => {
      if (state.lastResult === currentCtx) {
        window.ShareService.prewarmResultImage(currentCtx);
      }
    }, 350);

    // 기본 화면: 내 최애곡 랭킹 + 공유 + [전체 유저 랭킹 보기] 버튼 (전체 순위는 버튼 클릭 시 진입)
    setSorterResultSubView('personal');
    renderPersonalSorterPlaceholder(rankedList);

    const kicker = document.getElementById('global-result-kicker');
    const title = document.getElementById('global-result-title');
    const desc = document.getElementById('global-result-desc');
    const totalEl = document.getElementById('global-result-total');
    const listEl = document.getElementById('global-result-list');

    kicker.textContent = 'SORTER GLOBAL RANKING';
    title.textContent = '최애곡 랭킹 전체 유저 순위';
    desc.textContent = '전체 유저 평균 등수(오름차순)와 내 순위 등락폭(▲ 높게 평가 · ▼ 낮게 평가)을 확인해 보세요.';
    totalEl.textContent = '집계 반영 중...';
    listEl.innerHTML = `<div class="loading-placeholder">내 순위를 전체 통계에 반영하는 중...</div>`;

    await window.statsService.recordSorterResult(rankedList);
    const globalData = await window.statsService.getSorterRanking(pool);
    updateLiveStatusBadge(globalData.isLive);

    // 전체 순위 맵 생성 (songId -> globalRank)
    const globalRankMap = new Map();
    globalData.items.forEach((item) => {
      globalRankMap.set(item.song.id, item);
    });

    // 내 순위 맵 생성 (songId -> myRank)
    const myRankMap = new Map();
    rankedList.forEach((entry) => {
      myRankMap.set(entry.song.id, entry.rank);
    });

    // 내 전체 순위표에 등락폭(▲3, ▼2, -) 포함하여 최종 렌더
    renderPersonalSorterTable(rankedList, globalRankMap);

    // 줄세우기 전체 유저 랭킹 렌더 (사용자가 [전체 유저 랭킹 보기] 클릭 시 바로 노출)
    totalEl.textContent = `누적 참여 ${globalData.totalParticipants.toLocaleString()}회`;
    renderSorterGlobalList(listEl, globalData, myRankMap, globalData.items.length);
  }

  async function finishWorldCup() {
    const wcResult = state.worldcupEngine.getResult();
    const topSong = wcResult.champion;
    const pool = getFilteredSongs();

    state.lastResult = {
      mode: 'worldcup',
      topSong,
      rankedList: null,
      worldcup: wcResult,
      pool,
    };

    switchView('result');
    const resultView = document.getElementById('view-result');
    const heroCard = document.getElementById('result-hero-card');
    const sharePanel = document.querySelector('#view-result .share-panel');
    const ctaWrap = document.getElementById('sorter-global-cta-wrap');
    const globalSection = document.getElementById('global-result-section');
    const backBar = document.getElementById('global-back-bar');

    if (resultView) resultView.classList.remove('result-mode-sorter');
    if (heroCard) heroCard.classList.remove('hidden');
    if (sharePanel) sharePanel.classList.remove('hidden');
    if (ctaWrap) ctaWrap.classList.add('hidden');
    if (globalSection) globalSection.classList.remove('hidden');
    if (backBar) backBar.classList.add('hidden');

    renderResultHero(topSong, `${wcResult.bracketSize}강 최애곡 월드컵 · 비공식 소속 판정`, 'worldcup');
    updateDirectShareButtonUi(state.lastResult);
    const currentCtx = state.lastResult;
    setTimeout(() => {
      if (state.lastResult === currentCtx) {
        window.ShareService.prewarmResultImage(currentCtx);
      }
    }, 350);
    // 월드컵 결과는 1등(우승곡)만 표기하고 2등·4강 포디움 섹션은 숨김
    const personalSection = document.getElementById('personal-result-section');
    if (personalSection) {
      personalSection.innerHTML = '';
      personalSection.classList.add('hidden');
    }

    const kicker = document.getElementById('global-result-kicker');
    const title = document.getElementById('global-result-title');
    const desc = document.getElementById('global-result-desc');
    const totalEl = document.getElementById('global-result-total');
    const listEl = document.getElementById('global-result-list');

    kicker.textContent = 'WORLD CUP GLOBAL RANKING';
    title.textContent = '월드컵 전체 유저 우승 순위';
    desc.textContent = '최종 우승 횟수(champion_count) 내림차순 기준 전체 유저 우승 랭킹입니다.';
    totalEl.textContent = '집계 반영 중...';
    listEl.innerHTML = `<div class="loading-placeholder">우승 기록을 전체 통계에 반영하는 중...</div>`;

    // 월드컵은 오직 최종 우승 시 champion_count + 1만 기록
    await window.statsService.recordWorldcupChampion(wcResult.champion);
    const globalData = await window.statsService.getWorldcupRanking(pool);
    updateLiveStatusBadge(globalData.isLive);

    totalEl.textContent = `총 우승 집계 ${globalData.totalVotes.toLocaleString()}회`;
    renderWorldcupGlobalList(listEl, globalData, wcResult.champion.id, globalData.items.length);
  }

  function renderResultHero(topSong, badgeLabel, mode) {
    const hero = document.getElementById('result-hero-card');
    if (!hero) return;

    const theme = window.SongLinks.getAlbumTheme(topSong.album);
    const melonUrl = window.SongLinks.getMelonUrl(topSong);
    const spotifyUrl = window.SongLinks.getSpotifyUrl(topSong);
    const youtubeUrl = window.SongLinks.getYoutubeUrl(topSong);
    const isFallback = window.highlightPlayer.isFallback(topSong);
    const danName = window.SongLinks.getDanName(topSong);

    updateAmbientOrbs(theme.primary, theme.secondary);
    hero.style.setProperty('--hero-grad', theme.cardGrad);
    hero.style.setProperty('--hero-border', theme.badgeBorder);

    const previewBtnHtml = isFallback
      ? `
        <a
          class="card-action-btn btn-preview yt-fallback"
          data-action="yt-fallback"
          data-song-id="${escapeHtml(topSong.id)}"
          href="${escapeHtml(youtubeUrl)}"
          target="_blank"
          rel="noopener noreferrer"
        >▶ 유튜브에서 듣기 ↗</a>
      `
      : `
        <button
          type="button"
          class="card-action-btn btn-preview"
          data-action="preview"
          data-song-id="${escapeHtml(topSong.id)}"
          id="btn-hero-preview"
        >▶ 하이라이트 미리듣기</button>
      `;

    const downloadBtn = document.getElementById('btn-download-png');
    if (downloadBtn) {
      downloadBtn.innerHTML =
        mode === 'worldcup'
          ? `<span>🪪 ${escapeHtml(danName)} 단원증(PNG) 저장</span>`
          : `<span>결과 이미지(PNG) 저장</span>`;
    }

    const coverUrl = window.SongLinks.getCoverUrl(topSong);
    const titleBlockHtml =
      mode === 'worldcup'
        ? `
          <div class="result-cover-wrap">
            <img class="result-cover-img" src="${escapeHtml(coverUrl)}" alt="${escapeHtml(topSong.title)} 앨범 커버" />
          </div>
          <h2 class="result-hero-title result-dan-headline">
            당신은 <span class="result-dan-name">${escapeHtml(danName)}</span> 이네요~!
          </h2>
          <p class="result-dan-sub">비공식 단원증 발급 대상 · <strong>${escapeHtml(topSong.title)}</strong></p>
        `
        : `
          <div class="result-cover-wrap">
            <img class="result-cover-img" src="${escapeHtml(coverUrl)}" alt="${escapeHtml(topSong.title)} 앨범 커버" />
          </div>
          <h2 class="result-hero-title">${escapeHtml(topSong.title)}</h2>
        `;

    hero.innerHTML = `
      <div class="result-crown-badge">👑 ${escapeHtml(badgeLabel)}</div>
      ${titleBlockHtml}
      <div class="result-hero-meta">
        ${renderAlbumBadge(topSong)}
        <span>${escapeHtml(theme.scent)} (${escapeHtml(theme.scentKo)}) · ${escapeHtml(topSong.releaseYear)}</span>
      </div>
      <div class="hero-cta-row">
        <a class="streaming-cta cta-melon" href="${escapeHtml(melonUrl)}" target="_blank" rel="noopener noreferrer">
          <span>멜론에서 듣기 ↗</span>
        </a>
        <a class="streaming-cta cta-spotify" href="${escapeHtml(spotifyUrl)}" target="_blank" rel="noopener noreferrer">
          <span>스포티파이에서 듣기 ↗</span>
        </a>
      </div>
      <div class="hero-preview-wrap">${previewBtnHtml}</div>
    `;

    const heroPreviewBtn = hero.querySelector('#btn-hero-preview');
    if (heroPreviewBtn) {
      heroPreviewBtn.addEventListener('click', () => {
        const res = window.highlightPlayer.toggle(topSong);
        if (res === 'fallback') {
          replacePreviewWithYoutubeLink(heroPreviewBtn, topSong);
          showToast('유튜브에서 듣기 링크로 전환되었습니다. 버튼을 다시 눌러 유튜브에서 들어보세요.');
        }
      });
    }
  }

  function renderPersonalSorterPlaceholder(rankedList) {
    const section = document.getElementById('personal-result-section');
    if (!section) return;
    renderPersonalSorterTable(rankedList, new Map());
  }

  function renderPersonalSorterTable(rankedList, globalRankMap, revealAll = false) {
    const section = document.getElementById('personal-result-section');
    if (!section) return;

    const total = rankedList.length;
    const solidCount = Math.min(10, total);
    const fadeCount = total > solidCount ? Math.min(10, Math.max(5, Math.floor((total - solidCount) * 0.45))) : 0;
    const visibleLimit = revealAll ? total : Math.min(total, solidCount + fadeCount);
    const hiddenCount = Math.max(0, total - visibleLimit);

    const rowsHtml = rankedList
      .slice(0, visibleLimit)
      .map((entry, idx) => {
        const { song, rank, isTied } = entry;
        const globalInfo = globalRankMap.get(song.id);
        const delta = globalInfo ? globalInfo.globalRank - rank : null;
        const topClass = rank === 1 ? 'top-1' : rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';

        let opacityStyle = '';
        let fadingClass = '';
        if (!revealAll && idx >= solidCount && fadeCount > 0) {
          const stepIdx = idx - solidCount; // 0 .. fadeCount - 1
          const ratio = (stepIdx + 1) / (fadeCount + 0.5);
          const alpha = Math.max(0.06, Number((1 - ratio * 0.94).toFixed(2)));
          opacityStyle = `style="opacity:${alpha};"`;
          fadingClass = ' is-fading';
        }

        const coverUrl = window.SongLinks.getCoverUrl(song);

        return `
          <div class="rank-row ${rank === 1 ? 'is-highlight' : ''}${fadingClass}" ${opacityStyle}>
            <div class="rank-row-left">
              <div class="rank-num-badge ${topClass}">${rank}</div>
              <img
                class="rank-cover-img"
                src="${escapeHtml(coverUrl)}"
                alt="${escapeHtml(song.title)} 앨범 커버"
                loading="lazy"
                decoding="async"
                onerror="this.onerror=null;this.src='watermark.png';"
              />
              <div class="rank-song-info">
                <div class="rank-song-title-line">
                  <span class="rank-song-title">${escapeHtml(song.title)}</span>
                  ${isTied ? `<span class="song-tag-chip">공동</span>` : ''}
                </div>
                <div class="rank-song-sub">
                  ${renderAlbumBadge(song)}
                  ${globalInfo ? `<span>전체 ${globalInfo.avgRankText}</span>` : ''}
                </div>
              </div>
            </div>
            <div class="rank-row-right">
              ${renderDeltaBadge(delta)}
              ${renderMiniStreamLinks(song)}
            </div>
          </div>
        `;
      })
      .join('');

    const mistFooterHtml =
      total > solidCount
        ? revealAll
          ? `
            <div class="ranking-mist-banner is-revealed">
              <p class="ranking-mist-sub">전부 명곡이지만 순위를 끝까지 열어보셨습니다 🫧</p>
              <button type="button" class="text-link-btn" id="btn-toggle-full-rank">
                다시 향기 속으로 숨기기 ▴
              </button>
            </div>
          `
          : `
            <div class="ranking-mist-banner">
              <div class="ranking-mist-title">🫧 리센느 노래에 하위권은 없습니다…</div>
              <p class="ranking-mist-sub">
                다 명곡이라 여기서부터는 향기에 가려져 보이지 않습니다 ✨
                ${hiddenCount > 0 ? `<br /><span>(나머지 ${hiddenCount}곡은 향기 속으로 고이 숨겨두었습니다)</span>` : ''}
              </p>
              <button type="button" class="text-link-btn" id="btn-toggle-full-rank">
                그래도 끝까지 몰래 보기 👀
              </button>
            </div>
          `
        : '';

    section.innerHTML = `
      <div class="section-header-row">
        <div>
          <span class="section-kicker">MY RESCENE CHART</span>
          <h2 class="section-title">내 리센느 최애곡 랭킹</h2>
          <p class="section-sub">우측 등락폭은 전체 유저 평균 순위 대비 내 순위 차이입니다 (▲ 더 높게 평가 · ▼ 더 낮게 평가)</p>
        </div>
      </div>
      <div class="ranking-list-wrap ${!revealAll && total > solidCount ? 'has-fade-tail' : ''}">
        ${rowsHtml}
      </div>
      ${mistFooterHtml}
    `;

    const toggleBtn = section.querySelector('#btn-toggle-full-rank');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        renderPersonalSorterTable(rankedList, globalRankMap, !revealAll);
      });
    }
  }

  function renderWorldCupPodium(wc) {
    const section = document.getElementById('personal-result-section');
    if (!section) return;

    const semiHtml = (wc.semifinalists || [])
      .map(
        (song) => `
          <div class="podium-card">
            <div class="podium-left">
              <span class="podium-medal">🥉 4강 진출</span>
              <div class="rank-song-info">
                <div class="rank-song-title">${escapeHtml(song.title)}</div>
                <div class="rank-song-sub">${renderAlbumBadge(song)}</div>
              </div>
            </div>
            ${renderMiniStreamLinks(song)}
          </div>
        `
      )
      .join('');

    section.innerHTML = `
      <div class="section-header-row">
        <div>
          <span class="section-kicker">TOURNAMENT PODIUM</span>
          <h2 class="section-title">내 ${wc.bracketSize}강 토너먼트 TOP 4</h2>
          <p class="section-sub">우승곡 · 준우승곡 · 4강 진출곡 결과입니다.</p>
        </div>
      </div>
      <div class="podium-grid">
        <div class="podium-card podium-first">
          <div class="podium-left">
            <span class="podium-medal">👑 우승 (1위)</span>
            <div class="rank-song-info">
              <div class="rank-song-title">${escapeHtml(wc.champion.title)}</div>
              <div class="rank-song-sub">${renderAlbumBadge(wc.champion)}</div>
            </div>
          </div>
          ${renderMiniStreamLinks(wc.champion)}
        </div>

        <div class="podium-card podium-second">
          <div class="podium-left">
            <span class="podium-medal">🥈 준우승 (2위)</span>
            <div class="rank-song-info">
              <div class="rank-song-title">${escapeHtml(wc.runnerUp.title)}</div>
              <div class="rank-song-sub">${renderAlbumBadge(wc.runnerUp)}</div>
            </div>
          </div>
          ${renderMiniStreamLinks(wc.runnerUp)}
        </div>

        ${semiHtml}
      </div>
    `;
  }

  function renderWorldcupGlobalList(container, data, highlightSongId, limit) {
    const items = limit ? data.items.slice(0, limit) : data.items;
    const maxShare = items.length > 0 ? Math.max(...items.map((i) => i.winShare), 1) : 1;

    const rowsHtml = items
      .map((item) => {
        const { rank, song, championCount, winShare } = item;
        const topClass = rank === 1 ? 'top-1' : rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';
        const isMine = highlightSongId && song.id === highlightSongId;
        const barPct = Math.min(100, Math.round((winShare / maxShare) * 100));
        const coverUrl = window.SongLinks.getCoverUrl(song);

        return `
          <div class="rank-row ${isMine ? 'is-highlight' : ''}">
            <div class="rank-row-left">
              <div class="rank-num-badge ${topClass}">${rank}</div>
              <img
                class="rank-cover-img"
                src="${escapeHtml(coverUrl)}"
                alt="${escapeHtml(song.title)} 앨범 커버"
                loading="lazy"
                decoding="async"
                onerror="this.onerror=null;this.src='watermark.png';"
              />
              <div class="rank-song-info">
                <div class="rank-song-title-line">
                  <span class="rank-song-title">${escapeHtml(song.title)}</span>
                  ${isMine ? `<span class="song-tag-chip">내 우승곡</span>` : ''}
                </div>
                <div class="rank-song-sub">${renderAlbumBadge(song)}</div>
              </div>
            </div>
            <div class="rank-row-right">
              <div class="stat-metric-col">
                <div class="stat-main-val">${championCount.toLocaleString()}회 우승</div>
                <div class="stat-sub-val">점유율 ${winShare.toFixed(1)}%</div>
                <div class="share-mini-bar"><div class="share-mini-fill" style="width:${barPct}%"></div></div>
              </div>
              ${renderMiniStreamLinks(song)}
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = rowsHtml;
  }

  function renderSorterGlobalList(container, data, myRankMap, limit) {
    const items = limit ? data.items.slice(0, limit) : data.items;

    const rowsHtml = items
      .map((item) => {
        const { globalRank, song, avgRankText } = item;
        const topClass =
          globalRank === 1 ? 'top-1' : globalRank === 2 ? 'top-2' : globalRank === 3 ? 'top-3' : '';
        const myRank = myRankMap ? myRankMap.get(song.id) : null;
        const delta = myRank ? globalRank - myRank : null;
        const isTopMine = myRank === 1;
        const coverUrl = window.SongLinks.getCoverUrl(song);

        return `
          <div class="rank-row ${isTopMine ? 'is-highlight' : ''}">
            <div class="rank-row-left">
              <div class="rank-num-badge ${topClass}">${globalRank}</div>
              <img
                class="rank-cover-img"
                src="${escapeHtml(coverUrl)}"
                alt="${escapeHtml(song.title)} 앨범 커버"
                loading="lazy"
                decoding="async"
                onerror="this.onerror=null;this.src='watermark.png';"
              />
              <div class="rank-song-info">
                <div class="rank-song-title-line">
                  <span class="rank-song-title">${escapeHtml(song.title)}</span>
                  ${isTopMine ? `<span class="song-tag-chip">내 1위</span>` : ''}
                </div>
                <div class="rank-song-sub">
                  ${renderAlbumBadge(song)}
                  ${myRank ? `<span>내 순위 ${myRank}위</span>` : ''}
                </div>
              </div>
            </div>
            <div class="rank-row-right">
              <div class="stat-metric-col">
                <div class="stat-main-val">${escapeHtml(avgRankText)}</div>
                ${myRank ? `<div class="stat-sub-val">전체 #${globalRank}</div>` : ''}
              </div>
              ${myRank ? renderDeltaBadge(delta) : ''}
              ${renderMiniStreamLinks(song)}
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = rowsHtml;
  }

  // ==================== Event Bindings & Bootstrap ====================
  function bindEvents() {
    // Footer DM 링크 설정 반영
    const dmLink = document.getElementById('footer-dm-link');
    if (dmLink && window.APP_CONFIG && window.APP_CONFIG.creatorXDmUrl) {
      dmLink.href = window.APP_CONFIG.creatorXDmUrl;
    }

    // 홈으로 버튼 (연핑크 + 연보라 파스텔 톤으로 복원)
    const goHome = () => {
      updateAmbientOrbs('#ff9eda', '#cab4ff');
      switchView('home');
    };
    document.getElementById('btn-brand-home').addEventListener('click', goHome);
    document.getElementById('btn-header-home').addEventListener('click', goHome);

    // OST 포함 토글
    const ostToggle = document.getElementById('toggle-include-ost');
    ostToggle.addEventListener('change', (e) => {
      state.includeOst = Boolean(e.target.checked);
      updatePoolUi();
    });

    // 수록곡 미리보기 토글
    const tracklistBtn = document.getElementById('btn-toggle-tracklist');
    const drawer = document.getElementById('tracklist-drawer');
    tracklistBtn.addEventListener('click', () => {
      const isHidden = drawer.classList.toggle('hidden');
      tracklistBtn.setAttribute('aria-expanded', String(!isHidden));
      tracklistBtn.textContent = isHidden ? '수록곡 목록 보기 ▾' : '수록곡 목록 접기 ▴';
    });

    // 16강 / 32강 선택
    document.querySelectorAll('.bracket-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const bracket = Number(pill.getAttribute('data-bracket')) === 32 ? 32 : 16;
        state.worldcupBracket = bracket;
        document.querySelectorAll('.bracket-pill').forEach((p) => {
          const active = Number(p.getAttribute('data-bracket')) === bracket;
          p.classList.toggle('active', active);
          p.setAttribute('aria-pressed', String(active));
        });
      });
    });

    // 모드 시작 버튼
    document.getElementById('btn-start-sorter').addEventListener('click', startSorter);
    document.getElementById('btn-start-worldcup').addEventListener('click', startWorldCup);

    // 대결 화면 되돌리기 (무승부 없음)
    document.getElementById('btn-battle-undo').addEventListener('click', handleBattleUndo);

    // 데스크톱 키보드 단축키
    document.addEventListener('keydown', (event) => {
      if (state.view !== 'battle') return;
      if (event.target && ['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const card = document.querySelector('#battle-card-left .song-choice-card');
        handleBattleChoice(-1, card);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        const card = document.querySelector('#battle-card-right .song-choice-card');
        handleBattleChoice(1, card);
      } else if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        handleBattleUndo();
      }
    });

    // 공유 버튼들
    document.getElementById('btn-share-x').addEventListener('click', () => {
      if (!state.lastResult) return;
      window.ShareService.shareToX(state.lastResult, showToast);
    });

    document.getElementById('btn-share-kakao').addEventListener('click', () => {
      if (!state.lastResult) return;
      window.ShareService.shareToKakao(state.lastResult, showToast);
    });

    document.getElementById('btn-share-link').addEventListener('click', () => {
      if (!state.lastResult) return;
      window.ShareService.shareByLink(state.lastResult, showToast);
    });

    const directShareBtn = document.getElementById('btn-share-image-direct');
    if (directShareBtn) {
      directShareBtn.addEventListener('click', async () => {
        if (!state.lastResult || directShareBtn.disabled) return;
        const labelEl = document.getElementById('share-direct-label');
        const prevText = labelEl ? labelEl.textContent : '';
        directShareBtn.disabled = true;
        if (labelEl) labelEl.textContent = '✨ 결과 이미지 준비 중...';
        try {
          await window.ShareService.shareResultImageDirectly(state.lastResult, showToast);
        } finally {
          directShareBtn.disabled = false;
          if (labelEl && prevText) labelEl.textContent = prevText;
        }
      });
    }

    document.getElementById('btn-download-png').addEventListener('click', async () => {
      if (!state.lastResult) return;
      try {
        await window.ShareService.saveResultImage(state.lastResult);
        showToast('결과 이미지(PNG)가 저장되었습니다!');
      } catch (err) {
        console.error(err);
        showToast('이미지 생성 중 오류가 발생했습니다.');
      }
    });

    // 최애곡 랭킹 만들기: 내 랭킹 <-> 전체 유저 랭킹 화면 전환
    const openGlobalBtn = document.getElementById('btn-open-global-ranking');
    if (openGlobalBtn) {
      openGlobalBtn.addEventListener('click', () => {
        setSorterResultSubView('global');
      });
    }
    const backPersonalBtn = document.getElementById('btn-back-to-personal');
    if (backPersonalBtn) {
      backPersonalBtn.addEventListener('click', () => {
        setSorterResultSubView('personal');
      });
    }

    // 다시하기 / 다른 모드 해보기
    document.getElementById('btn-retry-same').addEventListener('click', () => {
      if (state.activeMode === 'sorter') startSorter();
      else startWorldCup();
    });

    document.getElementById('btn-switch-mode').addEventListener('click', () => {
      if (state.activeMode === 'sorter') startWorldCup();
      else startSorter();
    });

    // 라운드 전환 컷인 배너 클릭 시 즉시 닫기
    const roundBanner = document.getElementById('round-banner');
    if (roundBanner) {
      roundBanner.addEventListener('click', hideRoundBanner);
    }

    // 유튜브 미니 플레이어 닫기 버튼
    const ytCloseBtn = document.getElementById('btn-yt-dock-close');
    if (ytCloseBtn) {
      ytCloseBtn.addEventListener('click', () => {
        window.highlightPlayer.stop();
      });
    }

    // 플레이어 상태 구독
    window.highlightPlayer.subscribe(syncPlayerUi);
  }

  function updateDirectShareButtonUi(resultContext) {
    const labelEl = document.getElementById('share-direct-label');
    const subEl = document.getElementById('share-direct-sub');
    if (!labelEl || !subEl || !resultContext) return;

    const isMobile = window.ShareService.isMobileTouchDevice();
    const isWorldcup = resultContext.mode === 'worldcup';
    const danName = isWorldcup ? window.SongLinks.getDanName(resultContext.topSong) : '';

    if (isMobile) {
      labelEl.textContent = isWorldcup
        ? `📤 ${danName} 단원증 이미지 바로 공유하기`
        : '📤 TOP 10 랭킹 이미지 바로 공유하기';
      subEl.textContent = '갤러리 선택 없이 X · 카톡 · 인스타로 한 번에 첨부';
    } else {
      labelEl.textContent = isWorldcup
        ? `📋 ${danName} 단원증 이미지 클립보드 복사`
        : '📋 TOP 10 랭킹 이미지 클립보드 복사';
      subEl.textContent = '파일 고를 필요 없이 X · 카톡 입력창에 바로 Ctrl/Cmd+V';
    }
  }

  function renderSharedRankView(entries) {
    const container = document.getElementById('shared-rank-container');
    if (!container || !entries || entries.length === 0) return;

    const topEntry = entries[0];
    const topSong = topEntry.song;
    const topTheme = window.SongLinks.getAlbumTheme(topSong.album);
    const topCover = window.SongLinks.getCoverUrl(topSong);
    const melonUrl = window.SongLinks.getMelonUrl(topSong);
    const spotifyUrl = window.SongLinks.getSpotifyUrl(topSong);
    const youtubeUrl = window.SongLinks.getYoutubeUrl(topSong);
    const isFallback = window.highlightPlayer.isFallback(topSong);

    updateAmbientOrbs(topTheme.primary, topTheme.secondary);

    const previewBtnHtml = isFallback
      ? `
        <a
          class="card-action-btn btn-preview yt-fallback"
          data-action="yt-fallback"
          data-song-id="${escapeHtml(topSong.id)}"
          href="${escapeHtml(youtubeUrl)}"
          target="_blank"
          rel="noopener noreferrer"
        >▶ 유튜브에서 듣기 ↗</a>
      `
      : `
        <button
          type="button"
          class="card-action-btn btn-preview"
          data-action="preview"
          data-song-id="${escapeHtml(topSong.id)}"
          id="btn-shared-top1-preview"
        >▶ 1위 곡 하이라이트 미리듣기</button>
      `;

    const restRowsHtml = entries
      .slice(1)
      .map((entry) => {
        const { rank, song } = entry;
        const topClass = rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';
        const coverUrl = window.SongLinks.getCoverUrl(song);
        return `
          <div class="rank-row">
            <div class="rank-row-left">
              <div class="rank-num-badge ${topClass}">${rank}</div>
              <img
                class="rank-cover-img"
                src="${escapeHtml(coverUrl)}"
                alt="${escapeHtml(song.title)} 앨범 커버"
                loading="lazy"
                decoding="async"
                onerror="this.onerror=null;this.src='watermark.png';"
              />
              <div class="rank-song-info">
                <div class="rank-song-title-line">
                  <span class="rank-song-title">${escapeHtml(song.title)}</span>
                </div>
                <div class="rank-song-sub">${renderAlbumBadge(song)}</div>
              </div>
            </div>
            <div class="rank-row-right">
              ${renderMiniStreamLinks(song)}
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="shared-rank-card glass-panel">
        <div class="shared-rank-header">
          <span class="hero-eyebrow">SHARED SCENT RANK · 친구가 공유한 랭킹</span>
          <h2 class="shared-rank-title">리센느 최애곡 TOP ${entries.length}</h2>
          <p class="shared-rank-sub">친구의 리센느 취향을 확인하고, 나만의 최애곡 순위표도 만들어 보세요 ✨</p>
        </div>

        <div class="shared-top1-spotlight" style="--hero-grad:${topTheme.cardGrad};--hero-border:${topTheme.badgeBorder};">
          <div class="shared-top1-badge">👑 친구의 영예의 1위</div>
          <div class="shared-top1-main">
            <img
              class="shared-top1-cover"
              src="${escapeHtml(topCover)}"
              alt="${escapeHtml(topSong.title)} 앨범 커버"
              onerror="this.onerror=null;this.src='watermark.png';"
            />
            <div class="shared-top1-info">
              <div class="shared-top1-song">${escapeHtml(topSong.title)}</div>
              <div class="shared-top1-meta">
                ${renderAlbumBadge(topSong)}
                <span>${escapeHtml(topTheme.scentKo)} · ${escapeHtml(topSong.releaseYear)}</span>
              </div>
              <div class="shared-top1-actions">
                ${previewBtnHtml}
                <a class="card-action-btn btn-melon" href="${escapeHtml(melonUrl)}" target="_blank" rel="noopener noreferrer">멜론 ↗</a>
                <a class="card-action-btn btn-spotify" href="${escapeHtml(spotifyUrl)}" target="_blank" rel="noopener noreferrer">스포티파이 ↗</a>
              </div>
            </div>
          </div>
        </div>

        ${restRowsHtml ? `<div class="ranking-list-wrap">${restRowsHtml}</div>` : ''}

        <div class="ranking-mist-banner is-revealed">
          <div class="ranking-mist-title">🫧 리센느 노래에 하위권은 없습니다…</div>
          <p class="ranking-mist-sub">11위 이하는 다 명곡이라 향기 속으로 생략되었습니다 ✨</p>
        </div>

        <div class="shared-cta-box">
          <div class="shared-cta-grid">
            <button type="button" class="primary-btn full-width" id="btn-shared-start-sorter">
              <span>🫧 나도 내 최애곡 랭킹 만들기</span>
              <span class="btn-arrow" aria-hidden="true">→</span>
            </button>
            <button type="button" class="primary-btn btn-alt full-width" id="btn-shared-start-worldcup">
              <span>🏆 최애곡 월드컵 해보기</span>
              <span class="btn-arrow" aria-hidden="true">→</span>
            </button>
          </div>
          <button type="button" class="secondary-btn full-width" id="btn-shared-go-home">
            <span>홈 화면으로 이동 (곡 필터 설정하기)</span>
          </button>
        </div>
      </div>
    `;

    const previewBtn = container.querySelector('#btn-shared-top1-preview');
    if (previewBtn) {
      previewBtn.addEventListener('click', () => {
        const res = window.highlightPlayer.toggle(topSong);
        if (res === 'fallback') {
          replacePreviewWithYoutubeLink(previewBtn, topSong);
          showToast('유튜브에서 듣기 링크로 전환되었습니다. 버튼을 다시 눌러 유튜브에서 들어보세요.');
        }
      });
    }

    const startSorterBtn = container.querySelector('#btn-shared-start-sorter');
    if (startSorterBtn) {
      startSorterBtn.addEventListener('click', () => startSorter());
    }
    const startWcBtn = container.querySelector('#btn-shared-start-worldcup');
    if (startWcBtn) {
      startWcBtn.addEventListener('click', () => startWorldCup());
    }
    const goHomeBtn = container.querySelector('#btn-shared-go-home');
    if (goHomeBtn) {
      goHomeBtn.addEventListener('click', () => {
        updateAmbientOrbs('#ff9eda', '#cab4ff');
        switchView('home');
      });
    }

    switchView('shared');
  }

  function renderSharedWorldcupView(song, bracketSize) {
    const container = document.getElementById('shared-rank-container');
    if (!container || !song) return;

    const theme = window.SongLinks.getAlbumTheme(song.album);
    const coverUrl = window.SongLinks.getCoverUrl(song);
    const danName = window.SongLinks.getDanName(song);
    const melonUrl = window.SongLinks.getMelonUrl(song);
    const spotifyUrl = window.SongLinks.getSpotifyUrl(song);
    const youtubeUrl = window.SongLinks.getYoutubeUrl(song);
    const isFallback = window.highlightPlayer.isFallback(song);

    updateAmbientOrbs(theme.primary, theme.secondary);

    const previewBtnHtml = isFallback
      ? `
        <a
          class="card-action-btn btn-preview yt-fallback"
          data-action="yt-fallback"
          data-song-id="${escapeHtml(song.id)}"
          href="${escapeHtml(youtubeUrl)}"
          target="_blank"
          rel="noopener noreferrer"
        >▶ 유튜브에서 듣기 ↗</a>
      `
      : `
        <button
          type="button"
          class="card-action-btn btn-preview"
          data-action="preview"
          data-song-id="${escapeHtml(song.id)}"
          id="btn-shared-wc-preview"
        >▶ 우승곡 하이라이트 미리듣기</button>
      `;

    container.innerHTML = `
      <div class="shared-rank-card glass-panel" style="text-align:center;">
        <div class="shared-rank-header">
          <span class="hero-eyebrow">SHARED MEMBER CARD · 친구가 발급받은 비공식 단원증</span>
        </div>

        <div class="result-cover-wrap">
          <img
            class="result-cover-img"
            src="${escapeHtml(coverUrl)}"
            alt="${escapeHtml(song.title)} 앨범 커버"
            onerror="this.onerror=null;this.src='watermark.png';"
          />
        </div>

        <h2 class="result-hero-title result-dan-headline">
          친구는 <span class="result-dan-name">${escapeHtml(danName)}</span> 이네요~! ✨
        </h2>
        <p class="result-dan-sub">
          리센느 ${escapeHtml(bracketSize)}강 최애곡 월드컵 1위 · <strong>${escapeHtml(song.title)}</strong>
        </p>

        <div class="result-hero-meta">
          ${renderAlbumBadge(song)}
          <span>${escapeHtml(theme.scent)} (${escapeHtml(theme.scentKo)}) · ${escapeHtml(song.releaseYear)}</span>
        </div>

        <div class="hero-cta-row">
          <a class="streaming-cta cta-melon" href="${escapeHtml(melonUrl)}" target="_blank" rel="noopener noreferrer">
            <span>멜론에서 듣기 ↗</span>
          </a>
          <a class="streaming-cta cta-spotify" href="${escapeHtml(spotifyUrl)}" target="_blank" rel="noopener noreferrer">
            <span>스포티파이에서 듣기 ↗</span>
          </a>
        </div>

        <div class="hero-preview-wrap">${previewBtnHtml}</div>

        <div class="shared-cta-box">
          <div class="shared-cta-grid">
            <button type="button" class="primary-btn btn-alt full-width" id="btn-shared-wc-start">
              <span>🏆 나도 최애곡 월드컵 해보기</span>
              <span class="btn-arrow" aria-hidden="true">→</span>
            </button>
            <button type="button" class="primary-btn full-width" id="btn-shared-wc-sorter">
              <span>🫧 최애곡 랭킹 만들기</span>
              <span class="btn-arrow" aria-hidden="true">→</span>
            </button>
          </div>
          <button type="button" class="secondary-btn full-width" id="btn-shared-wc-home">
            <span>홈 화면으로 이동 (곡 필터 설정하기)</span>
          </button>
        </div>
      </div>
    `;

    const previewBtn = container.querySelector('#btn-shared-wc-preview');
    if (previewBtn) {
      previewBtn.addEventListener('click', () => {
        const res = window.highlightPlayer.toggle(song);
        if (res === 'fallback') {
          replacePreviewWithYoutubeLink(previewBtn, song);
          showToast('유튜브에서 듣기 링크로 전환되었습니다. 버튼을 다시 눌러 유튜브에서 들어보세요.');
        }
      });
    }

    const startWcBtn = container.querySelector('#btn-shared-wc-start');
    if (startWcBtn) startWcBtn.addEventListener('click', () => startWorldCup());
    const startSorterBtn = container.querySelector('#btn-shared-wc-sorter');
    if (startSorterBtn) startSorterBtn.addEventListener('click', () => startSorter());
    const goHomeBtn = container.querySelector('#btn-shared-wc-home');
    if (goHomeBtn) {
      goHomeBtn.addEventListener('click', () => {
        updateAmbientOrbs('#ff9eda', '#cab4ff');
        switchView('home');
      });
    }

    switchView('shared');
  }

  function checkSharedRankFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const topParam = params.get('top');
      if (topParam) {
        const entries = window.ShareService.decodeTopRanking(topParam);
        if (entries.length > 0) {
          renderSharedRankView(entries);
          return true;
        }
      }

      const wcId = params.get('wc');
      if (wcId && Array.isArray(window.SONGS)) {
        const song = window.SONGS.find((s) => s.id === wcId);
        if (song) {
          const bracket = Number(params.get('b')) === 16 ? 16 : 32;
          renderSharedWorldcupView(song, bracket);
          return true;
        }
      }
    } catch (err) {
      console.warn('공유 결과 파라미터 해석 실패:', err);
    }
    return false;
  }

  function init() {
    bindEvents();
    updatePoolUi();
    updateLiveStatusBadge(Boolean(window.statsService && window.statsService.isLiveFirebase));
    checkSharedRankFromUrl();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
