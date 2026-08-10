"use client";

import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

const Page = () => {
  const [value, setValue] = useState("");
  const trpc = useTRPC();
  const router = useRouter();
  const createProject = useMutation(
    trpc.projects.create.mutationOptions({
      onSuccess: (data) => {
        router.push(`/projects/${data.id}`);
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
          disabled={createProject.isPending}
          onClick={() => createProject.mutate({ value: value })}
        >
          Invoke background jobs
        </Button>
      </div>
      <div className="flex flex-col items-center gap-4">
        <h2 className="text-2xl font-bold mb-2">Messages</h2>
      </div>
    </div>
  );
};
export default Page;
