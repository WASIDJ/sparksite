"use client";

import { Button } from "@/components/ui/button";
import { useTRPC } from "@/trpc/client";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

const Page = () => {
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

  return (
    <div className="flex flex-col items-center justify-center min-h-screen py-2">
      <h1 className="text-4xl font-bold mb-4">Test Inngest</h1>
      <Button
        className="mb-4"
        disabled={invoke.isPending}
        onClick={() => invoke.mutate({ text: "Hello Inngest!" })}
      >
        Invoke Inngest Function
      </Button>
    </div>
  );
};
export default Page;
