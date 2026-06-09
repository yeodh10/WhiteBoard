# 실시간 협업 화이트보드

여러 사람이 같은 캔버스에 도형을 그리고 변경 사항이 실시간으로 동기화되는 웹 화이트보드.
([기획서](realtime-whiteboard-plan.md) 기준 단계별 구현)

## 구조

```
white/
├── server/   Express + Socket.IO 백엔드 (포트 3001)
└── client/   Vite + React + Konva 프론트엔드 (포트 5173)
```

## 실행 방법

터미널 두 개로 각각 실행한다.

```bash
# 1) 백엔드
cd server
npm install
npm run dev      # node --watch, 코드 바뀌면 자동 재시작

# 2) 프론트엔드
cd client
npm install
npm run dev      # http://localhost:5173
```

브라우저에서 http://localhost:5173 을 열면 자동으로 `/board/<랜덤id>` 방으로 들어간다.
**같은 URL을 다른 창/사람과 공유하면 같은 방에서 실시간 협업**이 된다.
새로 들어온 사람은 `canvas:sync`로 현재 도형 상태를 즉시 받아온다.

## 환경 변수 (선택)

- 서버: `PORT`(기본 3001), `CLIENT_ORIGIN`(기본 http://localhost:5173), `DB_PATH`(기본 server/whiteboard.db)
- 클라이언트: `VITE_SERVER_URL`(기본 http://localhost:3001)

> 도형은 `node:sqlite`로 `server/whiteboard.db`에 저장되어 서버를 재시작해도 유지된다.

## 진행 상황

- [x] **Phase 0** — 프로젝트 셋업 + 소켓 연결 확인
- [x] **Phase 1** — 로컬 그리기 (사각형/원, 색상, 선택, 드래그 이동)
- [x] **Phase 2** — 실시간 동기화 (`shape:add`) + 다크 테마
- [x] **Phase 3** — 이동/삭제 동기화 (`shape:update`, `shape:delete`)
- [x] **Phase 4** — 방(room) + 신규 접속 동기화 (`canvas:sync`)
- [x] **Phase 5** — 상태 저장 (`node:sqlite`, 서버 재시작 후에도 유지)
- [x] **Phase 6** — 다듬기 (실시간 커서, 접속자 목록·색상, 재연결 배너)
