/**
 * 멀티 플랫폼 바이럴 공유 & 결과 이미지(PNG, html2canvas) 생성 모듈
 * - 결과 이미지 하단에 세련된 워터마크 (Made by X @gongmayhyup) 자동 포함
 * - X(트위터) 공유: intent/tweet으로 결과, #RESCENE #리센느, 앱 URL, 제작: @gongmayhyup 자동 입력
 * - 인스타그램 공유: PNG 즉시 저장 + @gongmayhyup 포함 추천 캡션 클립보드 복사 + 인스타 열기 안내
 * - 결과 링크 복사: 결과 문구와 링크를 클립보드에 즉시 복사 (어느 채팅방에나 붙여넣기 가능)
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

  function getCreatorHandle() {
    const cfg = getConfig();
    return (cfg.creatorXHandle && cfg.creatorXHandle.trim()) || '@계정핸들';
  }

  function getCreatorXUrl() {
    const cfg = getConfig();
    if (cfg.creatorXUrl && cfg.creatorXUrl.trim()) return cfg.creatorXUrl.trim();
    const clean = getCreatorHandle().replace(/^@/, '');
    return `https://x.com/${clean}`;
  }

  function isInAppOrMobileWebView() {
    const ua = navigator.userAgent || '';
    return /KAKAOTALK|Instagram|Twitter|FBAN|FBAV|Line|NAVER|wv/i.test(ua);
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
            img.addEventListener('error', () => {
              // 외부 커버 로드 실패 시 워터마크 엠블럼으로 안전 폴백
              if (img.getAttribute('src') !== 'watermark.png') {
                img.src = 'watermark.png';
              } else {
                done();
              }
            }, { once: true });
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

          // 1등은 왕관 + 큰 앨범 자켓 + 골드-핑크 스포트라이트 행으로 확 도드라지게 강조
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

  function buildInstagramCaption(resultContext) {
    const handle = getCreatorHandle();
    const top = resultContext.topSong;
    const siteUrl = getSiteUrl();

    if (resultContext.mode === 'worldcup') {
      const wc = resultContext.worldcup;
      const danName = window.SongLinks.getDanName(top);
      return `🪪 리센느(RESCENE) ${wc.bracketSize}강 최애곡 월드컵\n「${danName}」 비공식 단원증 발급 완료~! 🫧\n당신은 ${danName} 이네요~! (${top.title})\n\n👉 나도 해보기: ${siteUrl}\n#RESCENE #리센느 #리마인 #${danName} #리센느최애곡월드컵\n제작: X ${handle}`;
    }

    return `✨ 나의 리센느(RESCENE) 최애곡 랭킹 1위는 「${top.title}」 (${top.album}) 🫧\n당신의 최애 리센느 곡은 무엇인가요?\n\n👉 나도 해보기: ${siteUrl}\n#RESCENE #리센느 #리마인 #리센느최애곡랭킹\n제작: X ${handle}`;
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

  let lastGeneratedSharePayload = null;

  const ShareService = {
    async saveResultImage(resultContext, { showModalAlways = false, showInstagramBtn = false, modalTitle, modalDesc } = {}) {
      const dataUrl = await generateResultPng(resultContext);
      const filename = `RESCENE_${resultContext.mode}_${Date.now()}.png`;
      const pngFile = dataUrlToFile(dataUrl, filename);
      const caption = buildInstagramCaption(resultContext);
      lastGeneratedSharePayload = { file: pngFile, caption, dataUrl, filename };

      triggerDownload(dataUrl, filename);

      if (showModalAlways || isInAppOrMobileWebView()) {
        this.openImageModal(dataUrl, {
          title: modalTitle || '결과 이미지가 준비되었습니다',
          desc:
            modalDesc ||
            '자동 저장이 되지 않는 인앱 브라우저에서는 아래 이미지를 길게 눌러 앨범에 저장해 주세요.',
          showInstagramBtn,
          canNativeShare: canNativeShareFile(pngFile),
        });
      }

      return dataUrl;
    },

    async triggerNativeImageShare(showToast) {
      if (!lastGeneratedSharePayload || !lastGeneratedSharePayload.file) return false;
      const { file, caption } = lastGeneratedSharePayload;
      if (!canNativeShareFile(file)) return false;

      try {
        await navigator.share({
          files: [file],
          title: 'RESCENE(리센느) SCENT RANK',
          text: caption,
        });
        return true;
      } catch (err) {
        if (err && err.name === 'AbortError') return true;
        if (typeof showToast === 'function') {
          showToast('이미지를 길게 눌러 저장한 뒤 앱에서 첨부해 주세요.');
        }
        return false;
      }
    },

    openImageModal(dataUrl, { title, desc, showInstagramBtn = false, xIntentUrl = '', canNativeShare = false, nativeBtnLabel = '' }) {
      const modal = document.getElementById('image-modal');
      const img = document.getElementById('modal-preview-img');
      const titleEl = document.getElementById('image-modal-title');
      const descEl = document.getElementById('image-modal-desc');
      const igBtn = document.getElementById('btn-open-instagram');
      const xBtn = document.getElementById('btn-open-x');
      const nativeShareBtn = document.getElementById('btn-native-share-img');

      if (!modal || !img) return;
      img.src = dataUrl;
      if (titleEl) titleEl.textContent = title || '결과 이미지 저장';
      if (descEl) descEl.textContent = desc || '';
      if (igBtn) {
        igBtn.classList.toggle('hidden', !showInstagramBtn);
      }
      if (xBtn) {
        if (xIntentUrl) {
          xBtn.href = xIntentUrl;
          xBtn.classList.remove('hidden');
        } else {
          xBtn.classList.add('hidden');
        }
      }
      if (nativeShareBtn) {
        nativeShareBtn.classList.toggle('hidden', !canNativeShare);
        if (nativeBtnLabel) nativeShareBtn.textContent = nativeBtnLabel;
      }
      modal.classList.remove('hidden');
    },

    closeImageModal() {
      const modal = document.getElementById('image-modal');
      if (modal) modal.classList.add('hidden');
    },

    /**
     * 1) X(트위터) 공유 (이미지 함께 넘기기)
     * - 모바일(Web Share Level 2 지원): PNG 이미지 파일 + 트윗 본문/링크를 OS 공유 시트에 바로 첨부 -> X 앱 선택 시 이미지+본문 동시 입력!
     * - 데스크톱 / 미지원 웹뷰: PNG 이미지 클립보드 복사 + 자동 저장 후 x.com/intent/tweet 오픈 (열린 작성창에서 Cmd+V / Ctrl+V로 즉시 첨부!)
     */
    async shareToX(resultContext, showToast) {
      const siteUrl = getSiteUrl();
      const tweetText = `${buildShareText(resultContext)}\n${siteUrl}`;
      const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;

      try {
        const dataUrl = await generateResultPng(resultContext);
        const filename = `RESCENE_${resultContext.mode}_${Date.now()}.png`;
        const pngFile = dataUrlToFile(dataUrl, filename);
        lastGeneratedSharePayload = { file: pngFile, caption: tweetText, dataUrl, filename };

        // 모바일 등 OS 공유 시트에 PNG 파일 직접 첨부 가능 시 바로 실행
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
            // 비동기 지연(NotAllowedError) 시 모달의 1탭 이미지 공유 버튼으로 자연 폴백
            this.openImageModal(dataUrl, {
              title: 'X(트위터) 이미지 공유 준비 완료',
              desc: '아래 버튼을 눌러 X 앱으로 결과 이미지와 문구를 한 번에 보내보세요!',
              xIntentUrl: intentUrl,
              canNativeShare: true,
              nativeBtnLabel: '📤 X 앱으로 이미지+문구 바로 보내기',
            });
            return;
          }
        }

        // PC 데스크톱: PNG 이미지를 클립보드에 복사 + 파일 저장 후 X 작성창 오픈
        const imgCopied = await copyImageBlobToClipboard(pngFile);
        triggerDownload(dataUrl, filename);
        window.open(intentUrl, '_blank', 'noopener,noreferrer');

        if (typeof showToast === 'function') {
          showToast(
            imgCopied
              ? '결과 이미지가 복사 & 저장되었습니다! 열린 X 작성창에서 붙여넣기(Cmd+V / Ctrl+V) 해주세요.'
              : '결과 이미지가 저장되었습니다! 열린 X 작성창에 이미지를 첨부해 보세요.'
          );
        }
      } catch (err) {
        console.error(err);
        window.open(intentUrl, '_blank', 'noopener,noreferrer');
      }
    },

    /**
     * 2) 인스타그램 공유
     * - 모바일(iOS Safari / Android Chrome 등 Web Share Level 2 지원): PNG 이미지 파일 + 추천 캡션을 공유 시트에 바로 첨부!
     * - 데스크톱 / 파일 공유 미지원 웹뷰: PNG 즉시 저장 + 캡션 복사 + 이미지 미리보기 모달(원클릭 재공유/인스타 열기) 제공
     */
    async shareToInstagram(resultContext, showToast) {
      const caption = buildInstagramCaption(resultContext);
      const copied = await copyTextToClipboard(caption);

      try {
        const dataUrl = await generateResultPng(resultContext);
        const filename = `RESCENE_${resultContext.mode}_${Date.now()}.png`;
        const pngFile = dataUrlToFile(dataUrl, filename);
        lastGeneratedSharePayload = { file: pngFile, caption, dataUrl, filename };

        // 모바일 등 OS 공유 시트에 PNG 이미지 파일 직접 첨부가 가능한 경우 즉시 실행
        if (canNativeShareFile(pngFile)) {
          try {
            await navigator.share({
              files: [pngFile],
              title: 'RESCENE(리센느) SCENT RANK',
              text: caption,
            });
            if (typeof showToast === 'function' && copied) {
              showToast('추천 캡션도 클립보드에 복사되었습니다! 인스타에서 바로 붙여넣기 해보세요.');
            }
            return;
          } catch (shareErr) {
            if (shareErr && shareErr.name === 'AbortError') return;
          }
        }

        // 데스크톱 또는 파일 공유 미지원 환경: PNG 자동 저장 + 모달 안내
        triggerDownload(dataUrl, filename);
        this.openImageModal(dataUrl, {
          title: '인스타그램 공유 준비 완료',
          desc: copied
            ? '결과 이미지 저장과 추천 캡션 복사가 완료되었습니다! 모바일에서는 아래 버튼으로 인스타에 이미지를 바로 보내거나, 이미지를 길게 눌러 저장해 주세요.'
            : '결과 이미지가 생성되었습니다! 아래 버튼으로 이미지를 보내거나 길게 눌러 저장한 뒤 인스타그램에 공유해 보세요.',
          showInstagramBtn: true,
          canNativeShare: canNativeShareFile(pngFile),
          nativeBtnLabel: '📤 인스타 등 앱으로 이미지 바로 보내기',
        });
      } catch (err) {
        console.error(err);
      }

      if (typeof showToast === 'function') {
        showToast(
          copied
            ? '결과 이미지 저장 & 추천 캡션 복사 완료! 인스타그램에 공유해 보세요.'
            : '결과 이미지가 저장되었습니다. 인스타그램에 공유해 보세요!'
        );
      }
    },

    /**
     * 3) 결과 링크 + 문구 복사 (채팅방·SNS 어디든 붙여넣기 공유)
     */
    async shareByLink(resultContext, showToast) {
      const siteUrl = getSiteUrl();
      const sharePayload = `${buildShareText(resultContext)}\n\n👉 나도 해보기: ${siteUrl}`;
      const copied = await copyTextToClipboard(sharePayload);

      if (copied) {
        if (typeof showToast === 'function') {
          showToast('결과 문구와 링크가 복사되었습니다! 원하는 곳에 붙여넣어 공유해 보세요.');
        }
        return;
      }

      if (navigator.share) {
        try {
          await navigator.share({
            title: 'RESCENE(리센느) SCENT RANK',
            text: buildShareText(resultContext),
            url: siteUrl,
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
