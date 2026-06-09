// URL 경로(/board/<id>)에서 방 id 를 읽는다.
// 경로가 없으면 새 방 id 를 만들어 URL 을 교체한다(첫 방문자 = 방 생성자).
export function getRoomId() {
  const match = window.location.pathname.match(/^\/board\/([\w-]+)/);
  if (match) return match[1];

  const id = Math.random().toString(36).slice(2, 8);
  window.history.replaceState({}, "", `/board/${id}`);
  return id;
}
