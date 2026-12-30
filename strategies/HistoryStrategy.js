/*
 * HistoryStrategy
 * 대화 기록 처리 전략의 공통 부모 클래스
 */

class HistoryStrategy {
  // 모든 자식 전략 클래스에서 재정의할 메서드
  async buildMessages(history, question) {
    throw new Error('buildMessages() 메서드를 구현해야 합니다.');
  }
}

// 다른 JavaScript 파일에서 사용할 수 있도록 내보내기
module.exports = HistoryStrategy;
