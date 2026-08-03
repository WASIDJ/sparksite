"use client";
import { useTRPC } from "@/trpc/client";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";

const Page = () => {
  const trpc = useTRPC();
  const { data } = useQuery(trpc.hello.queryOptions({ name: "Next.js" }));
  return (
    <Fragment>
      <div className="flex flex-col items-center justify-center min-h-screen py-2">
        <h1 className="text-4xl font-bold">Welcome to Next.js!</h1>
        <div className="mt-4 text-lg text-gray-600">{data?.greeting}</div>
      </div>
    </Fragment>
  );
};
export default Page;
