import { initTRPC } from "@trpc/server";
import superjson from "superjson";
export const createTRPCContext = () => {
  return {
    userID: "123",
  };
};
const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure;
