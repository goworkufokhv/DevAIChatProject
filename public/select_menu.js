// DevMate: 화면 전환 + 과목별 질문 기록 + 최근 대화
// 저장 위치: 브라우저 localStorage (동일 브라우저/동일 주소에서 유지)
console.log('DevMate JavaScript 파일 로딩 성공');
const links = document.querySelectorAll('.menu-link');
const pages = document.querySelectorAll('.page');
const subjects = ['web', 'java', 'algorithm', 'numerical', 'graphics'];
const subjectNames = {
  home: '새 질문',
  web: '웹 프로그래밍',
  java: 'Java',
  algorithm: '알고리즘',
  numerical: '수치해석',
  graphics: '컴퓨터 그래픽스',
};
const STORAGE_KEY = 'devmateChats';

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value === null ? fallback : value;
  } catch (error) {
    console.warn(key + ' 저장 데이터를 읽지 못했습니다.', error);
    return fallback;
  }
}

let chats = readJSON(STORAGE_KEY, []);
if (!Array.isArray(chats)) chats = [];
let currentChatId = null;
const pendingChatIds = new Set();

function saveChats() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
  } catch (error) {
    alert('대화 저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.');
    console.error(error);
  }
}

// 이전 버전의 subjectQuestions / chats 기록을 최초 한 번 가져온다.
function migrateOldData() {
  if (localStorage.getItem('devmateMigrationDone') === '1') return;
  const oldSubjects = readJSON('subjectQuestions', {});
  const oldChats = readJSON('chats', []);
  if (Array.isArray(oldChats)) {
    oldChats.forEach(function (old, index) {
      if (!old || !Array.isArray(old.messages)) return;
      const messages = old.messages
        .filter(function (m) {
          return m && typeof m.content === 'string';
        })
        .map(function (m) {
          return {
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content,
          };
        });
      if (!messages.length) return;
      const id = 'legacy-chat-' + index + '-' + String(old.id || '');
      if (
        !chats.some(function (c) {
          return c.id === id;
        })
      ) {
        chats.push({
          id: id,
          subject: subjects.includes(old.subject) ? old.subject : 'home',
          title: String(old.title || messages[0].content).slice(0, 25),
          messages: messages,
          updatedAt: Number(old.updatedAt) || Date.now() - 100000 + index,
        });
      }
    });
  }
  if (oldSubjects && typeof oldSubjects === 'object') {
    subjects.forEach(function (subject) {
      const questions = oldSubjects[subject];
      if (!Array.isArray(questions)) return;
      questions.forEach(function (question, index) {
        if (typeof question !== 'string' || !question.trim()) return;
        // 이전 과목 기록은 각각 독립적인 대화로 변환한다.
        const id = 'legacy-subject-' + subject + '-' + index;
        if (
          !chats.some(function (c) {
            return c.id === id;
          })
        ) {
          chats.push({
            id: id,
            subject: subject,
            title: question.slice(0, 25),
            messages: [{ role: 'user', content: question }],
            updatedAt: Date.now() - 50000 + index,
          });
        }
      });
    });
  }
  saveChats();
  localStorage.setItem('devmateMigrationDone', '1');
}
migrateOldData();

function showPage(pageId) {
  pages.forEach(function (page) {
    page.classList.toggle('active', page.id === pageId);
  });
}
links.forEach(function (link) {
  link.addEventListener('click', function (event) {
    event.preventDefault();

    const pageId = link.dataset.page;

    // 새로운 질문 화면으로 이동
    currentChatId = null;

    // 과목 화면의 이전 메시지 제거
    if (subjects.includes(pageId)) {
      showSubjectQuestions(pageId);
    }

    showPage(pageId);
  });
});

function newId() {
  return String(Date.now()) + '-' + Math.random().toString(36).slice(2, 9);
}
// 같은 과목에서 동일한 질문을 다시 전송하면
// 새 항목을 만들지 않는다.
function createChat(subject, question) {
  const chat = {
    id: newId(),
    subject: subject,
    title: question.slice(0, 25),
    messages: [
      {
        role: 'user',
        content: question,
      },
    ],
    updatedAt: Date.now(),
  };

  chats.push(chat);
  saveChats();
  refreshAll();

  return chat.id;
}

function makeMessage(message) {
  const div = document.createElement('div');

  // AI 답변인지 사용자 질문인지 구분
  div.className = message.role === 'assistant' ? 'ai-message' : 'user-message';

  if (message.role === 'assistant') {
    const html = marked.parse(message.content);
    div.innerHTML = DOMPurify.sanitize(html);

    addCopyButtons(div);
  } else {
    div.textContent = message.content;
  }

  return div;
}

function addCopyButtons(container) {
  // 1. 코드 블록 복사 버튼
  container.querySelectorAll('pre').forEach(function (pre) {
    const code = pre.querySelector('code');
    if (!code) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'code-wrapper';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.textContent = '코드 복사';

    button.addEventListener('click', async function () {
      await copyText(code.textContent, button);
    });

    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(button);
    wrapper.appendChild(pre);
  });

  // 2. 표 복사 버튼
  container.querySelectorAll('table').forEach(function (table) {
    const wrapper = document.createElement('div');
    wrapper.className = 'table-wrapper';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.textContent = '표 복사';

    button.addEventListener('click', async function () {
      await copyTable(table, button);
    });

    table.parentNode.insertBefore(wrapper, table);
    wrapper.appendChild(button);
    wrapper.appendChild(table);
  });
}

async function copyText(text, button) {
  const originalText = button.textContent;

  try {
    await navigator.clipboard.writeText(text);

    button.textContent = '복사 완료!';
  } catch (error) {
    console.error('복사 실패:', error);
    button.textContent = '복사 실패';
  }

  setTimeout(function () {
    button.textContent = originalText;
  }, 2000);
}

// Word와 Excel에서 사용할 수 있도록 표 복사
async function copyTable(table, button) {
  const originalText = button.textContent;

  try {
    // 1. 복사용 HTML 표 생성
    const clonedTable = document.createElement('table');

    clonedTable.style.borderCollapse = 'collapse';

    // 2. 원본 표의 모든 행 가져오기
    const rows = Array.from(table.rows);

    // 일반 텍스트 복사용 배열
    const textRows = [];

    // 3. 원본 표를 행 단위로 처리
    rows.forEach(function (row) {
      const newRow = clonedTable.insertRow();

      const cells = Array.from(row.cells);

      const textCells = [];

      // 4. 각 셀의 내용을 정리
      cells.forEach(function (cell) {
        const cellText = cell.innerText.replace(/\s+/g, ' ').trim();

        // 원본 셀의 종류 유지 (th 또는 td)
        const newCell = document.createElement(cell.tagName.toLowerCase());

        // 내부 HTML 태그 대신 정리된 텍스트 삽입
        newCell.textContent = cellText;

        // Word에서 표 형태가 유지되도록 스타일 지정
        newCell.style.border = '1px solid #cccccc';
        newCell.style.padding = '8px';
        newCell.style.textAlign = 'left';
        newCell.style.whiteSpace = 'normal';

        // 제목 셀 스타일 유지
        if (cell.tagName === 'TH') {
          newCell.style.fontWeight = 'bold';
          newCell.style.backgroundColor = '#e8e8e8';
        }

        // 새로운 행에 셀 추가
        newRow.appendChild(newCell);

        // 일반 텍스트 복사용 데이터 추가
        textCells.push(cellText);
      });

      // 같은 행의 셀은 탭으로 구분
      textRows.push(textCells.join('\t'));
    });

    // 5. HTML 형식과 일반 텍스트 형식 생성
    const html = clonedTable.outerHTML;

    const text = textRows.join('\n');

    // 6. 두 가지 형식을 클립보드에 저장
    const clipboardItem = new ClipboardItem({
      'text/html': new Blob([html], {
        type: 'text/html',
      }),

      'text/plain': new Blob([text], {
        type: 'text/plain',
      }),
    });

    await navigator.clipboard.write([clipboardItem]);

    // 7. 복사 성공 안내
    button.textContent = '복사 완료!';
  } catch (error) {
    console.error('표 복사 실패:', error);

    button.textContent = '복사 실패';
  }

  // 8. 2초 후 버튼 문구 복구
  setTimeout(function () {
    button.textContent = originalText;
  }, 2000);
}

// 과목별 새 질문 화면 초기화
function showSubjectQuestions(subject) {
  const area = document.getElementById(subject + '-history');

  if (!area) return;

  area.replaceChildren();
}

function showChatList() {
  const list = document.getElementById('chat-list');
  if (!list) return;
  list.replaceChildren();

  const sorted = chats.slice().sort(function (a, b) {
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });

  if (!sorted.length) {
    const empty = document.createElement('li');
    empty.className = 'empty-chat-list';
    empty.textContent = '최근 대화가 없습니다.';
    list.appendChild(empty);
    return;
  }

  sorted.forEach(function (chat) {
    const li = document.createElement('li');
    li.className = 'chat-list-item';

    // 1. 기존 대화 열기 버튼
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-list-button';

    button.textContent =
      '[' + (subjectNames[chat.subject] || '새 질문') + '] ' + chat.title;

    button.title = chat.title;

    button.addEventListener('click', function () {
      openChat(chat.id);
    });

    // 2. 대화 옵션 버튼 생성
    const menuButton = document.createElement('button');
    menuButton.type = 'button';
    menuButton.className = 'chat-menu-button';
    menuButton.textContent = '⋯';
    menuButton.title = '대화 옵션';
    menuButton.setAttribute('aria-label', '대화 옵션: ' + chat.title);
    menuButton.setAttribute('aria-expanded', 'false');

    // 3. 옵션 메뉴 생성
    const menu = document.createElement('div');
    menu.className = 'chat-option-menu';
    menu.hidden = true;

    // 4. 제목 변경 버튼 생성
    const renameButton = document.createElement('button');
    renameButton.type = 'button';
    renameButton.className = 'chat-option-button';
    renameButton.textContent = '제목 변경';

    renameButton.addEventListener('click', function (event) {
      event.stopPropagation();
      menu.hidden = true;
      menuButton.setAttribute('aria-expanded', 'false');

      renameChat(chat.id);
    });

    // 5. 옵션 메뉴 열기 및 닫기
    menuButton.addEventListener('click', function (event) {
      event.stopPropagation();

      const wasOpen = !menu.hidden;

      closeChatMenus();

      menu.hidden = wasOpen;

      menuButton.setAttribute('aria-expanded', String(!menu.hidden));
    });

    // 6. 생성한 요소들을 최근 대화 목록에 추가
    menu.appendChild(renameButton);

    li.appendChild(button);
    li.appendChild(menuButton);
    li.appendChild(menu);

    list.appendChild(li);
  });
}

// 열려 있는 모든 대화 옵션 메뉴 닫기
function closeChatMenus() {
  document.querySelectorAll('.chat-option-menu').forEach(function (menu) {
    menu.hidden = true;
  });

  document.querySelectorAll('.chat-menu-button').forEach(function (button) {
    button.setAttribute('aria-expanded', 'false');
  });
}

// 메뉴 외부를 클릭하면 옵션 메뉴 닫기
document.addEventListener('click', function () {
  closeChatMenus();
});

// ESC 키를 눌러도 메뉴 닫기
document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape') {
    closeChatMenus();
  }
});

// 대화 제목 변경
function renameChat(chatId) {
  // 1. 변경할 대화 찾기
  const chat = chats.find(function (item) {
    return item.id === chatId;
  });

  if (!chat) return;

  // 2. 새로운 제목 입력받기
  const newTitle = prompt('새로운 대화 제목을 입력하세요.', chat.title);

  // 3. 취소 버튼을 누른 경우
  if (newTitle === null) {
    return;
  }

  // 4. 빈 제목 입력 방지
  const trimmedTitle = newTitle.trim();

  if (trimmedTitle === '') {
    alert('대화 제목을 입력해 주세요.');
    return;
  }

  // 5. 대화 제목 변경
  chat.title = trimmedTitle;

  // 6. 변경된 제목 저장
  saveChats();

  // 7. 최근 대화 목록 갱신
  showChatList();

  // 8. 현재 열려 있는 대화의 제목 갱신
  if (currentChatId === chatId) {
    document.getElementById('chat-title').textContent = chat.title;
  }
}

function openChat(id) {
  const chat = chats.find(function (item) {
    return item.id === id;
  });

  if (!chat) return;

  currentChatId = id;
  showPage('history');

  document.getElementById('chat-title').textContent = chat.title;

  const area = document.getElementById('chat-messages');

  // 기존 화면 초기화
  area.replaceChildren();

  // 저장된 사용자 질문과 AI 답변 출력
  chat.messages.forEach(function (message) {
    area.appendChild(makeMessage(message));
  });

  // 해당 대화에서 AI 답변 생성 중이라면 로딩 메시지 복원
  if (pendingChatIds.has(chat.id)) {
    showLoadingMessage(chat.id);
  }

  // 채팅 영역을 맨 아래로 스크롤
  requestAnimationFrame(function () {
    scrollChatToBottom(area);
  });
}

function refreshAll() {
  showChatList();
  subjects.forEach(showSubjectQuestions);
}

function scrollChatToBottom(chatArea) {
  if (!chatArea) return;

  chatArea.scrollTop = chatArea.scrollHeight;
}

function showLoadingMessage(chatId) {
  const area = document.getElementById('chat-messages');

  if (!area || currentChatId !== chatId) {
    return;
  }

  // 기존 로딩 메시지가 있으면 중복 생성하지 않음
  if (area.querySelector('.ai-loading')) {
    return;
  }

  const loading = document.createElement('p');

  loading.className = 'ai-loading';
  loading.textContent = 'AI가 답변을 작성하고 있습니다...';
  loading.dataset.chatId = chatId;

  area.appendChild(loading);

  scrollChatToBottom(area);
}

function removeLoadingMessage(chatId) {
  const loading = document.querySelector(
    '.ai-loading[data-chat-id="' + chatId + '"]',
  );

  if (loading) {
    loading.remove();
  }
}

// 서버에 질문을 전송하는 함수
async function sendQuestionToServer(question, subject, history) {
  console.log('서버 전송:', subject, question);

  const controller = new AbortController();

  // 30초 동안 응답이 없으면 요청 중단
  const timeoutId = setTimeout(function () {
    controller.abort();
  }, 30000);

  try {
    // 7-1단계 테스트용: 서버 전송 데이터 확인
    console.log('Request Payload:', {
      question: question,
      subject: subject,
      history: history,
    });

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        subject: subject,
        question: question,
        history: history,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        '서버 오류가 발생했습니다. (HTTP ' + response.status + ')',
      );
    }

    const data = await response.json();

    // 서버 응답 데이터 검증
    if (!data || typeof data.answer !== 'string' || !data.answer.trim()) {
      throw new Error('서버에서 올바른 AI 답변을 받지 못했습니다.');
    }

    console.log('서버 응답:', data.answer);

    return data.answer;
  } catch (error) {
    console.error('API 요청 오류:', error);

    if (error.name === 'AbortError') {
      throw new Error(
        '서버 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.',
      );
    }

    if (error instanceof TypeError) {
      throw new Error(
        '서버에 연결할 수 없습니다. 인터넷 연결과 서버 실행 상태를 확인해 주세요.',
      );
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function requestAssistantAnswer(chatId, question, subject) {
  // 이미 요청 중인 대화라면 중복 요청 차단
  if (pendingChatIds.has(chatId)) {
    return;
  }

  pendingChatIds.add(chatId);
  showLoadingMessage(chatId);

  try {
    // 현재 대화 찾기
    const chat = chats.find(function (item) {
      return item.id === chatId;
    });

    if (!chat) {
      throw new Error('대화 기록을 찾을 수 없습니다.');
    }

    // 현재 질문은 이미 chat.messages에 추가된 상태
    // 따라서 마지막 질문을 제외한 이전 기록만 전달
    const history = chat.messages.slice(0, -1).map(function (message) {
      return {
        role: message.role,
        content: message.content,
      };
    });

    // 이전 대화 기록과 현재 질문을 함께 서버에 전달
    const answer = await sendQuestionToServer(question, subject, history);

    // 답변 수신 후 로딩 상태 정리
    pendingChatIds.delete(chatId);
    removeLoadingMessage(chatId);

    // AI 답변 저장 및 출력
    saveAssistantAnswer(chatId, answer);
  } catch (error) {
    console.error('AI 답변 생성 실패:', error);

    const chat = chats.find(function (item) {
      return item.id === chatId;
    });

    if (chat) {
      const lastMessage = chat.messages[chat.messages.length - 1];

      if (
        lastMessage &&
        lastMessage.role === 'user' &&
        lastMessage.content === question
      ) {
        chat.messages.pop();
        chat.updatedAt = Date.now();

        // 첫 질문부터 실패한 빈 대화방 제거
        if (chat.messages.length === 0) {
          chats = chats.filter(function (item) {
            return item.id !== chatId;
          });

          if (currentChatId === chatId) {
            currentChatId = null;
            showPage('home');
          }
        } else if (currentChatId === chatId) {
          openChat(chatId);
        }

        saveChats();
        refreshAll();
      }
    }

    alert(error.message);
  } finally {
    pendingChatIds.delete(chatId);
    removeLoadingMessage(chatId);
  }
}

// AI 답변을 해당 대화에 저장하고 화면을 다시 그린다.
function saveAssistantAnswer(chatId, answer) {
  const chat = chats.find(function (item) {
    return item.id === chatId;
  });
  if (!chat) return;

  chat.messages.push({
    role: 'assistant',
    content:
      answer || '답변을 불러오지 못했습니다. 잠시 후 다시 질문해 주세요.',
  });
  chat.updatedAt = Date.now();
  saveChats();
  refreshAll();

  // 사용자가 다른 대화를 열었다면 현재 화면을 바꾸지 않는다.
  if (
    currentChatId === chatId &&
    document.getElementById('history').classList.contains('active')
  ) {
    openChat(chatId);
  }
}

// 각 과목에서 질문 전송
document.querySelectorAll('.question-form').forEach(function (form) {
  form.addEventListener('submit', async function (event) {
    event.preventDefault();

    const subject = form.dataset.subject;
    const textarea = form.querySelector('textarea');
    const question = textarea.value.trim();
    const submitButton = form.querySelector('input[type="submit"]');

    if (!subjects.includes(subject) || !question) return;

    // 이미 전송 중이면 중복 실행 방지
    if (submitButton.disabled) return;

    submitButton.disabled = true;

    try {
      const id = createChat(subject, question);

      textarea.value = '';
      openChat(id);

      // 중복 요청 관리 함수를 통해 AI 요청
      await requestAssistantAnswer(id, question, subject);
    } finally {
      submitButton.disabled = false;
    }
  });
});

// + 새 질문에서 질문 전송
const homeForm = document.getElementById('home-form');

homeForm.addEventListener('submit', async function (event) {
  event.preventDefault();

  const input = document.getElementById('home-question');
  const question = input.value.trim();
  const submitButton = homeForm.querySelector('input[type="submit"]');

  if (!question) return;

  // 중복 전송 방지
  if (submitButton.disabled) return;

  submitButton.disabled = true;

  try {
    const id = createChat('home', question);

    input.value = '';
    openChat(id);

    // 공통 AI 요청 함수 사용
    await requestAssistantAnswer(id, question, 'home');
  } finally {
    submitButton.disabled = false;
  }
});

// 최근 대화에서 추가 질문 전송
const historyForm = document.getElementById('history-form');

historyForm.addEventListener('submit', async function (event) {
  event.preventDefault();

  if (currentChatId === null) {
    alert('왼쪽 최근 대화 목록에서 대화를 먼저 선택해 주세요.');
    return;
  }

  const input = document.getElementById('history-question');
  const question = input.value.trim();
  const submitButton = historyForm.querySelector('input[type="submit"]');

  if (!question) return;

  const chat = chats.find(function (item) {
    return item.id === currentChatId;
  });

  if (!chat) return;

  // 같은 대화의 AI 답변을 기다리는 중이면 전송 방지
  if (pendingChatIds.has(chat.id) || submitButton.disabled) {
    return;
  }

  submitButton.disabled = true;

  try {
    // 기존 대화에 사용자 질문 추가
    chat.messages.push({
      role: 'user',
      content: question,
    });

    chat.updatedAt = Date.now();

    saveChats();
    refreshAll();
    openChat(chat.id);

    input.value = '';

    // 공통 AI 요청 함수 호출
    await requestAssistantAnswer(chat.id, question, chat.subject);
  } finally {
    submitButton.disabled = false;
  }
});
refreshAll();
