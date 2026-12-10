/**
 * SSE Task Updates API Route
 *
 * Streams real-time task updates to clients using Server-Sent Events.
 * This endpoint demonstrates how to use SSE for live notifications.
 *
 * Usage:
 * - Connect to: GET /api/sse/task-updates
 * - Events: task:created, task:updated, task:completed, task:deleted
 *
 * Example client code:
 * ```typescript
 * const eventSource = new EventSource('/api/sse/task-updates');
 * eventSource.addEventListener('task:created', (e) => {
 *   const task = JSON.parse(e.data);
 *   console.log('New task:', task);
 * });
 * ```
 */

import { NextResponse, type NextRequest } from "next/server";
import { getContainer } from "@/di/container";
import { DI_TOKENS } from "@/di/types";
import type { ISSEService, SSEEvent } from "@/core/services";
import { requirePermission } from "@/lib/permissions/server";
import { PERMISSIONS } from "@/core/domain/value-objects/permission-key";

const ALLOWED_SSE_CHANNELS = new Set(["tasks"]);

/**
 * GET handler for SSE task updates stream
 */
export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.TASKS_VIEW);
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Get SSE service from DI container
  const container = getContainer();
  const sseService = container.get<ISSEService>(DI_TOKENS.ISSEService);

  // Get channel from query params (optional, defaults to 'tasks')
  const searchParams = request.nextUrl.searchParams;
  const requestedChannel = searchParams.get("channel") || "tasks";
  if (!ALLOWED_SSE_CHANNELS.has(requestedChannel)) {
    return NextResponse.json({ error: "Invalid SSE channel" }, { status: 400 });
  }
  const channel = requestedChannel;

  // Create async generator that subscribes to task updates
  async function* taskUpdateStream() {
    // Send initial connection event
    yield {
      event: "connected",
      data: {
        message: "Connected to task updates",
        channel,
        timestamp: Date.now(),
      },
    } as SSEEvent;

    // Subscribe to task updates from the channel
    for await (const event of sseService.subscribe(channel)) {
      yield event;
    }
  }

  // Create SSE stream
  const stream = sseService.createStream(taskUpdateStream(), {
    keepAlive: 15000, // Send keep-alive ping every 15 seconds
    retryInterval: 3000, // Client should retry after 3 seconds if disconnected
  });

  // Return SSE response with proper headers
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // Disable nginx buffering
    },
  });
}

/**
 * Runtime configuration for streaming
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
