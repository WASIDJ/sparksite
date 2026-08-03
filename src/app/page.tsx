import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { Suspense } from "react";
import { getQueryClient, trpc } from "@/trpc/server";
import { Client } from "./client";

const Page = async () => {
  const queryClient = getQueryClient();
  
  // Await the prefetch to ensure data is fetched before dehydrating
  await queryClient.prefetchQuery(
    trpc.hello.queryOptions({
      name: "World",
    }),
  );

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Suspense fallback={<div>Loading...</div>}>
        <Client />
      </Suspense>
    </HydrationBoundary>
  );
};
export default Page;
