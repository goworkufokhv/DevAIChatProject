/*
 * tokenBudget.test.js
 * 7-4-7-3단계: 대화 기록 토큰 제한 단위 테스트
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const TOKEN_CONFIG = require('../config/tokenConfig');

const {
  estimateMessagesTokens,
  splitHistoryByTokenBudget,
} = require('../utils/tokenUtils');

const RecentHistoryStrategy = require('../strategies/RecentHistoryStrategy');

const SummaryHistoryStrategy = require('../strategies/SummaryHistoryStrategy');

const HistoryStrategyFactory = require('../factories/HistoryStrategyFactory');

// 테스트용 대화 기록 생성 함수
function createHistory(count, contentLength = 30) {
  return Array.from({ length: count }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `M${i + 1} ` + 'a'.repeat(contentLength),
  }));
}

// 테스트용 가상 요약 함수
async function mockSummary() {
  return '과거 대화 요약 테스트';
}

// ========================================
// 공통 대화 분리 함수 테스트
// ========================================

// 테스트 1
test('빈 대화 기록 처리', () => {
  const result = splitHistoryByTokenBudget([]);

  assert.deepEqual(result.oldHistory, []);
  assert.deepEqual(result.recentHistory, []);
});

// 테스트 2
test('제한 범위 내 대화 유지', () => {
  const history = createHistory(10);

  const result = splitHistoryByTokenBudget(history);

  assert.equal(result.oldHistory.length, 0);
  assert.deepEqual(result.recentHistory, history);
});

// 테스트 3
test('메시지 개수 제한 적용', () => {
  const history = createHistory(24);

  const result = splitHistoryByTokenBudget(history);

  assert.equal(result.oldHistory.length, 4);
  assert.equal(result.recentHistory.length, 20);
});

// 테스트 4
test('토큰 수 제한 적용', () => {
  const history = createHistory(10, 3000);

  const result = splitHistoryByTokenBudget(history);

  assert.equal(result.oldHistory.length, 5);
  assert.equal(result.recentHistory.length, 5);

  assert.ok(
    estimateMessagesTokens(result.recentHistory) <=
      TOKEN_CONFIG.MAX_RECENT_HISTORY_TOKENS,
  );
});

// 테스트 5
test('메시지 개수와 토큰 동시 제한', () => {
  const history = createHistory(24, 1200);

  const result = splitHistoryByTokenBudget(history);

  assert.equal(result.oldHistory.length, 10);
  assert.equal(result.recentHistory.length, 14);

  assert.ok(result.recentHistory.length <= TOKEN_CONFIG.MAX_RECENT_MESSAGES);

  assert.ok(
    estimateMessagesTokens(result.recentHistory) <=
      TOKEN_CONFIG.MAX_RECENT_HISTORY_TOKENS,
  );
});

// 테스트 6
test('토큰 제한 경계값 처리', () => {
  const history = createHistory(1, 300);

  const tokens = estimateMessagesTokens(history);

  const equalResult = splitHistoryByTokenBudget(history, 20, tokens);

  const overResult = splitHistoryByTokenBudget(history, 20, tokens - 1);

  assert.equal(equalResult.recentHistory.length, 1);
  assert.equal(equalResult.oldHistory.length, 0);

  assert.equal(overResult.recentHistory.length, 0);
  assert.equal(overResult.oldHistory.length, 1);
});

// 테스트 7
test('모든 최근 대화 제외 처리', () => {
  const history = createHistory(5);

  const result = splitHistoryByTokenBudget(
    history,
    20,
    TOKEN_CONFIG.REQUEST_OVERHEAD_TOKENS,
  );

  assert.deepEqual(result.oldHistory, history);
  assert.deepEqual(result.recentHistory, []);
});

// 테스트 8
test('원본 대화 및 메시지 순서 보존', () => {
  const history = createHistory(24, 1200);

  const original = JSON.parse(JSON.stringify(history));

  const result = splitHistoryByTokenBudget(history);

  assert.deepEqual(history, original);

  assert.deepEqual([...result.oldHistory, ...result.recentHistory], original);
});

// 테스트 9
test('잘못된 메시지 개수 제한값 검증', () => {
  const invalidValues = [0, -1, 1.5, '20', NaN, null];

  for (const value of invalidValues) {
    assert.throws(() => {
      splitHistoryByTokenBudget([], value, 6000);
    }, /최대 최근 대화 개수/);
  }
});

// 테스트 10
test('잘못된 토큰 제한값 검증', () => {
  const invalidValues = [0, -1, 2, 1.5, '6000', NaN, null];

  for (const value of invalidValues) {
    assert.throws(() => {
      splitHistoryByTokenBudget([], 20, value);
    }, /최대 토큰 제한값/);
  }
});

// ========================================
// RecentHistoryStrategy 테스트
// ========================================

// 테스트 11
test('RecentHistoryStrategy 기본 토큰 제한', async () => {
  const history = createHistory(24, 1200);

  const strategy = new RecentHistoryStrategy();

  const messages = await strategy.buildMessages(history, '현재 질문');

  const recent = messages.slice(0, -1);

  assert.equal(recent.length, 14);
  assert.equal(messages.length, 15);

  assert.ok(
    estimateMessagesTokens(recent) <= TOKEN_CONFIG.MAX_RECENT_HISTORY_TOKENS,
  );

  assert.deepEqual(recent, history.slice(-14));
});

// 테스트 12
test('RecentHistoryStrategy 사용자 지정 토큰 제한', async () => {
  const history = createHistory(24, 1200);

  const strategy = new RecentHistoryStrategy(20, 3000);

  const messages = await strategy.buildMessages(history, '현재 질문');

  const recent = messages.slice(0, -1);

  assert.equal(recent.length, 7);
  assert.equal(messages.length, 8);

  assert.ok(estimateMessagesTokens(recent) <= 3000);
});

// 테스트 13
test('RecentHistoryStrategy 현재 질문 유지', async () => {
  const history = createHistory(10, 3000);

  const strategy = new RecentHistoryStrategy(
    20,
    TOKEN_CONFIG.REQUEST_OVERHEAD_TOKENS,
  );

  const messages = await strategy.buildMessages(history, '  현재 질문  ');

  assert.equal(messages.length, 1);

  assert.deepEqual(messages[0], {
    role: 'user',
    content: '현재 질문',
  });
});

// ========================================
// SummaryHistoryStrategy 테스트
// ========================================

// 테스트 14
test('SummaryHistoryStrategy 토큰 초과 대화 요약', async () => {
  const history = createHistory(10, 3000);

  let captured = [];

  const strategy = new SummaryHistoryStrategy(async (oldHistory) => {
    captured = oldHistory;
    return '토큰 초과 대화 요약';
  });

  const messages = await strategy.buildMessages(history, '현재 질문');

  assert.equal(captured.length, 5);
  assert.equal(messages.length, 7);

  assert.equal(
    messages[0].content,
    '[과거 대화 요약 - 참고 자료]\n토큰 초과 대화 요약',
  );
});

// 테스트 15
test('SummaryHistoryStrategy 대화 분리 및 순서 보존', async () => {
  const history = createHistory(24, 1200);

  const original = JSON.parse(JSON.stringify(history));

  let captured = [];

  const strategy = new SummaryHistoryStrategy(async (oldHistory) => {
    captured = oldHistory;
    return '과거 대화 요약';
  });

  const messages = await strategy.buildMessages(history, '현재 질문');

  const recent = messages.slice(1, -1);

  assert.equal(captured.length, 10);
  assert.equal(recent.length, 14);

  assert.deepEqual([...captured, ...recent], original);

  assert.deepEqual(history, original);

  assert.ok(estimateMessagesTokens(recent) <= 6000);
});

// 테스트 16
test('SummaryHistoryStrategy 토큰 제한 중 요약 실패 Fallback', async () => {
  const history = createHistory(24, 1200);

  const strategy = new SummaryHistoryStrategy(async () => {
    throw new Error('토큰 제한 요약 강제 실패');
  });

  const messages = await strategy.buildMessages(history, '현재 질문');

  const recent = messages.slice(0, -1);

  assert.equal(messages.length, 15);
  assert.equal(recent.length, 14);

  assert.deepEqual(recent, history.slice(-14));

  assert.deepEqual(messages.at(-1), {
    role: 'user',
    content: '현재 질문',
  });

  assert.ok(estimateMessagesTokens(recent) <= 6000);
});

// ========================================
// HistoryStrategyFactory 테스트
// ========================================

// 테스트 17
test('Factory 제한 이내 Recent 전략 선택', () => {
  const history = createHistory(20);

  const strategy = HistoryStrategyFactory.createStrategy(history, mockSummary);

  assert.ok(strategy instanceof RecentHistoryStrategy);
});

// 테스트 18
test('Factory 메시지 개수 초과 Summary 전략 선택', () => {
  const history = createHistory(24);

  const strategy = HistoryStrategyFactory.createStrategy(history, mockSummary);

  assert.ok(strategy instanceof SummaryHistoryStrategy);
});

// 테스트 19
test('Factory 토큰 초과 Summary 전략 선택', () => {
  const history = createHistory(10, 3000);

  const strategy = HistoryStrategyFactory.createStrategy(history, mockSummary);

  assert.ok(strategy instanceof SummaryHistoryStrategy);
});

// 테스트 20
test('Factory 사용자 지정 토큰 제한 전달', async () => {
  const history = createHistory(24, 1200);

  let captured = [];

  const strategy = HistoryStrategyFactory.createStrategy(
    history,
    async (oldHistory) => {
      captured = oldHistory;
      return '사용자 지정 토큰 요약';
    },
    20,
    3000,
  );

  assert.ok(strategy instanceof SummaryHistoryStrategy);

  assert.equal(strategy.maxRecentTokens, 3000);

  assert.equal(strategy.recentStrategy.maxRecentTokens, 3000);

  const messages = await strategy.buildMessages(history, '현재 질문');

  const recent = messages.slice(1, -1);

  assert.equal(captured.length, 17);
  assert.equal(recent.length, 7);
  assert.equal(messages.length, 9);

  assert.ok(estimateMessagesTokens(recent) <= 3000);

  assert.deepEqual([...captured, ...recent], history);
});
