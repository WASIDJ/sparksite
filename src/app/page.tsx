"use client";

import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

const Page = () => {
  const [value, setValue] = useState("");
  const [summaryText, setSummaryText] = useState("");
  const trpc = useTRPC();

  const invoke = useMutation(
    trpc.invoke.mutationOptions({
      onSuccess: () => {
        toast.success("Inngest function invoked successfully!");
      },
      onError: (err) => {
        toast.error("Failed to invoke Inngest", { description: err.message });
        console.error(err);
      },
    }),
  );

  const summarize = useMutation(
    trpc.summarize.mutationOptions({
      onSuccess: () => {
        toast.success("Summary agent job triggered successfully!");
      },
      onError: (err) => {
        toast.error("Failed to trigger summary agent", {
          description: err.message,
        });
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
          disabled={invoke.isPending}
          onClick={() => invoke.mutate({ value: value })}
        >
          Invoke background jobs
        </Button>
      </div>

      <div className="flex flex-col items-center gap-4 border-t pt-12">
        <h1 className="text-4xl font-bold mb-4">Test AI Agent (Summary)</h1>
        <textarea
          value={summaryText}
          onChange={(e) => setSummaryText(e.target.value)}
          placeholder="Enter some long text here to summarize..."
          rows={4}
          className="border border-gray-300 rounded-md py-2 px-4 focus:outline-none focus:ring-2 focus:ring-blue-500 w-80"
        />
        <Button
          disabled={summarize.isPending}
          onClick={() => summarize.mutate({ text: summaryText })}
        >
          Trigger Summary Agent
        </Button>
      </div>
    </div>
  );
};
export default Page;
