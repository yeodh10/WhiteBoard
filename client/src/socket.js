import { io } from "socket.io-client";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:3001";

// autoConnect:false 로 두고, 컴포넌트에서 명시적으로 connect() 한다.
export const socket = io(SERVER_URL, {
  autoConnect: false,
});
