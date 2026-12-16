/**
 * 모드 B: 16강 / 32강 이상형 월드컵 토너먼트 엔진
 * - 16강: 전체 풀에서 랜덤 16곡 추첨 (8 -> 4 -> 2 -> 1 매치)
 * - 32강: 곡 수가 32곡 미만(예: 25곡, 31곡)인 경우 자연스러운 부전승(Bye) 자동 배정
 * - 우승곡, 준우승곡, 4강 진출곡(2곡) 기록 및 Undo 지원
 */

(function () {
  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function pairSongs(songs) {
    const pairs = [];
    for (let i = 0; i + 1 < songs.length; i += 2) {
      pairs.push([songs[i], songs[i + 1]]);
    }
    return pairs;
  }

  function getRoundLabel(roundSize) {
    if (roundSize <= 2) return '결승전';
    if (roundSize === 4) return '4강 (준결승)';
    if (roundSize === 8) return '8강';
    return `${roundSize}강`;
  }

  class WorldCupEngine {
    constructor(songs, bracketSize) {
      const targetBracket = bracketSize === 32 ? 32 : 16;
      const shuffled = shuffleArray(songs);
      const selected = shuffled.slice(0, Math.min(targetBracket, shuffled.length));

      this.bracketSize = targetBracket;
      this.participantCount = selected.length;
      this.totalMatches = Math.max(1, selected.length - 1);
      this.completedMatches = 0;

      // 첫 라운드 매치 & 부전승 계산
      if (targetBracket === 32 && selected.length > 16 && selected.length < 32) {
        const playMatchesCount = selected.length - 16;
        const playSongs = selected.slice(0, playMatchesCount * 2);
        const byeSongs = selected.slice(playMatchesCount * 2);
        this.roundSize = 32;
        this.matches = pairSongs(playSongs);
        this.byes = byeSongs;
        this.byeCountInitial = byeSongs.length;
      } else {
        const powerSize = selected.length >= 16 ? (targetBracket === 32 && selected.length === 32 ? 32 : 16) : 8;
        this.roundSize = powerSize;
        this.matches = pairSongs(selected.slice(0, powerSize));
        this.byes = [];
        this.byeCountInitial = 0;
        this.participantCount = Math.min(selected.length, powerSize);
        this.totalMatches = Math.max(1, this.participantCount - 1);
      }

      this.matchIndex = 0;
      this.winners = [];
      this.semifinalists = [];
      this.runnerUp = null;
      this.champion = null;
      this.finished = false;
      this.history = [];
    }

    _snapshot() {
      return {
        roundSize: this.roundSize,
        matches: this.matches.map((m) => [m[0], m[1]]),
        byes: this.byes.slice(),
        matchIndex: this.matchIndex,
        winners: this.winners.slice(),
        completedMatches: this.completedMatches,
        semifinalists: this.semifinalists.slice(),
        runnerUp: this.runnerUp,
        champion: this.champion,
        finished: this.finished,
      };
    }

    canUndo() {
      return this.history.length > 0;
    }

    undo() {
      if (!this.canUndo()) return false;
      const prev = this.history.pop();
      this.roundSize = prev.roundSize;
      this.matches = prev.matches;
      this.byes = prev.byes;
      this.matchIndex = prev.matchIndex;
      this.winners = prev.winners;
      this.completedMatches = prev.completedMatches;
      this.semifinalists = prev.semifinalists;
      this.runnerUp = prev.runnerUp;
      this.champion = prev.champion;
      this.finished = prev.finished;
      return true;
    }

    getProgress() {
      if (this.finished) return 100;
      return Math.min(99, Math.floor((this.completedMatches / this.totalMatches) * 100));
    }

    getCurrentMatch() {
      if (this.finished) return null;
      const pair = this.matches[this.matchIndex];
      return {
        left: pair[0],
        right: pair[1],
        roundSize: this.roundSize,
        roundLabel: getRoundLabel(this.roundSize),
        matchNumber: this.matchIndex + 1,
        roundTotalMatches: this.matches.length,
        byeCount: this.byes.length,
        progress: this.getProgress(),
      };
    }

    /**
     * choice: -1 (왼쪽 승), 1 (오른쪽 승)
     */
    choose(choice) {
      if (this.finished) return;
      this.history.push(this._snapshot());

      const pair = this.matches[this.matchIndex];
      const winner = choice < 0 ? pair[0] : pair[1];
      const loser = choice < 0 ? pair[1] : pair[0];

      this.winners.push(winner);
      this.completedMatches += 1;

      if (this.roundSize === 4) {
        this.semifinalists.push(loser);
      } else if (this.roundSize === 2) {
        this.champion = winner;
        this.runnerUp = loser;
        this.finished = true;
        return;
      }

      this.matchIndex += 1;

      // 현재 라운드 종료 -> 다음 라운드 생성
      if (this.matchIndex >= this.matches.length) {
        const nextPool = shuffleArray(this.winners.concat(this.byes));
        this.roundSize = nextPool.length;
        this.matches = pairSongs(nextPool);
        this.byes = [];
        this.winners = [];
        this.matchIndex = 0;
      }
    }

    getResult() {
      return {
        bracketSize: this.bracketSize,
        participantCount: this.participantCount,
        champion: this.champion,
        runnerUp: this.runnerUp,
        semifinalists: this.semifinalists.slice(),
      };
    }
  }

  window.WorldCupEngine = WorldCupEngine;
})();
