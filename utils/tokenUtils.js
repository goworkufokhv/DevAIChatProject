const TOKEN_CONFIG = require('../config/tokenConfig');

// 문자열의 토큰 수 추정
function estimateTextTokens(text) {
  if (typeof text !== 'string') {
    throw new TypeError('문자열만 입력할 수 있습니다.');
  }

  if (text.length === 0) {
    return 0;
  }

  const byteLength = Buffer.byteLength(text, 'utf8');

  return Math.ceil(byteLength / 3);
}

// 하나의 메시지에 대한 토큰 수 추정
function estimateMessageTokens(message) {
  if (
    !message ||
    typeof message.role !== 'string' ||
    typeof message.content !== 'string'
  ) {
    throw new TypeError('잘못된 메시지 형식입니다.');
  }

  return (
    estimateTextTokens(message.role) +
    estimateTextTokens(message.content) +
    TOKEN_CONFIG.MESSAGE_OVERHEAD_TOKENS
  );
}

// 전체 메시지 배열의 토큰 수 추정
function estimateMessagesTokens(messages) {
  if (!Array.isArray(messages)) {
    throw new TypeError('메시지 배열이 필요합니다.');
  }

  return messages.reduce((total, message) => {
    return total + estimateMessageTokens(message);
  }, TOKEN_CONFIG.REQUEST_OVERHEAD_TOKENS);
}

// 메시지 개수와 토큰 제한을 기준으로 대화 기록 분리
function splitHistoryByTokenBudget(
  history,
  maxRecentMessages = TOKEN_CONFIG.MAX_RECENT_MESSAGES,
  maxRecentTokens = TOKEN_CONFIG.MAX_RECENT_HISTORY_TOKENS,
) {
  // 대화 기록 배열 검증
  if (!Array.isArray(history)) {
    throw new TypeError('history는 배열이어야 합니다.');
  }

  // 최대 메시지 개수 검증
  if (!Number.isInteger(maxRecentMessages) || maxRecentMessages <= 0) {
    throw new Error('최대 최근 대화 개수는 양의 정수여야 합니다.');
  }

  // 최대 토큰 수 검증
  if (
    !Number.isInteger(maxRecentTokens) ||
    maxRecentTokens < TOKEN_CONFIG.REQUEST_OVERHEAD_TOKENS
  ) {
    throw new Error('최대 토큰 제한값이 올바르지 않습니다.');
  }

  // 메시지 개수 제한 적용
  let splitIndex = Math.max(0, history.length - maxRecentMessages);

  // 최근 대화 후보 추출
  let recentHistory = history.slice(splitIndex);

  // 토큰 제한을 충족할 때까지 오래된 메시지 제외
  while (
    recentHistory.length > 0 &&
    estimateMessagesTokens(recentHistory) > maxRecentTokens
  ) {
    splitIndex++;
    recentHistory = history.slice(splitIndex);
  }

  // 최근 대화에서 제외된 모든 메시지를 과거 대화로 분류
  const oldHistory = history.slice(0, splitIndex);

  // 분리 결과 반환
  return {
    oldHistory,
    recentHistory,
  };
}

module.exports = {
  estimateTextTokens,
  estimateMessageTokens,
  estimateMessagesTokens,
  splitHistoryByTokenBudget,
};
