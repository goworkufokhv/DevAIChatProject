/*
 * RecentHistoryStrategy
 * 최근 대화 기록을 활용하는 대화 처리 전략
 */

const HistoryStrategy = require('./HistoryStrategy');

// 토큰 설정값 가져오기
const TOKEN_CONFIG = require('../config/tokenConfig');

// 공통 대화 분리 함수 가져오기
const { splitHistoryByTokenBudget } = require('../utils/tokenUtils');

class RecentHistoryStrategy extends HistoryStrategy {
  constructor(
    maxRecentMessages = TOKEN_CONFIG.MAX_RECENT_MESSAGES,
    maxRecentTokens = TOKEN_CONFIG.MAX_RECENT_HISTORY_TOKENS,
  ) {
    super();

    // 최대 최근 대화 개수
    this.maxRecentMessages = maxRecentMessages;

    // 최대 최근 대화 추정 토큰
    this.maxRecentTokens = maxRecentTokens;
  }

  // 부모 클래스의 공통 메서드 재정의
  async buildMessages(history, question) {
    // 메시지 개수와 토큰 제한을 적용하여 최근 대화 추출
    const { recentHistory } = splitHistoryByTokenBudget(
      history,
      this.maxRecentMessages,
      this.maxRecentTokens,
    );

    // OpenAI API 전송 형식으로 변환
    const messages = recentHistory.map(function (message) {
      return {
        role: message.role,
        content: message.content,
      };
    });

    // 현재 질문 추가
    messages.push({
      role: 'user',
      content: question.trim(),
    });

    // 최종 메시지 배열 반환
    return messages;
  }
}

module.exports = RecentHistoryStrategy;
