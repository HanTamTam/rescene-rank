/**
 * 모드 A: DB 전체 순위 사전정렬 + 갤로핑 삽입 정렬(Galloping Insertion Sort) 엔진
 * - 전체 유저 랭킹 순으로 미리 정렬된 곡 목록을 입력받아 예상 위치(뒤쪽)부터
 *   지수 탐색(1, 2, 4, 8칸...)으로 범위를 좁힌 뒤 이진 탐색으로 정확한 순위를 찾음
 * - 대중적인 취향일수록 비교(클릭) 횟수가 크게 절감됨
 * - 무승부 없이 단독 순위(1위~N위) 산출, 무제한 되돌리기(Undo) 및 단조 증가 진행률(%) 지원
 */

(function () {
  class SongSorterEngine {
    constructor(orderedSongs) {
      this.input = Array.isArray(orderedSongs) ? orderedSongs.slice() : [];
      const n = this.input.length;

      // 가중치 기반 부드러운 진행률 계산용 누적 테이블
      this.weights = [0];
      this.cumWeights = [0];
      for (let k = 1; k < n; k += 1) {
        const w = Math.log2(k + 1);
        this.weights.push(w);
        this.cumWeights.push(this.cumWeights[k - 1] + w);
      }
      this.totalWeight = this.cumWeights[this.cumWeights.length - 1] || 1;

      this.sorted = n > 0 ? [this.input[0]] : [];
      this.nextIndex = 1;
      this.battleCount = 1;
      this.currentItemSteps = 0;
      this.history = [];
      this.finished = n <= 1;

      // 현재 삽입 탐색 상태
      this.phase = 'gallop'; // 'gallop' | 'binary'
      this.lo = 0;
      this.hi = 0;
      this.step = 1;
      this.probe = 0;
      this.flipped = false;

      if (!this.finished) {
        this._initNextInsertion();
      }
    }

    _initNextInsertion() {
      if (this.nextIndex >= this.input.length) {
        this.finished = true;
        return;
      }
      this.phase = 'gallop';
      this.hi = this.sorted.length;
      this.lo = this.sorted.length;
      this.step = 1;
      this.probe = Math.max(0, this.hi - this.step);
      this.currentItemSteps = 0;
      this.flipped = Math.random() < 0.5;
    }

    _snapshot() {
      return {
        sorted: this.sorted.slice(),
        nextIndex: this.nextIndex,
        battleCount: this.battleCount,
        currentItemSteps: this.currentItemSteps,
        finished: this.finished,
        phase: this.phase,
        lo: this.lo,
        hi: this.hi,
        step: this.step,
        probe: this.probe,
        flipped: this.flipped,
      };
    }

    canUndo() {
      return this.history.length > 0;
    }

    undo() {
      if (!this.canUndo()) return false;
      const prev = this.history.pop();
      this.sorted = prev.sorted;
      this.nextIndex = prev.nextIndex;
      this.battleCount = prev.battleCount;
      this.currentItemSteps = prev.currentItemSteps;
      this.finished = prev.finished;
      this.phase = prev.phase;
      this.lo = prev.lo;
      this.hi = prev.hi;
      this.step = prev.step;
      this.probe = prev.probe;
      this.flipped = prev.flipped;
      return true;
    }

    getProgress() {
      if (this.finished || this.input.length <= 1) return 100;
      const doneWeight = this.cumWeights[this.nextIndex - 1] || 0;
      const itemWeight = this.weights[this.nextIndex] || 1;
      const partial = itemWeight * (1 - 1 / (1 + this.currentItemSteps * 0.55));
      const pct = Math.floor(((doneWeight + partial) / this.totalWeight) * 100);
      return Math.min(99, Math.max(0, pct));
    }

    getCurrentMatch() {
      if (this.finished) return null;
      const existingSong = this.sorted[this.probe];
      const insertingSong = this.input[this.nextIndex];

      return {
        left: this.flipped ? insertingSong : existingSong,
        right: this.flipped ? existingSong : insertingSong,
        battleNumber: this.battleCount,
        progress: this.getProgress(),
        placedCount: this.sorted.length,
        totalSongs: this.input.length,
      };
    }

    /**
     * choice: -1 (왼쪽 곡 선택), 1 (오른쪽 곡 선택)
     */
    choose(choice) {
      if (this.finished) return;
      this.history.push(this._snapshot());

      // existingSong(sorted[probe])이 insertingSong(x)보다 유저가 더 선호하는지 판별
      // flipped === false: left = existing, right = inserting
      // flipped === true:  left = inserting, right = existing
      const existingWins = this.flipped ? choice > 0 : choice < 0;
      const insertingSong = this.input[this.nextIndex];

      this.currentItemSteps += 1;

      if (this.phase === 'gallop') {
        if (existingWins) {
          // existingSong이 더 좋음 -> insertingSong은 probe 뒤쪽 [probe + 1, hi]에 위치
          this.lo = this.probe + 1;
          if (this.lo >= this.hi) {
            this._completeCurrentInsertion(this.lo, insertingSong);
          } else {
            this.phase = 'binary';
            this.probe = (this.lo + this.hi) >> 1;
            this.flipped = Math.random() < 0.5;
          }
        } else {
          // insertingSong이 더 좋음 -> 상한을 probe로 당기고 지수 간격 2배 확장
          this.hi = this.probe;
          if (this.probe === 0) {
            this._completeCurrentInsertion(0, insertingSong);
          } else {
            this.step *= 2;
            this.probe = Math.max(0, this.hi - this.step);
            this.flipped = Math.random() < 0.5;
          }
        }
      } else {
        // phase === 'binary'
        if (existingWins) {
          this.lo = this.probe + 1;
        } else {
          this.hi = this.probe;
        }

        if (this.lo >= this.hi) {
          this._completeCurrentInsertion(this.lo, insertingSong);
        } else {
          this.probe = (this.lo + this.hi) >> 1;
          this.flipped = Math.random() < 0.5;
        }
      }

      if (!this.finished) {
        this.battleCount += 1;
      }
    }

    _completeCurrentInsertion(insertAt, song) {
      this.sorted.splice(insertAt, 0, song);
      this.nextIndex += 1;
      this._initNextInsertion();
    }

    /**
     * 완료된 전체 단독 순위표 반환 (1위 ~ N위)
     */
    getRankedResults() {
      return this.sorted.map((song, idx) => ({
        song,
        rank: idx + 1,
        isTied: false,
        tieCount: 1,
      }));
    }
  }

  window.SongSorterEngine = SongSorterEngine;
})();
