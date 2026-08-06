import { messageRouter } from "@/moudules/message/server/procedures";
import { createTRPCRouter } from "../init";

export const appRouter = createTRPCRouter({
  message: messageRouter,
});
export type AppRouter = typeof appRouter;
