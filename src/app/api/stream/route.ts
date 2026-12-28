import { requireUnlock } from "@/lib/auth";
import { subscribeRevision } from "@/lib/bus";
import { jsonError } from "@/lib/http";
import { getRevision } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireUnlock();
  } catch (error) {
    return jsonError(error);
  }

  const encoder = new TextEncoder();
  let cleanup = () => undefined;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: string) => {
        controller.enqueue(encoder.encode(payload));
      };
      try {
        const revision = await getRevision();
        send(`data: ${JSON.stringify({ revision })}\n\n`);
      } catch {
        send(`data: ${JSON.stringify({ revision: 0 })}\n\n`);
      }

      const unsubscribe = subscribeRevision((revision) => {
        try {
          send(`data: ${JSON.stringify({ revision })}\n\n`);
        } catch {
          cleanup();
        }
      });
      const heartbeat = setInterval(() => {
        try {
          send(`: ping\n\n`);
        } catch {
          cleanup();
        }
      }, 15000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      };

      request.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
