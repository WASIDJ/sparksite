import "server-only";

import { cache } from "react";
import { appRouter } from "./routers/_app";
import { createTRPCContext } from "./init";
import { makeQueryClient } from "./query-clinet";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { auth } from "@clerk/nextjs/server";

export const getQueryClient = cache(makeQueryClient);

export const trpc = createTRPCOptionsProxy({
  ctx: async () => {
    const authData = await auth();
    return createTRPCContext({ userId: authData.userId });
  },
  router: appRouter,
  queryClient: getQueryClient,
});

export const caller = appRouter.createCaller(async () => {
  const authData = await auth();
  return createTRPCContext({ userId: authData.userId });
});
