import { messageRouter } from "@/modules/message/server/procedures";
import { createTRPCRouter } from "../init";
import { projectRouter } from "@/modules/projects/server/procedures";

export const appRouter = createTRPCRouter({
  messages: messageRouter,
  projects: projectRouter,
});
export type AppRouter = typeof appRouter;
