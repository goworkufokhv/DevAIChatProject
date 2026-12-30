/*
 * HistoryStrategyFactory
 * 대화 기록에 적합한 전략 객체를 생성하는 Factory 클래스
 */

const RecentHistoryStrategy = require('../strategies/RecentHistoryStrategy');

const SummaryHistoryStrategy = require('../strategies/SummaryHistoryStrategy');

// 토큰 설정값 가져오기
const TOKEN_CONFIG = require('../config/tokenConfig');

// 공통 대화 분리 함수 가져오기
const { splitHistoryByTokenBudget } = require('../utils/tokenUtils');

class HistoryStrategyFactory {
  static createStrategy(
    history,
    summarizeHistory,
    maxRecentMessages = TOKEN_CONFIG.MAX_RECENT_MESSAGES,
    maxRecentTokens = TOKEN_CONFIG.MAX_RECENT_HISTORY_TOKENS,
  ) {
    // 최대 최근 대화 개수 검증
    if (!Number.isInteger(maxRecentMessages) || maxRecentMessages <= 0) {
      throw new Error('최대 최근 대화 개수는 양의 정수여야 합니다.');
    }

    // 대화 기록 배열 검증
    if (!Array.isArray(history)) {
      throw new Error('history는 배열이어야 합니다.');
    }

    // 메시지 개수와 토큰 제한을 기준으로 대화 분리
    const { oldHistory } = splitHistoryByTokenBudget(
      history,
      maxRecentMessages,
      maxRecentTokens,
    );

    // 과거 대화 요약이 필요하지 않은 경우
    if (oldHistory.length === 0) {
      return new RecentHistoryStrategy(maxRecentMessages, maxRecentTokens);
    }

    // 요약 함수 검증
    if (typeof summarizeHistory !== 'function') {
      throw new Error('summarizeHistory는 함수여야 합니다.');
    }

    // 과거 대화 요약이 필요한 경우
    return new SummaryHistoryStrategy(
      summarizeHistory,
      maxRecentMessages,
      maxRecentTokens,
    );
  }
}

module.exports = HistoryStrategyFactory;
