"use client";

import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

const Page = () => {
  const [value, setValue] = useState("");
  const trpc = useTRPC();
  const { data: messages } = useQuery(trpc.message.getMany.queryOptions());

  const createMessage = useMutation(
    trpc.message.create.mutationOptions({
      onSuccess: () => {
        toast.success("Inngest function invoked successfully!");
      },
      onError: (err) => {
        toast.error("Failed to invoke Inngest", { description: err.message });
        console.error(err);
      },
    }),
  );

  return (
    <div className="flex flex-col items-center justify-center min-h-screen py-8 gap-12">
      <div className="flex flex-col items-center gap-4">
        <h1 className="text-4xl font-bold mb-4">Test Inngest (Task)</h1>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Enter a value..."
          className="border border-gray-300 rounded-md py-2 px-4 focus:outline-none focus:ring-2 focus:ring-blue-500 w-80"
        />
        <Button
          disabled={createMessage.isPending}
          onClick={() => createMessage.mutate({ value: value })}
        >
          Invoke background jobs
        </Button>
        {/* 动态加载 需要出现 message.fragment.sandboxUrl */}
        <div className="flex flex-col items-center gap-2 mt-4">
          {messages?.map((message) => (
            <div key={message.id} className="border p-4 rounded-md w-80">
              <p className="font-semibold">Content: {message.content}</p>
              <p className="text-sm text-gray-600">Role: {message.role}</p>
              <p className="text-sm text-gray-600">Type: {message.type}</p>
              {message.fragment?.sandboxUrl && (
                <a
                  href={message.fragment.sandboxUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-500 hover:underline"
                >
                  Open Sandbox
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col items-center gap-4">
        <h2 className="text-2xl font-bold mb-2">Messages</h2>
      </div>
    </div>
  );
};
export default Page;
