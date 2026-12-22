import { io, type Socket } from "socket.io-client";

let socket: Socket | null = null;

export function getSocket(): Socket | null {
  return socket;
}

export function connectSocket(token: string): Socket {
  if (socket && socket.connected) {
    return socket;
  }

  const baseUrl = (process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000").replace(/\/$/, "");

  socket = io(baseUrl, {
    auth: { token },
    transports: ["websocket", "polling"],
  });

  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}
