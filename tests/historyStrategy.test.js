const test = require('node:test');
const assert = require('node:assert/strict');

const HistoryStrategy = require('../strategies/HistoryStrategy');

const RecentHistoryStrategy = require('../strategies/RecentHistoryStrategy');

const SummaryHistoryStrategy = require('../strategies/SummaryHistoryStrategy');

const HistoryStrategyFactory = require('../factories/HistoryStrategyFactory');

// 테스트용 대화 기록 생성 함수
function createHistory(count) {
  return Array.from({ length: count }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',

    content: `테스트 메시지 ${i + 1}`,
  }));
}

// 테스트 1: 공통 부모 클래스
test('HistoryStrategy 메서드 구현 강제', async () => {
  const strategy = new HistoryStrategy();

  await assert.rejects(
    strategy.buildMessages([], '현재 질문'),
    /buildMessages/,
  );
});

// 테스트 2: 새로운 질문 처리
test('RecentHistoryStrategy 새로운 질문 처리', async () => {
  const strategy = new RecentHistoryStrategy();

  const messages = await strategy.buildMessages([], '현재 질문');

  assert.deepEqual(messages, [
    {
      role: 'user',
      content: '현재 질문',
    },
  ]);
});

// 테스트 3: 기존 대화 기반 후속 질문
test('RecentHistoryStrategy 후속 질문 처리', async () => {
  const strategy = new RecentHistoryStrategy();

  const history = createHistory(2);

  const messages = await strategy.buildMessages(history, '현재 질문');

  assert.equal(messages.length, 3);

  assert.deepEqual(messages.slice(0, 2), history);

  assert.equal(messages[2].content, '현재 질문');
});

// 테스트 4: 최근 대화 제한 및 원본 유지
test('RecentHistoryStrategy 최근 20개 유지', async () => {
  const strategy = new RecentHistoryStrategy();

  const history = createHistory(24);

  const originalHistory = JSON.stringify(history);

  const messages = await strategy.buildMessages(history, '현재 질문');

  assert.equal(messages.length, 21);

  assert.equal(messages[0].content, '테스트 메시지 5');

  assert.equal(messages[19].content, '테스트 메시지 24');

  assert.equal(messages[20].content, '현재 질문');

  assert.equal(JSON.stringify(history), originalHistory);
});

// 테스트 5: 불필요한 요약 호출 방지
test('SummaryHistoryStrategy 요약 호출 생략', async () => {
  let calls = 0;

  const strategy = new SummaryHistoryStrategy(async () => {
    calls++;
    return '테스트 요약';
  });

  const messages = await strategy.buildMessages(createHistory(20), '현재 질문');

  assert.equal(calls, 0);
  assert.equal(messages.length, 21);
});

// 테스트 6: 과거 대화 요약 결합
test('SummaryHistoryStrategy 과거 대화 요약 결합', async () => {
  const strategy = new SummaryHistoryStrategy(async (oldHistory) => {
    assert.equal(oldHistory.length, 4);

    assert.equal(oldHistory[0].content, '테스트 메시지 1');

    assert.equal(oldHistory[3].content, '테스트 메시지 4');

    return 'Animal, Dog, myDog, DevMate123';
  });

  const messages = await strategy.buildMessages(createHistory(24), '현재 질문');

  assert.equal(messages.length, 22);

  assert.equal(
    messages[0].content,
    '[과거 대화 요약 - 참고 자료]\nAnimal, Dog, myDog, DevMate123',
  );

  assert.equal(messages[1].content, '테스트 메시지 5');

  assert.equal(messages[21].content, '현재 질문');
});

// 테스트 7: 빈 요약 결과 처리
test('SummaryHistoryStrategy 빈 요약 결과 처리', async () => {
  const strategy = new SummaryHistoryStrategy(async () => '');

  const messages = await strategy.buildMessages(createHistory(24), '현재 질문');

  assert.equal(messages.length, 21);

  assert.equal(messages[0].content, '테스트 메시지 5');

  assert.equal(messages[20].content, '현재 질문');
});

// 테스트 8: 요약 실패 Fallback
test('SummaryHistoryStrategy 요약 실패 Fallback', async () => {
  const strategy = new SummaryHistoryStrategy(async () => {
    throw new Error('요약 기능 강제 실패 테스트');
  });

  const messages = await strategy.buildMessages(createHistory(24), '현재 질문');

  assert.equal(messages.length, 21);

  assert.equal(messages[0].content, '테스트 메시지 5');

  assert.equal(messages[20].content, '현재 질문');
});

// 테스트 9: Factory 전략 선택 경계값
test('HistoryStrategyFactory 전략 선택 경계값', () => {
  for (const count of [0, 19, 20, 21, 24]) {
    const strategy = HistoryStrategyFactory.createStrategy(
      createHistory(count),
      async () => '테스트 요약',
    );

    if (count <= 20) {
      assert.ok(strategy instanceof RecentHistoryStrategy);
    } else {
      assert.ok(strategy instanceof SummaryHistoryStrategy);
    }
  }
});

// 테스트 10: 사용자 정의 제한값
test('HistoryStrategyFactory 제한값 변경', async () => {
  const strategy = HistoryStrategyFactory.createStrategy(
    createHistory(24),
    async () => '테스트 요약',
    10,
  );

  assert.ok(strategy instanceof SummaryHistoryStrategy);

  assert.equal(strategy.maxRecentMessages, 10);

  const messages = await strategy.buildMessages(createHistory(24), '현재 질문');

  assert.equal(messages.length, 12);

  assert.equal(messages[1].content, '테스트 메시지 15');
});

// 테스트 11: 잘못된 제한값 검증
test('HistoryStrategyFactory 잘못된 제한값 검증', () => {
  for (const limit of [0, -1, 2.5, '20', NaN]) {
    assert.throws(
      () =>
        HistoryStrategyFactory.createStrategy(
          [],
          async () => '테스트 요약',
          limit,
        ),
      /양의 정수/,
    );
  }
});

// 테스트 12: 잘못된 history 검증
test('HistoryStrategyFactory 잘못된 history 검증', () => {
  for (const history of [null, {}, '테스트']) {
    assert.throws(
      () =>
        HistoryStrategyFactory.createStrategy(
          history,
          async () => '테스트 요약',
        ),
      /배열/,
    );
  }
});

// 테스트 13: 잘못된 요약 함수 검증
test('HistoryStrategyFactory 잘못된 요약 함수 검증', () => {
  assert.throws(
    () => HistoryStrategyFactory.createStrategy(createHistory(24), null),
    /함수/,
  );
});
