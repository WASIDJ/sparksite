import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { createTRPCContext } from "@/trpc/init";
import { appRouter } from "@/trpc/routers/_app";
import { auth } from "@clerk/nextjs/server";

const handler = async (req: Request) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: async () => {
      const authData = await auth();
      return createTRPCContext({ userId: authData.userId });
    },
  });
};

export { handler as GET, handler as POST };
