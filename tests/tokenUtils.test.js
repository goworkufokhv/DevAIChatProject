const test = require('node:test');
const assert = require('node:assert/strict');

const TOKEN_CONFIG = require('../config/tokenConfig');

const {
  estimateTextTokens,
  estimateMessageTokens,
  estimateMessagesTokens,
} = require('../utils/tokenUtils');

// 테스트 1: 빈 문자열
test('빈 문자열 토큰 추정', () => {
  assert.equal(estimateTextTokens(''), 0);
});

// 테스트 2: 영어 문자열
test('영어 문자열 토큰 추정', () => {
  assert.equal(estimateTextTokens('Hello'), 2);
});

// 테스트 3: 한국어 문자열
test('한국어 문자열 토큰 추정', () => {
  assert.equal(estimateTextTokens('안녕하세요'), 5);
});

// 테스트 4: 잘못된 문자열 입력
test('잘못된 문자열 입력 검증', () => {
  assert.throws(() => {
    estimateTextTokens(123);
  }, TypeError);
});

// 테스트 5: 단일 메시지
test('단일 메시지 토큰 추정', () => {
  const message = {
    role: 'user',
    content: '안녕하세요',
  };

  assert.equal(estimateMessageTokens(message), 11);
});

// 테스트 6: 전체 메시지 배열
test('전체 메시지 배열 토큰 추정', () => {
  const messages = [
    { role: 'user', content: 'Hello' },
    { role: 'assistant', content: '안녕하세요' },
    { role: 'user', content: 'Java' },
  ];

  assert.equal(estimateMessagesTokens(messages), 31);
});

// 테스트 7: 빈 메시지 배열
test('빈 메시지 배열 토큰 추정', () => {
  assert.equal(
    estimateMessagesTokens([]),
    TOKEN_CONFIG.REQUEST_OVERHEAD_TOKENS,
  );
});

// 테스트 8: 잘못된 메시지 형식
test('잘못된 메시지 형식 검증', () => {
  assert.throws(() => {
    estimateMessageTokens({
      role: 'user',
    });
  }, TypeError);
});

// 테스트 9: 잘못된 배열 입력
test('잘못된 메시지 배열 검증', () => {
  assert.throws(() => {
    estimateMessagesTokens(null);
  }, TypeError);
});

// 테스트 10: 공통 설정값 보호
test('토큰 설정값 변경 방지', () => {
  assert.equal(Object.isFrozen(TOKEN_CONFIG), true);

  assert.equal(Reflect.set(TOKEN_CONFIG, 'MAX_RECENT_MESSAGES', 100), false);

  assert.equal(TOKEN_CONFIG.MAX_RECENT_MESSAGES, 20);
});
