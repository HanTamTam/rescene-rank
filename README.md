# RESCENE(리센느) 최애곡 랭킹 만들기 & 최애곡 월드컵

모바일 웹뷰(X·인스타그램·카카오톡 인앱 브라우저)와 데스크톱 모두에서 빌드 없이 바로 실행·배포할 수 있는 정적 웹앱(HTML/CSS/JS)입니다.

## 파일 구성

- `index.html` — 메인 마크업, 메타태그, 외부 CDN(html2canvas, Firebase Compat, Kakao JS SDK)
- `styles.css` — 리센느 '향수(Scent)·몽환적 하이틴' 다크/파스텔 글래스모피즘 UI 및 반응형 스타일
- `config.js` — 제작자 X 계정(`creatorXHandle`, `creatorXUrl`, `creatorXDmUrl`), Firebase Firestore 설정, Kakao JS 키
- `songs.js` — RESCENE 곡 데이터(`youtubeId`, `highlightStart`, `highlightDuration`, `melonSongId`, `spotifyTrackId`) 및 앨범별 향기 컬러 팔레트
- `sorter.js` — 모드 A DB 전체 순위 사전정렬 + 갤로핑 삽입 정렬(Galloping Insertion Sort) 엔진 (되돌리기·진행률)
- `worldcup.js` — 모드 B 16강/32강 최애곡 월드컵 토너먼트 엔진 (부전승 자동 배정·되돌리기)
- `player.js` — YouTube IFrame Player API 하이라이트 미리듣기 및 `onError` 유튜브 링크 자동 폴백
- `stats.js` — Firebase Firestore 모드별 분리 집계(`worldcup_stats`, `sorter_stats`) 및 키 미설정 시 Mock 폴백
- `share.js` — `html2canvas` PNG 결과 카드 생성(하단 워터마크 포함) 및 X·인스타그램·카카오톡 공유
- `app.js` — 메인 화면 전환, 이벤트 전파 차단(`stopPropagation`), 키보드 단축키 및 UI 제어

## 빠른 실행

별도 빌드 과정 없이 정적 서버로 바로 열 수 있습니다.

```bash
python3 -m http.server 8000
```

브라우저에서 `http://localhost:8000`으로 접속하세요.

## 설정 가이드

### 1. 제작자 X 계정 & 피드백 DM 설정 (`config.js`)
`creatorXHandle`, `creatorXUrl`, `creatorXDmUrl`을 본인 계정으로 변경하면 결과 PNG 워터마크(`Made by X @계정핸들`), X/인스타 공유 문구, 카카오톡 `[제작자 X ↗]` 버튼, 하단 푸터 DM 버튼에 일괄 반영됩니다.

### 2. 음원 ID 보완 (`songs.js`)
각 곡의 `youtubeId`(공식 Topic 오디오 ID), `melonSongId`, `spotifyTrackId`를 입력하면 즉시 공식 하이라이트 재생 및 곡 상세/트랙 바로가기가 활성화됩니다. 미입력 상태이거나 유튜브 임베드 제한(`onError`)이 발생해도 깨지지 않고 유튜브/멜론/스포티파이 검색 링크로 안전하게 폴백됩니다.

### 3. Firebase Firestore 연동 (`config.js`)
`APP_CONFIG.firebase`에 프로젝트 키를 입력하면 자동으로 실시간 집계 모드로 전환되며, 두 컬렉션이 분리 저장됩니다.
- `worldcup_stats/{songId}`: 최종 우승 시 `champion_count + 1`
- `sorter_stats/{songId}`: 최애곡 랭킹 만들기 완료 시 `rank_sum`, `total_count` 누적 후 평균 등수 계산
