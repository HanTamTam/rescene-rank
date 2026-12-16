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
   * 공유용 링크 반환
   * - 월드컵: 곡별 OG 카드 페이지 (/r/{songId}.html) -> 1등 곡 앨범 이미지 카드 노출 + 클릭 시 홈 리다이렉트
   * - 최애곡 랭킹: 홈 화면 루트 URL
   */
  function getShareUrl(resultContext) {
    const base = getSiteUrl();
    if (resultContext && resultContext.mode === 'worldcup' && resultContext.topSong) {
      const normalized = base.endsWith('/') ? base : `${base}/`;
      return `${normalized}r/${encodeURIComponent(resultContext.topSong.id)}.html`;
    }
    return base;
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
      const top3 = resultContext.rankedList
        .slice(0, 3)
        .map((r) => `${r.rank}위 ${r.song.title}`)
        .join(' / ');
      return `🫧 내 리센느(RESCENE) 최애곡 랭킹 1위는 「${top.title}」!\nTOP 3: ${top3}\n\n#RESCENE #리센느 #리마인\n제작: ${handle}`;
    }

    const wc = resultContext.worldcup;
    const danName = window.SongLinks.getDanName(top);
    return `🪪 리센느(RESCENE) ${wc.bracketSize}강 최애곡 월드컵\n「${danName}」 비공식 단원증 발급 완료~! ✨\n당신은 ${danName} 이네요~!\n\n#RESCENE #리센느 #리마인 #${danName}\n제작: ${handle}`;
  }

  const ShareService = {
    async saveResultImage(resultContext) {
      const dataUrl = await generateResultPng(resultContext);
      const filename = `RESCENE_${resultContext.mode}_${Date.now()}.png`;
      triggerDownload(dataUrl, filename);
      return dataUrl;
    },

    /**
     * 1) X(트위터) 공유 (모달 없이 깔끔하게)
     * - 모바일: OS 공유 시트에 PNG + 트윗 문구 + 곡별 공유 링크(/r/{id}.html) 첨부
     * - PC: PNG 이미지 클립보드 복사 + 자동 저장 후 x.com/intent/tweet 바로 오픈
     */
    async shareToX(resultContext, showToast) {
      const shareUrl = getShareUrl(resultContext);
      const tweetText = `${buildShareText(resultContext)}\n${shareUrl}`;
      const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;

      try {
        const dataUrl = await generateResultPng(resultContext);
        const filename = `RESCENE_${resultContext.mode}_${Date.now()}.png`;
        const pngFile = dataUrlToFile(dataUrl, filename);

        if (canNativeShareFile(pngFile)) {
          try {
            await navigator.share({
              files: [pngFile],
              title: 'RESCENE(리센느) SCENT RANK',
              text: tweetText,
            });
            return;
          } catch (shareErr) {
            if (shareErr && shareErr.name === 'AbortError') return;
          }
        }

        const imgCopied = await copyImageBlobToClipboard(pngFile);
        triggerDownload(dataUrl, filename);
        window.open(intentUrl, '_blank', 'noopener,noreferrer');

        if (typeof showToast === 'function') {
          showToast(
            imgCopied
              ? '결과 이미지가 복사 & 저장되었습니다! 열린 X 작성창에서 Cmd+V / Ctrl+V로 붙여넣어 보세요.'
              : '결과 이미지가 저장되었습니다! 열린 X 작성창에 이미지를 첨부해 보세요.'
          );
        }
      } catch (err) {
        console.error(err);
        window.open(intentUrl, '_blank', 'noopener,noreferrer');
      }
    },

    /**
     * 2) 카카오톡 공유 (Kakao JS SDK — 1등 곡 공식 앨범 자켓 + [나도 해보기] + [제작자 X ↗])
     */
    async shareToKakao(resultContext, showToast) {
      const cfg = getConfig();
      const homeUrl = getSiteUrl();
      const creatorXUrl = getCreatorXUrl();
      const top = resultContext.topSong;
      const isWorldcup = resultContext.mode === 'worldcup';
      const danName = window.SongLinks.getDanName(top);
      const coverUrl = window.SongLinks.getCoverUrl(top);

      const shareTitle = isWorldcup
        ? `🪪 당신은 「${danName}」 이네요~!`
        : `🫧 내 리센느 최애곡 랭킹 1위: 「${top.title}」`;
      const shareDesc = isWorldcup
        ? `리센느 ${resultContext.worldcup.bracketSize}강 최애곡 월드컵 1위 「${top.title}」! 나도 비공식 단원증 발급받아 보기`
        : `TOP 3: ${resultContext.rankedList.slice(0, 3).map((r) => `${r.rank}위 ${r.song.title}`).join(' / ')}`;

      if (cfg.kakaoJsKey && cfg.kakaoJsKey.trim() && window.Kakao) {
        try {
          if (!window.Kakao.isInitialized()) {
            window.Kakao.init(cfg.kakaoJsKey.trim());
          }
          const imageUrl =
            coverUrl && coverUrl.startsWith('https://')
              ? coverUrl
              : new URL('kakao.png', homeUrl).href;

          window.Kakao.Share.sendDefault({
            objectType: 'feed',
            content: {
              title: shareTitle,
              description: shareDesc,
              imageUrl,
              link: {
                mobileWebUrl: homeUrl,
                webUrl: homeUrl,
              },
            },
            buttons: [
              {
                title: '나도 해보기',
                link: {
                  mobileWebUrl: homeUrl,
                  webUrl: homeUrl,
                },
              },
              {
                title: '제작자 X ↗',
                link: {
                  mobileWebUrl: creatorXUrl,
                  webUrl: creatorXUrl,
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
      const sharePayload = `${buildShareText(resultContext)}\n\n👉 나도 해보기: ${shareUrl}`;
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
