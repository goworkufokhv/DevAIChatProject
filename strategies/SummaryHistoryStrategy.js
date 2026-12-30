/*
 * SummaryHistoryStrategy
 * 과거 대화 요약 및 최근 대화를 활용하는 전략
 */

const HistoryStrategy = require('./HistoryStrategy');
const RecentHistoryStrategy = require('./RecentHistoryStrategy');

// 토큰 설정값 가져오기
const TOKEN_CONFIG = require('../config/tokenConfig');

// 공통 대화 분리 함수 가져오기
const { splitHistoryByTokenBudget } = require('../utils/tokenUtils');

class SummaryHistoryStrategy extends HistoryStrategy {
  constructor(
    summarizeHistory,
    maxRecentMessages = TOKEN_CONFIG.MAX_RECENT_MESSAGES,
    maxRecentTokens = TOKEN_CONFIG.MAX_RECENT_HISTORY_TOKENS,
  ) {
    super();

    // 외부에서 전달받은 요약 함수
    this.summarizeHistory = summarizeHistory;

    // 최대 최근 대화 개수
    this.maxRecentMessages = maxRecentMessages;

    // 최대 최근 대화 추정 토큰
    this.maxRecentTokens = maxRecentTokens;

    // 기존 최근 대화 처리 전략 재사용
    this.recentStrategy = new RecentHistoryStrategy(
      maxRecentMessages,
      maxRecentTokens,
    );
  }

  // 부모 클래스의 공통 메서드 재정의
  async buildMessages(history, question) {
    // 메시지 개수와 토큰 제한을 기준으로 과거 대화 추출
    const { oldHistory, recentHistory } = splitHistoryByTokenBudget(
      history,
      this.maxRecentMessages,
      this.maxRecentTokens,
    );

    // 최근 대화 및 현재 질문 처리
    const messages = await this.recentStrategy.buildMessages(
      recentHistory,
      question,
    );

    // 요약할 과거 대화가 없는 경우
    if (oldHistory.length === 0) {
      return messages;
    }

    try {
      // 과거 대화 요약
      const historySummary = await this.summarizeHistory(oldHistory);

      // 유효한 요약 결과가 있는 경우
      if (
        typeof historySummary === 'string' &&
        historySummary.trim().length > 0
      ) {
        messages.unshift({
          role: 'user',
          content: `[과거 대화 요약 - 참고 자료]\n${historySummary.trim()}`,
        });
      }
    } catch (error) {
      // 요약 실패 시 기존 답변 생성 기능 유지
      console.error('과거 대화 요약 실패:', error.message);
    }

    // 최종 메시지 배열 반환
    return messages;
  }
}

module.exports = SummaryHistoryStrategy;
