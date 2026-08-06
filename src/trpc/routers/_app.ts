import { messageRouter } from "@/modules/message/server/procedures";
import { createTRPCRouter } from "../init";
import { projectRouter } from "@/modules/projects/server/procedures";

export const appRouter = createTRPCRouter({
  message: messageRouter,
  project: projectRouter,
});
export type AppRouter = typeof appRouter;
