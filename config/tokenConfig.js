const TOKEN_CONFIG = Object.freeze({
  // 최근 대화 기록 최대 개수
  MAX_RECENT_MESSAGES: 20,

  // 최근 대화 기록의 추정 토큰 제한
  MAX_RECENT_HISTORY_TOKENS: 6000,

  // 과거 대화 요약 요청의 추정 토큰 제한
  MAX_SUMMARY_INPUT_TOKENS: 8000,

  // 과거 대화 요약 결과의 최대 출력 토큰
  MAX_SUMMARY_OUTPUT_TOKENS: 1000,

  // 최종 답변 요청의 추정 입력 토큰 제한
  MAX_ANSWER_INPUT_TOKENS: 10000,

  // 최종 답변의 최대 출력 토큰
  MAX_ANSWER_OUTPUT_TOKENS: 1000,

  // 메시지 구조에 대한 추정 여유 토큰
  MESSAGE_OVERHEAD_TOKENS: 4,

  // 요청 구조에 대한 추정 여유 토큰
  REQUEST_OVERHEAD_TOKENS: 3,
});

module.exports = TOKEN_CONFIG;
