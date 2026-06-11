import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: true,
  namespace: '/print',
})
export class PrintGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(PrintGateway.name);

  @WebSocketServer() server: Server;

  handleConnection(client: Socket) {
    this.logger.log(`Print client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Print client disconnected: ${client.id}`);
  }

  emitNewJob(job: any) {
    this.logger.debug(`Broadcasting print:new-job for ${job.id}`);
    this.server.emit('print:new-job', job);
  }

  emitStatusChanged(job: any) {
    this.logger.debug(`Broadcasting print:status-changed for ${job.id} → ${job.status}`);
    this.server.emit('print:status-changed', job);
  }

  /**
   * Numero de print-services conectados ahora mismo al namespace /print.
   * Usado por GET /api/print-queue/service-status para que la web sepa
   * si hay alguien al otro lado que consuma la cola antes de encolar.
   */
  getConnectedCount(): number {
    if (!this.server) return 0;
    // Namespace.sockets es Map<SocketId, Socket>. El cast evita quejas
    // de tipos porque @types/socket.io tipa server como Namespace cuyo
    // sockets es un Map pero el TS strict no lo resuelve bien.
    const sockets = (this.server as unknown as { sockets?: Map<string, unknown> }).sockets;
    return sockets?.size ?? 0;
  }
}
