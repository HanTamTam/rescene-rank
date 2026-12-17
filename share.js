/**
 * 멀티 플랫폼 바이럴 공유 & 결과 이미지(PNG, html2canvas) 생성 모듈
 * - 모달 팝업 없이 깔끔하게 즉시 동작
 * - 월드컵 공유 URL: 곡별 전용 정적 페이지(/r/{songId}.html)를 사용해 X·카톡 카드에
 *   내 1등 곡 앨범 자켓과 '당신은 ○○○단 이네요~!'가 자동 표시되며, 클릭 시 홈으로 즉시 이동
 * - X(트위터) 공유: 모바일은 OS 공유 시트에 PNG+문구 직접 첨부 / PC는 PNG 클립보드 복사+저장 후 X 작성창 오픈
 * - 카카오톡 공유: Kakao JS SDK로 1등 곡 앨범 커버 카드 + [나도 해보기], [제작자 X ↗] 전송 (오류 시 링크 복사 폴백)
 * - 결과 링크 복사: 결과 문구와 공유 링크를 클립보드에 즉시 복사
 */

(function () {
  function getConfig() {
    return window.APP_CONFIG || {};
  }

  function getSiteUrl() {
    const cfg = getConfig();
    if (cfg.siteUrl && cfg.siteUrl.trim()) return cfg.siteUrl.trim();
    try {
      const u = new URL(window.location.href);
      u.hash = '';
      u.search = '';
      return u.toString();
    } catch (err) {
      return window.location.href.split('#')[0].split('?')[0];
    }
  }

  /**
   * 랭킹 상위 10곡을 window.SONGS 인덱스 목록(?top=3,11,7,...)으로 초압축 인코딩
   */
  function encodeTopRanking(rankedList) {
    if (!Array.isArray(rankedList) || !Array.isArray(window.SONGS)) return '';
    const idxById = new Map();
    window.SONGS.forEach((s, idx) => idxById.set(s.id, idx));
    const indices = [];
    for (let i = 0; i < Math.min(10, rankedList.length); i += 1) {
      const song = rankedList[i] && rankedList[i].song;
      if (song && idxById.has(song.id)) {
        indices.push(idxById.get(song.id));
      }
    }
    return indices.join(',');
  }

  /**
   * ?top=3,11,7,... 쿼리를 [{ rank, song }, ...] 배열로 디코딩
   */
  function decodeTopRanking(topParam) {
    if (!topParam || !Array.isArray(window.SONGS)) return [];
    const seen = new Set();
    const list = [];
    String(topParam)
      .split(',')
      .slice(0, 10)
      .forEach((raw) => {
        const trimmed = raw.trim();
        if (!/^\d+$/.test(trimmed)) return;
        const idx = Number(trimmed);
        if (idx >= 0 && idx < window.SONGS.length && !seen.has(idx)) {
          seen.add(idx);
          list.push({ rank: list.length + 1, song: window.SONGS[idx] });
        }
      });
    return list;
  }

  /**
   * 공유용 링크 반환
   * - 월드컵: 곡별 단원증 OG 카드 페이지 (/r/{songId}.html) -> 1등 곡 단원증 카드 노출 + 클릭 시 홈 리다이렉트
   * - 최애곡 랭킹: 곡별 1위 랭킹 OG 카드 페이지 (/s/{songId}.html?top=...) -> 1위 카드 노출 + 클릭 시 친구 TOP 10 뷰어 오픈
   */
  function getShareUrl(resultContext) {
    const base = getSiteUrl();
    if (resultContext && resultContext.topSong) {
      const normalized = base.endsWith('/') ? base : `${base}/`;
      if (resultContext.mode === 'worldcup') {
        return `${normalized}r/${encodeURIComponent(resultContext.topSong.id)}.html`;
      }
      if (resultContext.mode === 'sorter') {
        const topParam = encodeTopRanking(resultContext.rankedList);
        const query = topParam ? `?top=${topParam}` : '';
        return `${normalized}s/${encodeURIComponent(resultContext.topSong.id)}.html${query}`;
      }
    }
    return base;
  }

  /**
   * 스마트폰(iOS / Android) 여부 엄격 판별 (macOS 데스크톱 AirDrop 팝업 차단)
   */
  function isMobileTouchDevice() {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  }

  function getCreatorHandle() {
    const cfg = getConfig();
    return (cfg.creatorXHandle && cfg.creatorXHandle.trim()) || '@gongmayhyup';
  }

  function getCreatorXUrl() {
    const cfg = getConfig();
    if (cfg.creatorXUrl && cfg.creatorXUrl.trim()) return cfg.creatorXUrl.trim();
    const clean = getCreatorHandle().replace(/^@/, '');
    return `https://x.com/${clean}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        // fallback below
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function formatToday() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}.${m}.${d}`;
  }

  async function waitForImages(container) {
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
              resolve();
              return;
            }
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener(
              'error',
              () => {
                if (img.getAttribute('src') !== 'watermark.png') {
                  img.src = 'watermark.png';
                } else {
                  done();
                }
              },
              { once: true }
            );
            setTimeout(done, 4000);
          })
      )
    );
  }

  /**
   * html2canvas용 결과 포스터 / 월드컵 단원증 DOM 렌더링 후 PNG Data URL 생성
   */
  async function generateResultPng(resultContext) {
    const root = document.getElementById('share-poster-root');
    if (!root) throw new Error('share-poster-root not found');

    const creatorHandle = getCreatorHandle();
    const topSong = resultContext.topSong;
    const theme = window.SongLinks.getAlbumTheme(topSong.album);
    const coverUrl = window.SongLinks.getCoverUrl(topSong);
    const isWorldcup = resultContext.mode === 'worldcup';

    if (isWorldcup) {
      const wc = resultContext.worldcup;
      const danName = window.SongLinks.getDanName(topSong);
      const serialCode = `NO.${new Date().getFullYear()}-${String(topSong.id || 'REMINE').slice(0, 8).toUpperCase()}`;

      root.innerHTML = `
        <div class="member-card-poster" id="export-poster-node">
          <div class="member-card-header">
            <div class="member-card-kicker">REMINE UNOFFICIAL MEMBER CARD</div>
            <div class="member-card-serial">${escapeHtml(serialCode)}</div>
          </div>

          <div class="member-card-body" style="border-color: ${theme.badgeBorder};">
            <div class="member-card-cover-box" style="border-color: ${theme.primary};">
              <img class="member-card-cover-img" src="${escapeHtml(coverUrl)}" alt="" crossorigin="anonymous" />
            </div>
            <div class="member-card-info">
              <h3 class="member-card-dan-title">${escapeHtml(danName)} 단원증</h3>
              <p class="member-card-meme-line">당신은 ${escapeHtml(danName)} 이네요~!</p>
              <div class="member-card-meta-grid">
                <div class="member-card-meta-row">
                  <span class="member-card-meta-key">최애곡</span>
                  <span class="member-card-meta-val">${escapeHtml(topSong.title)}</span>
                </div>
                <div class="member-card-meta-row">
                  <span class="member-card-meta-key">앨범·향</span>
                  <span class="member-card-meta-val">${escapeHtml(theme.shortLabel)} · ${escapeHtml(theme.scentKo)}</span>
                </div>
                <div class="member-card-meta-row">
                  <span class="member-card-meta-key">종목</span>
                  <span class="member-card-meta-val">리센느 ${wc.bracketSize}강 최애곡 월드컵 1위</span>
                </div>
                <div class="member-card-meta-row">
                  <span class="member-card-meta-key">발급일</span>
                  <span class="member-card-meta-val">${formatToday()}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="member-card-stamp-bar">
            <span>✦ 100% 비공식 · 자칭 ${escapeHtml(danName)} ✦</span>
            <span>#RESCENE #리센느</span>
          </div>

          <div class="poster-footer">
            <span>RESCENE · SCENT RANK</span>
            <span class="poster-watermark">
              <img class="poster-watermark-img" src="watermark.png" alt="" crossorigin="anonymous" />
              <span>Made by X ${escapeHtml(creatorHandle)}</span>
            </span>
          </div>
        </div>
      `;
    } else {
      const modeBadgeText = `최애곡 랭킹 만들기 (${resultContext.rankedList.length}곡)`;
      const topEntries = resultContext.rankedList.slice(0, 10);
      const listHtml = topEntries
        .map((entry, idx) => {
          const rankLabel = entry.isTied ? `공동 ${entry.rank}위` : `${entry.rank}위`;
          const rowCover = window.SongLinks.getCoverUrl(entry.song);
          const rowTheme = window.SongLinks.getAlbumTheme(entry.song.album);

          if (idx === 0) {
            return `
              <div class="poster-row is-rank-1">
                <div class="poster-row-left">
                  <span class="poster-rank-crown">👑 1위</span>
                  <img class="poster-row-cover-lg" src="${escapeHtml(rowCover)}" alt="" crossorigin="anonymous" />
                  <div class="poster-rank1-meta">
                    <span class="poster-title-lg">${escapeHtml(entry.song.title)}</span>
                    <span class="poster-album-lg">${escapeHtml(entry.song.album)} · ${escapeHtml(rowTheme.scentKo)}</span>
                  </div>
                </div>
                <span class="poster-no1-tag">MY #1</span>
              </div>
            `;
          }

          return `
            <div class="poster-row">
              <div class="poster-row-left">
                <span class="poster-rank">${escapeHtml(rankLabel)}</span>
                <img class="poster-row-cover" src="${escapeHtml(rowCover)}" alt="" crossorigin="anonymous" />
                <span class="poster-title">${escapeHtml(entry.song.title)}</span>
              </div>
              <span class="poster-album">${escapeHtml(entry.song.album)}</span>
            </div>
          `;
        })
        .join('');

      root.innerHTML = `
        <div class="export-poster" id="export-poster-node">
          <div class="poster-top">
            <div class="poster-brand">RESCENE · SCENT RANK</div>
            <div class="poster-mode-tag">${escapeHtml(modeBadgeText)}</div>
          </div>
          <div class="poster-list">${listHtml}</div>
          ${resultContext.rankedList.length > 10 ? `<div class="poster-mist-note">🫧 리센느 노래에 하위권은 없습니다… 11위 이하는 다 명곡이라 향기 속으로 생략 ✨</div>` : ''}
          <div class="poster-footer">
            <span>${formatToday()} · #RESCENE #리센느</span>
            <span class="poster-watermark">
              <img class="poster-watermark-img" src="watermark.png" alt="" crossorigin="anonymous" />
              <span>Made by X ${escapeHtml(creatorHandle)}</span>
            </span>
          </div>
        </div>
      `;
    }

    const node = document.getElementById('export-poster-node');
    if (typeof window.html2canvas !== 'function') {
      throw new Error('html2canvas 라이브러리를 불러오지 못했습니다.');
    }

    await waitForImages(node);

    const canvas = await window.html2canvas(node, {
      scale: 2,
      backgroundColor: '#f6e8f8',
      useCORS: true,
      allowTaint: false,
      logging: false,
    });

    return canvas.toDataURL('image/png');
  }

  function triggerDownload(dataUrl, filename) {
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch (err) {
      return false;
    }
  }

  function dataUrlToFile(dataUrl, filename) {
    try {
      const parts = dataUrl.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = (mimeMatch && mimeMatch[1]) || 'image/png';
      const binStr = atob(parts[1]);
      const len = binStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) {
        bytes[i] = binStr.charCodeAt(i);
      }
      return new File([bytes], filename, { type: mime });
    } catch (err) {
      return null;
    }
  }

  function canNativeShareFile(file) {
    if (!file || typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
      return false;
    }
    try {
      return navigator.canShare({ files: [file] });
    } catch (err) {
      return false;
    }
  }

  async function copyImageBlobToClipboard(file) {
    if (!file || typeof navigator === 'undefined' || !navigator.clipboard || !navigator.clipboard.write || typeof window.ClipboardItem === 'undefined') {
      return false;
    }
    try {
      const blob = new Blob([file], { type: 'image/png' });
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
      return true;
    } catch (err) {
      return false;
    }
  }

  function buildShareText(resultContext) {
    const handle = getCreatorHandle();
    const top = resultContext.topSong;

    if (resultContext.mode === 'sorter') {
      const list = resultContext.rankedList || [];
      const lines = [];
      if (list[0]) lines.push(`🥇 1위 ${list[0].song.title}`);
      if (list[1]) lines.push(`🥈 2위 ${list[1].song.title}`);
      if (list[2]) lines.push(`🥉 3위 ${list[2].song.title}`);
      const fourFive = [list[3] ? `4위 ${list[3].song.title}` : '', list[4] ? `5위 ${list[4].song.title}` : '']
        .filter(Boolean)
        .join(' · ');
      if (fourFive) lines.push(fourFive);

      return `🫧 내 리센느(RESCENE) 최애곡 랭킹 완성!\n${lines.join('\n')}\n\n#RESCENE #리센느 #리마인\n제작: ${handle}\n\n👇 내 TOP 10 전체 보기 & 나도 해보기`;
    }

    const wc = resultContext.worldcup;
    const danName = window.SongLinks.getDanName(top);
    return `🪪 리센느(RESCENE) ${wc.bracketSize}강 최애곡 월드컵\n「${danName}」 비공식 단원증 발급 완료~! ✨\n당신은 ${danName} 이네요~!\n\n#RESCENE #리센느 #리마인 #${danName}\n제작: ${handle}`;
  }

  // 결과 PNG 사전 생성 캐시 (iOS Safari 등에서 클릭 즉시 0ms로 navigator.share 제스처 유지)
  const pngCache = {
    context: null,
    dataUrl: null,
    file: null,
    filename: null,
    promise: null,
  };

  async function ensureCachedResultPng(resultContext) {
    if (pngCache.context === resultContext && pngCache.dataUrl && pngCache.file) {
      return {
        dataUrl: pngCache.dataUrl,
        file: pngCache.file,
        filename: pngCache.filename,
      };
    }

    if (pngCache.context === resultContext && pngCache.promise) {
      return pngCache.promise;
    }

    const filename = `RESCENE_${resultContext.mode}_${Date.now()}.png`;
    pngCache.context = resultContext;
    pngCache.dataUrl = null;
    pngCache.file = null;
    pngCache.filename = filename;

    pngCache.promise = generateResultPng(resultContext)
      .then((dataUrl) => {
        const file = dataUrlToFile(dataUrl, filename);
        if (pngCache.context === resultContext) {
          pngCache.dataUrl = dataUrl;
          pngCache.file = file;
          pngCache.filename = filename;
        }
        return { dataUrl, file, filename };
      })
      .catch((err) => {
        if (pngCache.context === resultContext) {
          pngCache.context = null;
          pngCache.promise = null;
        }
        throw err;
      });

    return pngCache.promise;
  }

  const ShareService = {
    encodeTopRanking,
    decodeTopRanking,
    isMobileTouchDevice,

    /**
     * 결과 화면 진입 직후 백그라운드에서 PNG 이미지를 미리 생성해 캐시
     */
    prewarmResultImage(resultContext) {
      if (!resultContext || !resultContext.topSong) return;
      ensureCachedResultPng(resultContext).catch(() => {});
    },

    async saveResultImage(resultContext) {
      const { dataUrl, filename } = await ensureCachedResultPng(resultContext);
      triggerDownload(dataUrl, filename);
      return dataUrl;
    },

    /**
     * 원탭 결과 이미지 직접 공유/복사
     * - 모바일(iOS/Android): 갤러리 선택 없이 OS 공유 시트에 PNG 이미지 파일 + 문구 + 링크를 즉시 첨부 (웹뷰 제한 시 자동 저장+복사 폴백)
     * - PC 데스크톱: AirDrop 창 없이 이미지를 클립보드에 즉시 복사 -> X·카톡 입력창에서 바로 Ctrl/Cmd+V 가능
     */
    async shareResultImageDirectly(resultContext, showToast) {
      const shareUrl = getShareUrl(resultContext);
      const shareText = buildShareText(resultContext);
      const isMobile = isMobileTouchDevice();

      // 캐시가 이미 준비되어 있으면 동기 턴에 가깝게 바로 꺼내 iOS user-activation 유지
      const cachedReady =
        pngCache.context === resultContext && pngCache.file && pngCache.dataUrl
          ? { dataUrl: pngCache.dataUrl, file: pngCache.file, filename: pngCache.filename }
          : null;

      let asset;
      try {
        asset = cachedReady || (await ensureCachedResultPng(resultContext));
      } catch (err) {
        console.error('결과 PNG 생성 실패:', err);
        if (typeof showToast === 'function') {
          showToast('결과 이미지를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }
        return false;
      }

      // 1) 모바일: OS 네이티브 파일 공유 (X / 카톡 / 인스타 스토리로 바로 전송)
      if (isMobile && canNativeShareFile(asset.file)) {
        try {
          await navigator.share({
            files: [asset.file],
            title: 'RESCENE(리센느) SCENT RANK',
            text: `${shareText}\n${shareUrl}`,
          });
          return true;
        } catch (err) {
          if (err && err.name === 'AbortError') return false;
          // 인앱 웹뷰(카톡·X 내장 브라우저 등)에서 파일 공유가 차단된 경우 저장+문구 복사 폴백
          console.warn('모바일 네이티브 파일 공유 제한, 저장+복사로 폴백:', err);
        }
      }

      // 2) PC 데스크톱: 클립보드에 PNG 이미지 바로 복사 (X·카톡에서 Ctrl/Cmd+V 한 번으로 첨부!)
      if (!isMobile) {
        const copiedImg = await copyImageBlobToClipboard(asset.file);
        if (copiedImg) {
          if (typeof showToast === 'function') {
            showToast('이미지가 클립보드에 복사되었습니다! X·카톡 입력창에서 붙여넣기(Ctrl/Cmd+V)만 하세요 ✨');
          }
          return true;
        }
      }

      // 3) 공통 폴백: 이미지 저장 + 문구/링크 클립보드 복사
      triggerDownload(asset.dataUrl, asset.filename);
      await copyTextToClipboard(`${shareText}\n${shareUrl}`);
      if (typeof showToast === 'function') {
        showToast(
          isMobile
            ? '인앱 브라우저 제한으로 이미지를 먼저 저장하고 문구를 복사했습니다! 공유할 앱에 바로 올려보세요 ✨'
            : '결과 이미지(PNG)가 저장되었고 공유 문구도 복사되었습니다! ✨'
        );
      }
      return true;
    },

    /**
     * 1) X(트위터) 공유
     * - macOS AirDrop/OS 공유 시트 팝업 없이 즉시 X 작성창(intent/tweet) 오픈!
     * - 월드컵은 /r/{songId}.html, 랭킹은 /s/{songId}.html?top=... 링크가 포함되어 전용 카드 + TOP 10 뷰어 연동
     */
    shareToX(resultContext) {
      const shareUrl = getShareUrl(resultContext);
      const tweetText = `${buildShareText(resultContext)}\n${shareUrl}`;
      const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
      window.open(intentUrl, '_blank', 'noopener,noreferrer');
    },

    /**
     * 2) 카카오톡 공유 (Kakao JS SDK — 전용 1200x630 카드 + [나도 해보기] + [결과화면 보기])
     */
    async shareToKakao(resultContext, showToast) {
      const cfg = getConfig();
      const homeUrl = getSiteUrl();
      const normalizedHome = homeUrl.endsWith('/') ? homeUrl : `${homeUrl}/`;
      const top = resultContext.topSong;
      const isWorldcup = resultContext.mode === 'worldcup';
      const danName = window.SongLinks.getDanName(top);
      const topParam = !isWorldcup ? encodeTopRanking(resultContext.rankedList) : '';
      const bracketSize = isWorldcup && resultContext.worldcup ? resultContext.worldcup.bracketSize : 32;
      const resultViewUrl = isWorldcup
        ? `${normalizedHome}?wc=${encodeURIComponent(top.id)}&b=${bracketSize}`
        : topParam
          ? `${normalizedHome}?top=${topParam}`
          : normalizedHome;

      const shareTitle = isWorldcup
        ? `🪪 당신은 「${danName}」 이네요~!`
        : `👑 내 리센느 최애곡 랭킹 1위: 「${top.title}」`;
      const shareDesc = isWorldcup
        ? `리센느 ${bracketSize}강 최애곡 월드컵 1위 「${top.title}」! 나도 비공식 단원증 발급받아 보기`
        : `TOP 5: ${resultContext.rankedList.slice(0, 5).map((r) => `${r.rank}위 ${r.song.title}`).join(' · ')} — 결과화면에서 TOP 10 확인!`;

      if (cfg.kakaoJsKey && cfg.kakaoJsKey.trim() && window.Kakao) {
        try {
          if (!window.Kakao.isInitialized()) {
            window.Kakao.init(cfg.kakaoJsKey.trim());
          }
          const cardImageUrl = isWorldcup
            ? `${normalizedHome}cards/${encodeURIComponent(top.id)}.jpg`
            : `${normalizedHome}rank-cards/${encodeURIComponent(top.id)}.jpg`;

          window.Kakao.Share.sendDefault({
            objectType: 'feed',
            content: {
              title: shareTitle,
              description: shareDesc,
              imageUrl: cardImageUrl,
              imageWidth: 1200,
              imageHeight: 630,
              link: {
                mobileWebUrl: resultViewUrl,
                webUrl: resultViewUrl,
              },
            },
            buttons: [
              {
                title: '나도 해보기',
                link: {
                  mobileWebUrl: normalizedHome,
                  webUrl: normalizedHome,
                },
              },
              {
                title: '결과화면 보기',
                link: {
                  mobileWebUrl: resultViewUrl,
                  webUrl: resultViewUrl,
                },
              },
            ],
          });
          return;
        } catch (err) {
          console.warn('Kakao SDK 공유 실패, 링크 복사로 폴백합니다:', err);
        }
      }

      // 폴백: 문구 + 링크 즉시 복사
      await this.shareByLink(resultContext, showToast);
    },

    /**
     * 3) 결과 링크 + 문구 복사
     */
    async shareByLink(resultContext, showToast) {
      const shareUrl = getShareUrl(resultContext);
      const sharePayload =
        resultContext.mode === 'sorter'
          ? `${buildShareText(resultContext)}\n${shareUrl}`
          : `${buildShareText(resultContext)}\n\n👉 나도 해보기: ${shareUrl}`;
      const copied = await copyTextToClipboard(sharePayload);

      if (copied) {
        if (typeof showToast === 'function') {
          showToast('결과 문구와 링크가 복사되었습니다! 원하는 채팅방에 붙여넣어 공유해 보세요.');
        }
        return;
      }

      if (navigator.share) {
        try {
          await navigator.share({
            title: 'RESCENE(리센느) SCENT RANK',
            text: buildShareText(resultContext),
            url: shareUrl,
          });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      if (typeof showToast === 'function') {
        showToast('브라우저에서 클립보드 복사가 제한되었습니다. 주소창 링크를 직접 공유해 주세요.');
      }
    },
  };

  window.ShareService = ShareService;
})();
