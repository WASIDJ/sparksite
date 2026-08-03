import { initTRPC } from "@trpc/server";
import superjson from "superjson";
export const createTRPCContext = (opts?: { userID?: string }) => {
  // prefer provided value, fall back to env var, otherwise null to avoid hardcoding
  return {
    userID: opts?.userID ?? process.env.USER_ID ?? null,
  };
};
const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure;
