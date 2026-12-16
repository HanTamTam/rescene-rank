/**
 * RESCENE(리센느) 최애곡 랭킹 만들기 & 최애곡 월드컵 - 환경 설정 파일
 *
 * 1. 제작자 X(트위터) 계정 정보: 아래 값을 수정하면
 *    결과 이미지 워터마크, 공유 텍스트, 하단 피드백 DM 링크에 자동 반영됩니다.
 * 2. Firebase Firestore: 키를 비워두면 내장 Mock(더미) 데이터 + 로컬 저장 폴백으로 즉시 테스트할 수 있습니다.
 */

window.APP_CONFIG = {
  // 배포된 웹앱의 대표 URL (GitHub Pages 실주소)
  siteUrl: 'https://hantamtam.github.io/rescene-rank/',

  // 제작자 X(트위터) 계정 설정
  creatorXHandle: '@gongmayhyup',
  creatorXUrl: 'https://x.com/gongmayhyup',
  // X 쪽지(DM) 링크: 숫자 ID 확인 시 https://x.com/messages/compose?recipient_id=숫자ID 로 교체 가능
  creatorXDmUrl: 'https://x.com/gongmayhyup',

  // Firebase Firestore 설정 (실시간 전체 유저 순위 집계 활성화)
  firebase: {
    apiKey: 'AIzaSyBBB_tdg8quF96MIxVa5Iu31DF9HjJ3Xqk',
    authDomain: 'rescene-scent-rank.firebaseapp.com',
    projectId: 'rescene-scent-rank',
    storageBucket: 'rescene-scent-rank.firebasestorage.app',
    messagingSenderId: '773841794568',
    appId: '1:773841794568:web:e67ce61bc1c66da805c3bd',
    measurementId: 'G-SDWTGJ1XMM',
  },

  // 모드별 분리 Firestore 컬렉션명
  firestoreCollections: {
    worldcup: 'worldcup_stats',
    sorter: 'sorter_stats',
  },

  // Kakao Developers JavaScript 키 (카카오톡 피드 공유용)
  kakaoJsKey: 'b8fca841f0b8a5356c13e35f502c5309',
};
