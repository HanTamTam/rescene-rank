/**
 * 모드별 분리형 전체 유저 순위 집계 매니저 (Firebase Firestore + Mock 폴백)
 *
 * - 월드컵 컬렉션: worldcup_stats (최종 우승 시 champion_count + 1 만 기록)
 * - 줄세우기 컬렉션: sorter_stats (완료 시 각 곡의 최종 등수 rank_sum & total_count 누적)
 * - config.js에 Firebase 키가 미설정된 경우 내장 Mock 데이터 + localStorage 누적으로 즉시 동작
 */

(function () {
  const LS_WORLDCUP_KEY = 'rescene_mock_worldcup_deltas_v1';
  const LS_SORTER_KEY = 'rescene_mock_sorter_deltas_v1';

  class StatsService {
    constructor() {
      this.db = null;
      this.isLiveFirebase = false;
      this._initFirebase();
    }

    _initFirebase() {
      const cfg = window.APP_CONFIG && window.APP_CONFIG.firebase;
      const hasKeys = Boolean(cfg && cfg.apiKey && cfg.projectId);
      if (!hasKeys || !window.firebase) {
        this.isLiveFirebase = false;
        return;
      }

      try {
        if (!window.firebase.apps || window.firebase.apps.length === 0) {
          window.firebase.initializeApp(cfg);
        }
        this.db = window.firebase.firestore();
        this.isLiveFirebase = true;
      } catch (err) {
        console.warn('Firebase 초기화 실패, Mock 모드로 전환합니다:', err);
        this.isLiveFirebase = false;
      }
    }

    _getCollectionName(mode) {
      const cols = (window.APP_CONFIG && window.APP_CONFIG.firestoreCollections) || {};
      if (mode === 'worldcup') return cols.worldcup || 'worldcup_stats';
      return cols.sorter || 'sorter_stats';
    }

    _readLocalJson(key) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : {};
      } catch (err) {
        return {};
      }
    }

    _writeLocalJson(key, data) {
      try {
        localStorage.setItem(key, JSON.stringify(data));
      } catch (err) {
        // 인앱 프라이빗 모드 등에서 localStorage 제한 시 무시
      }
    }

    /**
     * [월드컵] 최종 우승 시에만 champion_count + 1 기록
     */
    async recordWorldcupChampion(championSong) {
      if (!championSong) return;

      if (this.isLiveFirebase && this.db) {
        try {
          const colName = this._getCollectionName('worldcup');
          const docRef = this.db.collection(colName).doc(championSong.id);
          await docRef.set(
            {
              songId: championSong.id,
              title: championSong.title,
              album: championSong.album,
              champion_count: window.firebase.firestore.FieldValue.increment(1),
              updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
          return;
        } catch (err) {
          console.warn('Firestore 월드컵 저장 실패, 로컬 폴백에 기록합니다:', err);
        }
      }

      const deltas = this._readLocalJson(LS_WORLDCUP_KEY);
      deltas[championSong.id] = (Number(deltas[championSong.id]) || 0) + 1;
      this._writeLocalJson(LS_WORLDCUP_KEY, deltas);
    }

    /**
     * [줄세우기] 완료 시 모든 곡의 최종 등수(rank)를 누적 저장
     */
    async recordSorterResult(rankedEntries) {
      if (!Array.isArray(rankedEntries) || rankedEntries.length === 0) return;

      if (this.isLiveFirebase && this.db) {
        try {
          const colName = this._getCollectionName('sorter');
          const batch = this.db.batch();
          rankedEntries.forEach(({ song, rank }) => {
            const docRef = this.db.collection(colName).doc(song.id);
            batch.set(
              docRef,
              {
                songId: song.id,
                title: song.title,
                album: song.album,
                rank_sum: window.firebase.firestore.FieldValue.increment(rank),
                total_count: window.firebase.firestore.FieldValue.increment(1),
                updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
              },
              { merge: true }
            );
          });
          await batch.commit();
          return;
        } catch (err) {
          console.warn('Firestore 줄세우기 저장 실패, 로컬 폴백에 기록합니다:', err);
        }
      }

      const deltas = this._readLocalJson(LS_SORTER_KEY);
      rankedEntries.forEach(({ song, rank }) => {
        const prev = deltas[song.id] || { rankSum: 0, count: 0 };
        deltas[song.id] = {
          rankSum: (Number(prev.rankSum) || 0) + rank,
          count: (Number(prev.count) || 0) + 1,
        };
      });
      this._writeLocalJson(LS_SORTER_KEY, deltas);
    }

    /**
     * [월드컵 전체 순위 조회]
     * 우승 횟수(champion_count) 내림차순, 우승 점유율(%) 계산
     */
    async getWorldcupRanking(songPool) {
      const songs = Array.isArray(songPool) && songPool.length > 0 ? songPool : window.SONGS;
      const countMap = new Map();
      let usedLive = false;

      if (this.isLiveFirebase && this.db) {
        try {
          const colName = this._getCollectionName('worldcup');
          const snapshot = await this.db.collection(colName).get();
          snapshot.forEach((doc) => {
            const data = doc.data() || {};
            countMap.set(doc.id, Number(data.champion_count) || 0);
          });
          usedLive = true;
        } catch (err) {
          console.warn('Firestore 월드컵 랭킹 조회 실패, Mock 폴백 사용:', err);
        }
      }

      if (!usedLive) {
        const localDeltas = this._readLocalJson(LS_WORLDCUP_KEY);
        songs.forEach((song) => {
          const base = Number(song.mockWorldcupWins) || 0;
          const extra = Number(localDeltas[song.id]) || 0;
          countMap.set(song.id, base + extra);
        });
      }

      let totalWins = 0;
      const rows = songs.map((song) => {
        const wins = countMap.get(song.id) || 0;
        totalWins += wins;
        return {
          song,
          championCount: wins,
        };
      });

      rows.sort((a, b) => {
        if (b.championCount !== a.championCount) return b.championCount - a.championCount;
        return a.song.title.localeCompare(b.song.title);
      });

      const ranked = rows.map((row, idx) => {
        const share = totalWins > 0 ? Number(((row.championCount / totalWins) * 100).toFixed(1)) : 0;
        return {
          rank: idx + 1,
          song: row.song,
          championCount: row.championCount,
          winShare: share,
        };
      });

      return {
        isLive: usedLive,
        totalVotes: totalWins,
        items: ranked,
      };
    }

    /**
     * [줄세우기 전체 순위 조회]
     * 평균 등수(소수점 첫째 자리, 예: 평균 2.3위) 오름차순 정렬
     */
    async getSorterRanking(songPool) {
      const songs = Array.isArray(songPool) && songPool.length > 0 ? songPool : window.SONGS;
      const statMap = new Map();
      let usedLive = false;

      if (this.isLiveFirebase && this.db) {
        try {
          const colName = this._getCollectionName('sorter');
          const snapshot = await this.db.collection(colName).get();
          snapshot.forEach((doc) => {
            const data = doc.data() || {};
            const rankSum = Number(data.rank_sum) || 0;
            const totalCount = Number(data.total_count) || 0;
            statMap.set(doc.id, { rankSum, totalCount });
          });
          usedLive = true;
        } catch (err) {
          console.warn('Firestore 줄세우기 랭킹 조회 실패, Mock 폴백 사용:', err);
        }
      }

      if (!usedLive) {
        const localDeltas = this._readLocalJson(LS_SORTER_KEY);
        songs.forEach((song) => {
          const baseCount = Number(song.mockSorterCount) || 100;
          const baseAvg = Number(song.mockSorterAvgRank) || 12;
          const baseSum = baseAvg * baseCount;
          const delta = localDeltas[song.id] || { rankSum: 0, count: 0 };
          statMap.set(song.id, {
            rankSum: baseSum + (Number(delta.rankSum) || 0),
            totalCount: baseCount + (Number(delta.count) || 0),
          });
        });
      }

      let maxParticipants = 0;
      const rows = songs.map((song) => {
        const rec = statMap.get(song.id) || { rankSum: 0, totalCount: 0 };
        if (rec.totalCount > maxParticipants) maxParticipants = rec.totalCount;
        const avg = rec.totalCount > 0 ? rec.rankSum / rec.totalCount : 99.9;
        return {
          song,
          avgRankRaw: avg,
          avgRank: rec.totalCount > 0 ? Number(avg.toFixed(1)) : null,
          totalCount: rec.totalCount,
        };
      });

      rows.sort((a, b) => {
        if (a.avgRankRaw !== b.avgRankRaw) return a.avgRankRaw - b.avgRankRaw;
        if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
        return a.song.title.localeCompare(b.song.title);
      });

      const ranked = rows.map((row, idx) => ({
        globalRank: idx + 1,
        song: row.song,
        avgRank: row.avgRank,
        avgRankText: row.avgRank !== null ? `평균 ${row.avgRank.toFixed(1)}위` : '집계 대기',
        totalCount: row.totalCount,
      }));

      return {
        isLive: usedLive,
        totalParticipants: maxParticipants,
        items: ranked,
      };
    }

    /**
     * [최애곡 랭킹 만들기 사전 정렬용]
     * Firestore 누적 평균 등수 오름차순으로 곡 배열 반환
     * (아직 실시간 집계 표본이 없는 곡은 mockSorterAvgRank를 보조 기준으로 활용)
     */
    async getPreSortedSongsForSorter(songPool) {
      const songs = Array.isArray(songPool) && songPool.length > 0 ? songPool.slice() : window.SONGS.slice();
      try {
        const ranking = await this.getSorterRanking(songs);
        const liveAvgMap = new Map();
        ranking.items.forEach((item) => {
          if (item.avgRank !== null && item.totalCount > 0) {
            liveAvgMap.set(item.song.id, item.avgRank);
          }
        });

        return songs.sort((a, b) => {
          const scoreA = liveAvgMap.has(a.id) ? liveAvgMap.get(a.id) : (Number(a.mockSorterAvgRank) || 20);
          const scoreB = liveAvgMap.has(b.id) ? liveAvgMap.get(b.id) : (Number(b.mockSorterAvgRank) || 20);
          if (scoreA !== scoreB) return scoreA - scoreB;
          return a.title.localeCompare(b.title);
        });
      } catch (err) {
        return songs.sort((a, b) => (Number(a.mockSorterAvgRank) || 20) - (Number(b.mockSorterAvgRank) || 20));
      }
    }
  }

  window.statsService = new StatsService();
})();
